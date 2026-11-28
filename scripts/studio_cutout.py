#!/usr/bin/env python3
"""
Studio Cutout & De-Wrinkle White-Background Normalizer for Virtual Closet.
1. Auto-rotates iPhone/camera EXIF orientation.
2. Isolates the garment cleanly using U2-Net salient segmentation (rembg), removing hangers, beds, floors, and clutter.
3. Applies gentle interior bilateral fabric pressing (softens broad fold/wrinkle shadows while preserving collar, buttons, seams, Donegal flecks, and stripes).
4. Centers symmetrically on a crisp 1024x1024 pure #FFFFFF studio canvas.
"""
import sys
import os
import numpy as np
import cv2
from PIL import Image, ImageOps
from rembg import new_session, remove

try:
    from pillow_heif import register_heif_opener
    register_heif_opener()
except ImportError:
    pass

_SESSION = None


def _get_session():
    global _SESSION
    if _SESSION is None:
        _SESSION = new_session("u2netp")
    return _SESSION


def process_to_white_studio(input_path: str, output_path: str, size: int = 1024) -> None:
    im = Image.open(input_path)
    im = ImageOps.exif_transpose(im)
    rgba = im.convert("RGBA")

    # Limit input working size for fast segmentation (~0.7s)
    max_in = 1280
    if max(rgba.size) > max_in:
        rgba.thumbnail((max_in, max_in), Image.Resampling.LANCZOS)

    # Check if image is ALREADY isolated on a pure white studio background
    arr_in = np.array(rgba)
    rgb_in = arr_in[:, :, :3]
    corners = np.concatenate([
        rgb_in[:12, :12].reshape(-1, 3),
        rgb_in[:12, -12:].reshape(-1, 3),
        rgb_in[-12:, :12].reshape(-1, 3),
        rgb_in[-12:, -12:].reshape(-1, 3),
    ], axis=0)
    already_white_bg = bool(np.mean(corners > 246) > 0.92 and rgba.mode != "RGBA" or np.all(arr_in[:, :, 3] == 255) and np.mean(corners > 246) > 0.95)

    # Run fast U2-Net garment segmentation (~0.6s)
    cut = remove(rgba, session=_get_session())
    cut_arr = np.array(cut)
    alpha = cut_arr[:, :, 3]

    # Fallback if segmentation mask is unexpectedly tiny (<2% area) on an already-white e-commerce shot
    if np.mean(alpha > 30) < 0.02 and already_white_bg:
        gray = cv2.cvtColor(rgb_in, cv2.COLOR_RGB2GRAY)
        alpha = np.where(gray < 247, 255, 0).astype(np.uint8)
        rgb = rgb_in.copy()
    else:
        rgb = cut_arr[:, :, :3]

    # Clean tiny isolated noise specks in alpha mask & slightly feather 1px edge to prevent jagged halos
    _, bin_mask = cv2.threshold(alpha, 24, 255, cv2.THRESH_BINARY)
    num_labels, labels, stats, _ = cv2.connectedComponentsWithStats(bin_mask, connectivity=8)
    if num_labels > 1:
        max_area = int(np.max(stats[1:, cv2.CC_STAT_AREA]))
        clean_alpha = np.zeros_like(alpha)
        for lbl in range(1, num_labels):
            if stats[lbl, cv2.CC_STAT_AREA] >= max(max_area * 0.035, 120):
                clean_alpha[labels == lbl] = alpha[labels == lbl]
        alpha = clean_alpha

    # Erode 1px and smooth alpha slightly to eliminate dark background fringe
    kernel3 = np.ones((3, 3), np.uint8)
    eroded_mask = cv2.erode((alpha > 180).astype(np.uint8) * 255, kernel3, iterations=1)
    interior_mask = cv2.erode(eroded_mask, np.ones((9, 9), np.uint8), iterations=1) > 0

    # Gentle studio fabric press: soften low-frequency wrinkle/crease luminance shadows inside garment interior
    # while preserving seams, weave, stripes, buttons, and exact garment chromaticity!
    lab = cv2.cvtColor(rgb, cv2.COLOR_RGB2LAB)
    l_chan, a_chan, b_chan = cv2.split(lab)
    l_smooth = cv2.bilateralFilter(l_chan, d=9, sigmaColor=18, sigmaSpace=18)
    # Blend 52% smoothed luminance + 48% crisp detail inside garment interior only (keeps seams/weave sharp!)
    l_pressed = l_chan.copy()
    blended = np.clip(0.52 * l_smooth.astype(np.float32) + 0.48 * l_chan.astype(np.float32) + 2.5, 0, 255).astype(np.uint8)
    l_pressed[interior_mask] = blended[interior_mask]
    rgb_pressed = cv2.cvtColor(cv2.merge([l_pressed, a_chan, b_chan]), cv2.COLOR_LAB2RGB)

    # Crop tightly around the segmented garment
    ys, xs = np.where(alpha > 28)
    if len(xs) == 0 or len(ys) == 0:
        # Safe fallback: resize original on white
        canvas = Image.new("RGB", (size, size), (255, 255, 255))
        im_rgb = rgba.convert("RGB")
        im_rgb.thumbnail((int(size * 0.84), int(size * 0.84)), Image.Resampling.LANCZOS)
        ox = (size - im_rgb.width) // 2
        oy = (size - im_rgb.height) // 2
        canvas.paste(im_rgb, (ox, oy))
        canvas.save(output_path, "JPEG", quality=93, optimize=True)
        return

    x0, x1 = int(xs.min()), int(xs.max()) + 1
    y0, y1 = int(ys.min()), int(ys.max()) + 1

    crop_rgb = rgb_pressed[y0:y1, x0:x1]
    crop_alpha = cv2.GaussianBlur(alpha[y0:y1, x0:x1], (3, 3), 0.6)

    # Composite onto pure #FFFFFF
    a_norm = (crop_alpha.astype(np.float32) / 255.0)[:, :, None]
    comp = (crop_rgb.astype(np.float32) * a_norm + 255.0 * (1.0 - a_norm)).clip(0, 255).astype(np.uint8)

    crop_pil = Image.fromarray(comp, mode="RGB")
    target_box = int(size * 0.84)  # 8% clean breathing margin on all 4 sides
    crop_pil.thumbnail((target_box, target_box), Image.Resampling.LANCZOS)

    canvas = Image.new("RGB", (size, size), (255, 255, 255))
    ox = (size - crop_pil.width) // 2
    oy = (size - crop_pil.height) // 2
    canvas.paste(crop_pil, (ox, oy))

    os.makedirs(os.path.dirname(output_path), exist_ok=True)
    canvas.save(output_path, "JPEG", quality=93, optimize=True)


if __name__ == "__main__":
    if len(sys.argv) < 3:
        print("Usage: studio_cutout.py <input> <output>", file=sys.stderr)
        sys.exit(1)
    process_to_white_studio(sys.argv[1], sys.argv[2])
