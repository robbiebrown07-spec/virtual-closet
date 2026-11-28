#!/usr/bin/env python3
"""
Crisp Studio Cutout & White-Background Normalizer for Virtual Closet.
1. Auto-rotates iPhone/camera EXIF orientation.
2. Isolates the garment cleanly using full U2-Net (176MB ONNX) when available (falling back to rembg u2netp),
   trimming stray background clutter and wire hanger hooks.
3. Preserves 100% of crisp fabric weave, stitching, buttons, and neck tags (no interior blur).
4. Centers symmetrically on a 1024x1024 pure #FFFFFF studio canvas.
"""
import os
import sys
import cv2
import numpy as np
from PIL import Image, ImageFilter, ImageOps

try:
    from pillow_heif import register_heif_opener
    register_heif_opener()
except ImportError:
    pass

_ORT_SESS = None
_REMBG_SESS = None


def _segment_full_u2net(rgb_arr: np.ndarray) -> np.ndarray:
    global _ORT_SESS, _REMBG_SESS
    u2_path = "/home/antigravity/.rembg/models/u2net/u2net.onnx"
    if os.path.exists(u2_path):
        import onnxruntime as ort
        if _ORT_SESS is None:
            _ORT_SESS = ort.InferenceSession(u2_path, providers=["CPUExecutionProvider"])
        in_name = _ORT_SESS.get_inputs()[0].name
        h, w, _ = rgb_arr.shape
        inp = cv2.resize(rgb_arr, (320, 320), interpolation=cv2.INTER_AREA).astype(np.float32) / 255.0
        tmp = np.zeros((320, 320, 3), dtype=np.float32)
        tmp[:, :, 0] = (inp[:, :, 0] - 0.485) / 0.229
        tmp[:, :, 1] = (inp[:, :, 1] - 0.456) / 0.224
        tmp[:, :, 2] = (inp[:, :, 2] - 0.406) / 0.225
        blob = np.transpose(tmp, (2, 0, 1))[None, :, :, :]
        pred = _ORT_SESS.run(None, {in_name: blob})[0][0, 0]
        ma, mi = float(pred.max()), float(pred.min())
        pred = (pred - mi) / max(1e-6, ma - mi)
        mask = cv2.resize(pred, (w, h), interpolation=cv2.INTER_CUBIC)
        return np.clip(mask * 255.0, 0, 255).astype(np.uint8)

    from rembg import new_session, remove
    if _REMBG_SESS is None:
        _REMBG_SESS = new_session("u2netp")
    cut = remove(Image.fromarray(rgb_arr).convert("RGBA"), session=_REMBG_SESS)
    return np.array(cut)[:, :, 3]


def process_to_white_studio(input_path: str, output_path: str, size: int = 1024) -> None:
    im = Image.open(input_path)
    im = ImageOps.exif_transpose(im).convert("RGB")
    if max(im.size) > 1440:
        im.thumbnail((1440, 1440), Image.Resampling.LANCZOS)

    rgb = np.array(im)
    alpha = _segment_full_u2net(rgb)

    _, bin_mask = cv2.threshold(alpha, 40, 255, cv2.THRESH_BINARY)
    nl, labels, stats, _ = cv2.connectedComponentsWithStats(bin_mask, connectivity=8)
    if nl > 1:
        max_area = int(np.max(stats[1:, cv2.CC_STAT_AREA]))
        clean_alpha = np.zeros_like(alpha)
        for lbl in range(1, nl):
            if stats[lbl, cv2.CC_STAT_AREA] >= max_area * 0.28:
                clean_alpha[labels == lbl] = alpha[labels == lbl]
        alpha = clean_alpha

    alpha_er = cv2.erode(alpha, np.ones((3, 3), np.uint8), iterations=1)
    alpha_soft = cv2.GaussianBlur(alpha_er, (3, 3), 0.7)

    ys, xs = np.where(alpha_soft > 28)
    if len(xs) < 40:
        canvas = Image.new("RGB", (size, size), (255, 255, 255))
        im.thumbnail((int(size * 0.85), int(size * 0.85)), Image.Resampling.LANCZOS)
        canvas.paste(im, ((size - im.width) // 2, (size - im.height) // 2))
        canvas.save(output_path, "JPEG", quality=93, optimize=True)
        return

    x0, x1 = int(xs.min()), int(xs.max()) + 1
    y0, y1 = int(ys.min()), int(ys.max()) + 1
    cr_rgb = rgb[y0:y1, x0:x1]
    cr_a = (alpha_soft[y0:y1, x0:x1].astype(np.float32) / 255.0)[:, :, None]
    comp = (cr_rgb.astype(np.float32) * cr_a + 255.0 * (1.0 - cr_a)).clip(0, 255).astype(np.uint8)

    crop_pil = Image.fromarray(comp, mode="RGB").filter(
        ImageFilter.UnsharpMask(radius=1.0, percent=112, threshold=3)
    )
    target_box = int(size * 0.85)
    crop_pil.thumbnail((target_box, target_box), Image.Resampling.LANCZOS)

    canvas = Image.new("RGB", (size, size), (255, 255, 255))
    canvas.paste(crop_pil, ((size - crop_pil.width) // 2, (size - crop_pil.height) // 2))

    os.makedirs(os.path.dirname(output_path), exist_ok=True)
    canvas.save(output_path, "JPEG", quality=93, optimize=True)


if __name__ == "__main__":
    if len(sys.argv) < 3:
        print("Usage: studio_cutout.py <input> <output>", file=sys.stderr)
        sys.exit(1)
    process_to_white_studio(sys.argv[1], sys.argv[2])
