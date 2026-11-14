"""Cut a flower image off its white background and save a web-ready WebP.

Only near-white pixels CONNECTED TO THE IMAGE BORDER are removed, so white
petals inside a bouquet (white roses, baby's breath) stay intact.

    python tools/cutout.py <input> <output.webp> [width=900] [tolerance=34]
"""
import sys

import numpy as np
from PIL import Image


def cutout(src, dst, width=900, tol=34):
    img = Image.open(src).convert("RGB")
    img = img.resize((width, round(img.height * width / img.width)), Image.LANCZOS)
    rgb = np.asarray(img).astype(np.float32)

    # How far each pixel is from pure white (0 = white)
    dist = (255 - rgb).max(axis=2)
    candidate = dist < tol

    # Flood fill from the border through near-white pixels (iterative dilation)
    bg = np.zeros_like(candidate)
    bg[0, :], bg[-1, :], bg[:, 0], bg[:, -1] = candidate[0, :], candidate[-1, :], candidate[:, 0], candidate[:, -1]
    while True:
        grown = bg.copy()
        grown[1:, :] |= bg[:-1, :]
        grown[:-1, :] |= bg[1:, :]
        grown[:, 1:] |= bg[:, :-1]
        grown[:, :-1] |= bg[:, 1:]
        grown &= candidate
        if (grown == bg).all():
            break
        bg = grown

    # Alpha: opaque subject; background pixels fade by how non-white they are
    # (soft anti-aliased edge), and faint leftovers are dropped to avoid haze
    alpha = np.where(bg, np.clip(dist / tol, 0, 1) ** 1.6, 1.0)
    alpha[alpha < 0.25] = 0

    # Remove the white fringe: un-blend semi-transparent edge pixels from white
    a = alpha[..., None]
    with np.errstate(divide="ignore", invalid="ignore"):
        clean = np.where(a > 0, (rgb - (1 - a) * 255) / np.maximum(a, 1e-3), 0)
    clean = np.clip(clean, 0, 255)

    out = np.dstack([clean, alpha * 255]).astype(np.uint8)
    im = Image.fromarray(out, "RGBA")
    bbox = im.getbbox()  # trim empty margins
    if bbox:
        im = im.crop(bbox)
    im.save(dst, "WEBP", quality=82, method=6)
    print(f"{dst}: {im.width}x{im.height}")


if __name__ == "__main__":
    args = sys.argv[1:]
    cutout(args[0], args[1],
           int(args[2]) if len(args) > 2 else 900,
           int(args[3]) if len(args) > 3 else 34)
