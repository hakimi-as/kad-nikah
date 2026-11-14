"""Cut flowers off a white studio background with OpenCV GrabCut.

Better than tools/cutout.py for images with WHITE flowers (peonies) and soft grey
shadows: a neutral-colour flood fill seeds GrabCut, which then decides each
pixel using colour models AND smoothness, so white petal edges next to the
white background aren't bitten off.

    python tools/cutout_grabcut.py <input> <output.webp> [width=1200] [preview.png]
"""
import sys

import cv2
import numpy as np
from PIL import Image


def neutral_flood(rgb, chroma_max=7, bright_min=120):
    """Light, colourless pixels connected to the border (background + its soft shadow)."""
    a = rgb.astype(np.int16)
    cand = ((a.max(2) - a.min(2)) <= chroma_max) & (a.mean(2) >= bright_min)
    h, w = cand.shape
    flood = np.zeros((h + 2, w + 2), np.uint8)
    img = np.where(cand, 255, 0).astype(np.uint8)
    for x in range(0, w, 4):
        for y in (0, h - 1):
            if img[y, x] == 255 and flood[y + 1, x + 1] == 0:
                cv2.floodFill(img, flood, (x, y), 128)
    for y in range(0, h, 4):
        for x in (0, w - 1):
            if img[y, x] == 255 and flood[y + 1, x + 1] == 0:
                cv2.floodFill(img, flood, (x, y), 128)
    return img == 128


def cutout(src, dst, width=1200, preview=None):
    pil = Image.open(src).convert("RGB")
    pil = pil.resize((width, round(pil.height * width / pil.width)), Image.LANCZOS)
    rgb = np.asarray(pil)
    bgr = cv2.cvtColor(rgb, cv2.COLOR_RGB2BGR)

    bg = neutral_flood(rgb)
    a = rgb.astype(np.int16)
    chroma = a.max(2) - a.min(2)

    mask = np.full(bg.shape, cv2.GC_PR_FGD, np.uint8)
    mask[bg] = cv2.GC_PR_BGD
    deep_bg = cv2.erode(bg.astype(np.uint8), np.ones((25, 25), np.uint8)) > 0
    mask[deep_bg] = cv2.GC_BGD                      # far from any flower: certainly background
    mask[(chroma > 30) & ~bg] = cv2.GC_FGD          # clearly coloured: certainly flower/leaf

    bgd, fgd = np.zeros((1, 65), np.float64), np.zeros((1, 65), np.float64)
    cv2.grabCut(bgr, mask, None, bgd, fgd, 6, cv2.GC_INIT_WITH_MASK)
    fg = np.isin(mask, (cv2.GC_FGD, cv2.GC_PR_FGD)).astype(np.uint8)

    # Drop tiny specks, then a soft 1px edge
    n, labels, stats, _ = cv2.connectedComponentsWithStats(fg, 8)
    for i in range(1, n):
        if stats[i, cv2.CC_STAT_AREA] < 80:
            fg[labels == i] = 0
    alpha = cv2.GaussianBlur(fg.astype(np.float32), (3, 3), 0.8)

    # Un-blend edge pixels from the white background (removes the white fringe)
    al = alpha[..., None]
    rgbf = rgb.astype(np.float32)
    clean = np.where(al > 0.02, (rgbf - (1 - al) * 255) / np.maximum(al, 0.02), 0)
    out = np.dstack([np.clip(clean, 0, 255), alpha * 255]).astype(np.uint8)

    im = Image.fromarray(out, "RGBA")
    bbox = im.getbbox()
    if bbox:
        im = im.crop(bbox)
    im.save(dst, "WEBP", quality=84, method=6)
    print(f"{dst}: {im.width}x{im.height}")
    if preview:
        p = Image.new("RGBA", im.size, (15, 59, 46, 255))
        p.alpha_composite(im)
        p.convert("RGB").save(preview)


if __name__ == "__main__":
    a = sys.argv[1:]
    cutout(a[0], a[1], int(a[2]) if len(a) > 2 else 1200, a[3] if len(a) > 3 else None)
