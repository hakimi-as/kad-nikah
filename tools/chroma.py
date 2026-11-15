"""Cut an illustration off a flat chroma-key background.

    python tools/chroma.py <input> <output.webp> [width] [preview.png] [green|magenta]

Green screen for white/silver subjects; magenta for anything with green leaves.
Alpha comes from how far each pixel leans towards the key colour, so soft veils
keep their see-through edges; key-colour spill on the edges is pulled back.
"""
import sys

import numpy as np
from PIL import Image, ImageFilter


def key(img, screen="green"):
    a = np.asarray(img.convert("RGB")).astype(np.float32)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    if screen == "magenta":
        spill = np.minimum(r, b) - g          # 0 on the subject, ~255 on the screen
    else:
        spill = g - np.maximum(r, b)
    alpha = 1 - np.clip((spill - 25) / 90, 0, 1)
    # despill: pull the key colour back to neutral on soft edges
    if screen == "magenta":
        cap = g + 4
        a[..., 0] = np.where(spill > 0, np.minimum(r, np.maximum(cap, r - spill)), r)
        a[..., 2] = np.where(spill > 0, np.minimum(b, np.maximum(cap, b - spill)), b)
    else:
        a[..., 1] = np.minimum(g, np.maximum(r, b) + 4)
    out = np.dstack([a, alpha * 255]).astype(np.uint8)
    im = Image.fromarray(out, "RGBA")
    # shave the 1px fringe left by JPEG blocks
    al = im.getchannel("A").filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.6))
    im.putalpha(al)
    return im


def main():
    src, dst = sys.argv[1], sys.argv[2]
    width = int(sys.argv[3]) if len(sys.argv) > 3 and sys.argv[3] != "0" else 0
    preview = sys.argv[4] if len(sys.argv) > 4 and sys.argv[4] != "-" else None
    screen = sys.argv[5] if len(sys.argv) > 5 else "green"
    im = key(Image.open(src), screen)
    if screen == "green":  # a single figure: drop stray smudges the AI left on the screen
        import cv2
        a = np.asarray(im.getchannel("A"))
        n, lab, stats, _ = cv2.connectedComponentsWithStats((a > 40).astype(np.uint8), connectivity=8)
        if n > 2:
            big = stats[1:, cv2.CC_STAT_AREA].max()
            keep = np.isin(lab, [i for i in range(1, n) if stats[i, cv2.CC_STAT_AREA] > big * .05])
            near = cv2.dilate(keep.astype(np.uint8), np.ones((9, 9), np.uint8)) > 0  # keep soft edges
            im.putalpha(Image.fromarray(np.where(near, a, 0).astype(np.uint8)))
    im = im.crop(im.getchannel("A").point(lambda v: 255 if v > 8 else 0).getbbox())
    if width and im.width != width:
        im = im.resize((width, round(im.height * width / im.width)), Image.LANCZOS)
        if width > im.width:  # upscaled: restore a little crispness
            im = im.filter(ImageFilter.UnsharpMask(radius=1.2, percent=60, threshold=2))
    im.save(dst, "WEBP", quality=88, method=6)
    print(f"{dst}: {im.width}x{im.height}")
    if preview:
        bg = Image.new("RGBA", im.size, (11, 58, 46, 255))
        bg.alpha_composite(im)
        bg.convert("RGB").save(preview)


if __name__ == "__main__":
    main()
