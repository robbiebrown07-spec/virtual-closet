#!/usr/bin/env python3
"""
Builds anti-aliased studio alpha mattes and edge-extrapolated bilateral shading maps
for Virtual Closet's photorealistic try-on compositor.

Outputs (all 640x857 lossless RGBA PNGs in public/tryon/):
  - masks_upper.png:  R=tee, G=polo, B=oxf, A=ls_crew
  - masks_lower.png:  R=bare_arms, G=pants, B=shorts, A=sneakers
  - shades_upper.png: R=tee, G=polo, B=oxf, A=ls_crew   (180 == 1.00x neutral studio shade)
  - shades_lower.png: R=pants, G=shorts, B=sneakers, A=blazer_outer
"""

import os
import cv2
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TRYON_DIR = os.path.join(ROOT, "public", "tryon")


def load_rgb(name: str) -> np.ndarray:
    path = os.path.join(TRYON_DIR, name)
    bgr = cv2.imread(path, cv2.IMREAD_COLOR)
    if bgr is None:
        raise FileNotFoundError(path)
    return bgr[:, :, ::-1].astype(np.float32)


def luma_of(rgb: np.ndarray) -> np.ndarray:
    return 0.299 * rgb[:, :, 0] + 0.587 * rgb[:, :, 1] + 0.114 * rgb[:, :, 2]


def keep_component_at(mask_bool: np.ndarray, seed_xy: list[tuple[int, int]]) -> np.ndarray:
    u8 = (mask_bool.astype(np.uint8)) * 255
    num, labels = cv2.connectedComponents(u8, connectivity=8)
    out = np.zeros_like(mask_bool, dtype=bool)
    for sx, sy in seed_xy:
        lbl = labels[sy, sx]
        if lbl > 0:
            out |= labels == lbl
    return out


def fill_interior_holes(mask_bool: np.ndarray, min_y: int = 0) -> np.ndarray:
    """Fills enclosed interior holes below min_y while preserving outer background."""
    h, w = mask_bool.shape
    inv = (~mask_bool).astype(np.uint8) * 255
    flood = inv.copy()
    ff_mask = np.zeros((h + 2, w + 2), dtype=np.uint8)
    cv2.floodFill(flood, ff_mask, (0, 0), 128)
    cv2.floodFill(flood, ff_mask, (w - 1, 0), 128)
    cv2.floodFill(flood, ff_mask, (0, h - 1), 128)
    cv2.floodFill(flood, ff_mask, (w - 1, h - 1), 128)
    holes = flood == 255
    if min_y > 0:
        yy = np.arange(h)[:, None]
        holes = holes & (yy >= min_y)
    return mask_bool | holes


def smooth_alpha(mask_bool: np.ndarray, close_r: int = 1, blur_sigma: float = 0.85) -> np.ndarray:
    u8 = (mask_bool.astype(np.uint8)) * 255
    if close_r > 0:
        k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (close_r * 2 + 1, close_r * 2 + 1))
        u8 = cv2.morphologyEx(u8, cv2.MORPH_CLOSE, k)
    if blur_sigma > 0:
        u8 = cv2.GaussianBlur(u8, (0, 0), sigmaX=blur_sigma, sigmaY=blur_sigma)
    return u8


def build_shade_channel(
    rgb: np.ndarray,
    mask_bool: np.ndarray,
    erode_px: int = 3,
    bilateral_d: int = 9,
    sigma_color: float = 22.0,
    sigma_space: float = 9.0,
    blur_sigma: float = 1.0,
    ref_quantile: float = 0.58,
    min_mult: float = 0.52,
    max_mult: float = 1.16,
    contrast: float = 0.88,
) -> np.ndarray:
    """
    Computes clean, grain-free 3D studio shading where 180 == 1.00x multiplier.
    Erodes mask inward before sampling so 0% of white background or skin edge pixels
    contaminate garment edges, then extrapolates outward with Telea inpainting.
    """
    lum = luma_of(rgb).astype(np.float32)
    k_erode = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (erode_px * 2 + 1, erode_px * 2 + 1))
    interior = cv2.erode(mask_bool.astype(np.uint8) * 255, k_erode) > 127
    if interior.sum() < 50:
        interior = mask_bool

    vals = lum[interior]
    ref = float(np.quantile(vals, ref_quantile))
    ref = max(ref, 25.0)

    raw_mult = lum / ref
    # Gentle contrast compression around 1.0 so dark folds look rich without crushing or chalky highlights
    mult = 1.0 + (raw_mult - 1.0) * contrast
    mult = np.clip(mult, min_mult, max_mult)
    shade_u8 = np.clip(np.round(mult * 180.0), 1, 254).astype(np.uint8)

    # Inpaint outside interior within a 14px band around the mask so anti-aliased edges have zero halo
    k_dil = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (29, 29))
    near_band = (cv2.dilate(mask_bool.astype(np.uint8) * 255, k_dil) > 0) & (~interior)
    inpaint_mask = near_band.astype(np.uint8) * 255
    filled = cv2.inpaint(shade_u8, inpaint_mask, inpaintRadius=7, flags=cv2.INPAINT_TELEA)

    # Bilateral + subtle Gaussian smoothing removes cashmere/waffle speckle noise while keeping 3D folds
    smooth = cv2.bilateralFilter(filled, d=bilateral_d, sigmaColor=sigma_color, sigmaSpace=sigma_space)
    if blur_sigma > 0:
        smooth = cv2.GaussianBlur(smooth, (0, 0), sigmaX=blur_sigma, sigmaY=blur_sigma)

    # Set far background to neutral 180
    far_bg = ~(cv2.dilate(mask_bool.astype(np.uint8) * 255, k_dil) > 0)
    smooth[far_bg] = 180
    return smooth


def main() -> None:
    base = load_rgb("base_000_nat.jpg")
    pol = load_rgb("pol_000_nat.jpg")
    oxf = load_rgb("oxf_000_nat.jpg")
    qnc = load_rgb("qnc_000_nat.jpg")
    blz = load_rgb("blz_000_nat.jpg")

    H, W, _ = base.shape
    yy, xx = np.mgrid[0:H, 0:W]

    # -------------------------------------------------------------------------
    # 1. FULL-LENGTH PANTS (`alpha_pants`)
    # -------------------------------------------------------------------------
    base_diff = np.max(255.0 - base, axis=2)
    qnc_diff = np.max(255.0 - qnc, axis=2)
    base_skin = (
        (base[:, :, 0] > 95)
        & ((base[:, :, 0] - base[:, :, 1]) >= 16)
        & ((base[:, :, 0] - base[:, :, 2]) >= 28)
    )

    pants_raw = (
        (yy >= 434)
        & (yy <= 775)
        & (xx >= 215)
        & (xx <= 425)
        & (base_diff > 24)
        & (qnc_diff > 22)
    )
    # Exclude hanging hands on outer left/right (x < 239 or x > 399 above y=512)
    pants_raw &= ~(((xx <= 238) | (xx >= 400)) & (yy < 514))
    pants_raw &= ~(((xx <= 242) | (xx >= 397)) & (yy < 508) & base_skin)
    pants_leg_cc = keep_component_at(pants_raw, [(275, 560), (365, 560)])
    pants_leg_cc = fill_interior_holes(pants_leg_cc, min_y=434)

    # Extend waist cleanly up to y=424 (x=244..394) so shirt/sweater hems never leave a white gap
    waist_ext = (yy >= 424) & (yy <= 438) & (xx >= 243) & (xx <= 395) & (base_diff > 24)
    pants_bool = pants_leg_cc | waist_ext
    alpha_pants = smooth_alpha(pants_bool, close_r=1, blur_sigma=0.8)

    # -------------------------------------------------------------------------
    # 2. BARE ARMS ERASER (`alpha_bare_arms`) — strictly disjoint from pants & hands!
    # -------------------------------------------------------------------------
    bare_arms_raw = (
        (yy >= 190)
        & (yy <= 444)
        & ((xx <= 251) | (xx >= 387))
        & (base_diff > 12)
    )
    # Keep inner arm skin sliver at y=282..434 (x=246..253 & x=385..392) where qnc is white gap
    inner_gap_arm = (
        (yy >= 282)
        & (yy <= 434)
        & (((xx >= 244) & (xx <= 253)) | ((xx >= 385) & (xx <= 394)))
        & (qnc_diff < 18)
        & (base_diff > 12)
    )
    bare_arms_raw |= inner_gap_arm
    k_arm = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5))
    bare_arms_dil = (cv2.dilate(bare_arms_raw.astype(np.uint8) * 255, k_arm) > 0) & (yy >= 190) & (yy <= 444)
    # Never erase below y=444 (hands) and NEVER erase pants!
    alpha_bare_arms_f = cv2.GaussianBlur(bare_arms_dil.astype(np.float32) * 255.0, (0, 0), 0.9)
    # Smoothly taper to 0 between y=441 and y=445 so wrists never have a horizontal step
    wrist_taper = np.clip((444.5 - yy) / 3.5, 0.0, 1.0)
    alpha_bare_arms_f = alpha_bare_arms_f * wrist_taper * (1.0 - alpha_pants.astype(np.float32) / 255.0)
    alpha_bare_arms = np.clip(np.round(alpha_bare_arms_f), 0, 255).astype(np.uint8)

    # -------------------------------------------------------------------------
    # 3. SHORT-SLEEVE CREWNECK TEE (`alpha_tee` from `base_000_nat.jpg`)
    # -------------------------------------------------------------------------
    base_lum = luma_of(base)
    tee_neck_hole = (((xx - 318.5) / 24.5) ** 2 + ((yy - 167.5) / 18.0) ** 2 <= 1.0) | (
        (yy < 206) & (xx >= 284) & (xx <= 354) & base_skin
    )
    # Short-sleeve cuff line on base_000_nat: bare arm skin begins at y >= 277 on outer arms
    tee_arm_skin = (
        (
            (yy >= 276)
            & ((xx <= 251) | (xx >= 387))
            & (((base[:, :, 0] - base[:, :, 1]) >= 14) & ((base[:, :, 0] - base[:, :, 2]) >= 25))
        )
        | ((yy >= 285) & ((xx <= 237) | (xx >= 401)))
    )

    # Also exclude torso below tee hem (dark charcoal pants in base_000_nat have luma < 155 at y > 432)
    tee_below_hem = ((yy >= 433) & (base_lum < 158)) | (yy >= 439)
    tee_raw = (
        (yy >= 156)
        & (yy < 439)
        & (xx >= 195)
        & (xx <= 445)
        & (base_diff > 18)
        & (~tee_neck_hole)
        & (~tee_arm_skin)
        & (~tee_below_hem)
    )
    tee_cc = keep_component_at(tee_raw, [(319, 260)])
    tee_cc = fill_interior_holes(tee_cc, min_y=192)
    alpha_tee = smooth_alpha(tee_cc, close_r=1, blur_sigma=0.85)

    # -------------------------------------------------------------------------
    # 4. SHORT-SLEEVE COLLARED POLO (`alpha_polo` from `pol_000_nat.jpg`)
    # -------------------------------------------------------------------------
    pol_diff = np.max(255.0 - pol, axis=2)
    pol_lum = luma_of(pol)
    # CRITICAL: Oatmeal waffle polo has R-G = 11..20, R-B = 28..38.
    # True human skin in pol_000_nat has R-G >= 25 and R-B >= 44!
    pol_true_skin = (
        (pol[:, :, 0] > 105)
        & ((pol[:, :, 0] - pol[:, :, 1]) >= 25)
        & ((pol[:, :, 0] - pol[:, :, 2]) >= 44)
    )
    pol_head_neck = (
        (yy < 154)
        | ((yy < 163) & (xx >= 294) & (xx <= 344) & (pol_lum < 130))
        | ((yy < 206) & (xx >= 298) & (xx <= 340) & pol_true_skin)
    )
    # Bare arm skin below ribbed short-sleeve polo cuffs starts at y >= 287
    pol_bare_arms = (
        ((yy >= 286) & ((xx <= 253) | (xx >= 387)) & pol_true_skin)
        | ((yy >= 292) & ((xx <= 237) | (xx >= 401)))
    )
    pol_shorts_below = ((yy >= 432) & (pol_lum < 120)) | (yy >= 437)

    polo_raw = (
        (yy >= 153)
        & (yy < 437)
        & (xx >= 195)
        & (xx <= 445)
        & (pol_diff > 16)
        & (~pol_head_neck)
        & (~pol_bare_arms)
        & (~pol_shorts_below)
    )
    polo_cc = keep_component_at(polo_raw, [(319, 265)])
    # Fill 100% of interior holes below y=206 (guarantees solid stomach, chest, placket & sleeves!)
    polo_cc = fill_interior_holes(polo_cc, min_y=206)
    alpha_polo = smooth_alpha(polo_cc, close_r=2, blur_sigma=0.85)

    # -------------------------------------------------------------------------
    # 5. LONG-SLEEVE COLLARED SHIRT (`alpha_oxf` from `oxf_000_nat.jpg`)
    # -------------------------------------------------------------------------
    oxf_diff = np.max(255.0 - oxf, axis=2)
    oxf_lum = luma_of(oxf)
    oxf_skin = (
        (oxf[:, :, 0] > 95)
        & ((oxf[:, :, 0] - oxf[:, :, 1]) >= 15)
        & ((oxf[:, :, 0] - oxf[:, :, 2]) >= 25)
    )
    oxf_head_neck = (
        (yy < 152)
        | ((yy < 162) & (xx >= 293) & (xx <= 344) & (oxf_lum < 135))
        | ((yy < 206) & (xx >= 294) & (xx <= 344) & oxf_skin)
    )
    oxf_hands = (
        ((yy >= 443) & ((xx <= 240) | (xx >= 398)) & oxf_skin)
        | ((yy >= 448) & ((xx <= 239) | (xx >= 399)))
    )
    oxf_trousers = ((yy >= 428) & (xx >= 235) & (xx <= 405) & (oxf_lum < 168)) | (yy >= 463)
    # Clean white armpit gaps between sleeve and torso
    oxf_armpit_gap = (
        (yy >= 285)
        & (yy <= 448)
        & (((xx >= 230) & (xx <= 251)) | ((xx >= 388) & (xx <= 409)))
        & (qnc_diff < 18)
        & (oxf_lum >= 220)
        & (np.abs(oxf[:, :, 0] - oxf[:, :, 2]) <= 6)
    )

    oxf_raw = (
        (yy >= 152)
        & (yy < 463)
        & (xx >= 185)
        & (xx <= 455)
        & (oxf_diff > 11)
        & (~oxf_head_neck)
        & (~oxf_hands)
        & (~oxf_trousers)
        & (~oxf_armpit_gap)
    )
    oxf_cc = keep_component_at(oxf_raw, [(319, 265)])
    # Fill tiny buttonholes in torso only (x=254..386, y=208..445) while keeping armpit gaps open
    oxf_torso_filled = fill_interior_holes(oxf_cc, min_y=208)
    oxf_cc = np.where((xx >= 254) & (xx <= 386), oxf_torso_filled, oxf_cc)
    alpha_oxf = smooth_alpha(oxf_cc, close_r=1, blur_sigma=0.85)

    # -------------------------------------------------------------------------
    # 6. LONG-SLEEVE CREWNECK TEE / SWEATER (`alpha_ls_crew` from `qnc_000_nat.jpg`)
    # -------------------------------------------------------------------------
    qnc_lum = luma_of(qnc)
    qnc_skin = (
        (qnc[:, :, 0] > 95)
        & ((qnc[:, :, 0] - qnc[:, :, 1]) >= 13)
        & ((qnc[:, :, 0] - qnc[:, :, 2]) >= 21)
    )
    # Dilate neck & hand skin by 1px so mixed sage+skin edge pixels are cleanly excluded (zero collar/wrist speckles!)
    k3 = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3))
    qnc_neck_skin = (yy < 194) & (xx >= 282) & (xx <= 354) & (
        qnc_skin | ((yy < 186) & (xx >= 300) & (xx <= 336) & ((qnc[:, :, 0] - qnc[:, :, 2]) >= 14))
    )
    qnc_neck_skin = cv2.dilate(qnc_neck_skin.astype(np.uint8) * 255, k3) > 0
    qnc_head = (yy < 156) | ((yy < 163) & (xx >= 292) & (xx <= 345) & (qnc_lum < 120))

    qnc_hand_skin = (yy >= 441) & ((xx <= 241) | (xx >= 397)) & (
        qnc_skin | ((qnc[:, :, 0] - qnc[:, :, 2]) >= 16)
    )
    qnc_hand_skin = cv2.dilate(qnc_hand_skin.astype(np.uint8) * 255, k3) > 0
    qnc_below_wrist = (yy >= 447) & ((xx <= 239) | (xx >= 399))

    # Tan chinos below ribbed sweater hem at y=434..438
    qnc_chinos = (
        ((yy >= 433) & (xx >= 236) & (xx <= 402) & ((qnc[:, :, 0] - qnc[:, :, 2]) >= 13))
        | ((yy >= 437) & (xx >= 236) & (xx <= 402))
        | (yy >= 450)
    )

    ls_raw = (
        (yy >= 156)
        & (yy < 450)
        & (xx >= 185)
        & (xx <= 455)
        & (qnc_diff > 22)
        & (~qnc_head)
        & (~qnc_neck_skin)
        & (~qnc_hand_skin)
        & (~qnc_below_wrist)
        & (~qnc_chinos)
    )
    ls_cc = keep_component_at(ls_raw, [(319, 265)])
    ls_cc = fill_interior_holes(ls_cc, min_y=194)
    alpha_ls_crew = smooth_alpha(ls_cc, close_r=1, blur_sigma=0.9)

    # -------------------------------------------------------------------------
    # 7. SHORTS (`alpha_shorts`) & SNEAKERS (`alpha_sneakers`)
    # -------------------------------------------------------------------------
    shorts_raw = (
        (yy >= 434)
        & (yy < 576)
        & (xx >= 220)
        & (xx <= 420)
        & (pol_diff > 28)
        & (~pol_true_skin)
        & (pol_lum < 125)
    )
    shorts_cc = keep_component_at(shorts_raw, [(280, 490), (360, 490)])
    shorts_waist = (yy >= 426) & (yy <= 438) & (xx >= 243) & (xx <= 395) & (pol_diff > 24)
    shorts_bool = fill_interior_holes(shorts_cc | shorts_waist, min_y=428)
    alpha_shorts = smooth_alpha(shorts_bool, close_r=1, blur_sigma=0.85)

    # Sneaker upper matte (cleanly covers upper leather/canvas while leaving white rubber midsole crisp!)
    sneaker_upper_raw = (
        (yy >= 773)
        & (yy <= 824)
        & (xx >= 215)
        & (xx <= 422)
        & (base_lum < 176)
        & (base[:, :, 2] >= base[:, :, 0] - 5)
        & (~((yy >= 818) & (base_lum >= 162)))
        & (~pants_bool)
    )
    sneaker_cc = keep_component_at(sneaker_upper_raw, [(252, 800), (384, 800)])
    sneaker_cc = fill_interior_holes(sneaker_cc, min_y=774)
    # Dilate 1px so zero anti-aliased fringe remains, keeping sole crisp
    k_snk = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3))
    sneaker_dil = (cv2.dilate(sneaker_cc.astype(np.uint8) * 255, k_snk) > 0) & (~((yy >= 820) & (qnc_lum >= 205)))
    alpha_sneakers = smooth_alpha(sneaker_dil, close_r=1, blur_sigma=0.85)

    # -------------------------------------------------------------------------
    # 8. EDGE-EXTRAPOLATED BILATERAL SHADING MAPS (`180 == 1.00x`)
    # -------------------------------------------------------------------------
    sh_tee = build_shade_channel(
        base, tee_cc, erode_px=3, bilateral_d=9, sigma_color=18, sigma_space=8, blur_sigma=0.9, ref_quantile=0.58, contrast=0.86
    )
    sh_polo = build_shade_channel(
        pol, polo_cc, erode_px=3, bilateral_d=9, sigma_color=24, sigma_space=9, blur_sigma=1.1, ref_quantile=0.56, contrast=0.84
    )
    sh_oxf = build_shade_channel(
        oxf, oxf_cc, erode_px=3, bilateral_d=9, sigma_color=16, sigma_space=8, blur_sigma=0.8, ref_quantile=0.58, contrast=0.90
    )
    sh_ls = build_shade_channel(
        qnc, ls_cc, erode_px=3, bilateral_d=11, sigma_color=28, sigma_space=11, blur_sigma=1.35, ref_quantile=0.55, contrast=0.82
    )

    sh_pants = build_shade_channel(
        qnc, pants_bool, erode_px=3, bilateral_d=9, sigma_color=20, sigma_space=9, blur_sigma=0.9, ref_quantile=0.56, contrast=0.88
    )
    sh_shorts = build_shade_channel(
        pol, shorts_bool, erode_px=3, bilateral_d=9, sigma_color=22, sigma_space=9, blur_sigma=1.0, ref_quantile=0.58, contrast=0.82
    )
    sh_sneakers = build_shade_channel(
        qnc, sneaker_dil, erode_px=2, bilateral_d=7, sigma_color=18, sigma_space=7, blur_sigma=0.7, ref_quantile=0.62, contrast=0.88
    )
    blz_mask = (yy >= 156) & (yy <= 482) & (np.max(255.0 - blz, axis=2) > 22)
    sh_blazer = build_shade_channel(
        blz, blz_mask, erode_px=2, bilateral_d=9, sigma_color=20, sigma_space=8, blur_sigma=0.9, ref_quantile=0.55, contrast=0.86
    )

    # Pack into 2 opaque 24-bit RGB vertical atlases (640 x 2571 = 3 stacked 640x857 bands).
    # Opaque RGB (no alpha channel) guarantees HTML5 Canvas 2D never premultiplies/corrupts channels!
    full_255 = np.full((H, W), 255, dtype=np.uint8)
    full_180 = np.full((H, W), 180, dtype=np.uint8)

    masks_band0 = np.stack([alpha_oxf, alpha_polo, alpha_tee], axis=2)          # BGR -> RGB=(tee, polo, oxf)
    masks_band1 = np.stack([alpha_pants, alpha_bare_arms, alpha_ls_crew], axis=2)  # BGR -> RGB=(ls_crew, bare_arms, pants)
    masks_band2 = np.stack([full_255, alpha_sneakers, alpha_shorts], axis=2)    # BGR -> RGB=(shorts, sneakers, 255)
    masks_atlas_bgr = np.vstack([masks_band0, masks_band1, masks_band2])

    shades_band0 = np.stack([sh_oxf, sh_polo, sh_tee], axis=2)                  # BGR -> RGB=(sh_tee, sh_polo, sh_oxf)
    shades_band1 = np.stack([sh_shorts, sh_pants, sh_ls], axis=2)               # BGR -> RGB=(sh_ls, sh_pants, sh_shorts)
    shades_band2 = np.stack([full_180, sh_blazer, sh_sneakers], axis=2)         # BGR -> RGB=(sh_sneakers, sh_blazer, 180)
    shades_atlas_bgr = np.vstack([shades_band0, shades_band1, shades_band2])

    for filename, bgr_arr in [("masks_atlas.png", masks_atlas_bgr), ("shades_atlas.png", shades_atlas_bgr)]:
        out_path = os.path.join(TRYON_DIR, filename)
        cv2.imwrite(out_path, bgr_arr, [cv2.IMWRITE_PNG_COMPRESSION, 9])
        sz_kb = os.path.getsize(out_path) / 1024.0
        print(f"Wrote {out_path} ({sz_kb:.1f} KB, shape={bgr_arr.shape})")


if __name__ == "__main__":
    main()
