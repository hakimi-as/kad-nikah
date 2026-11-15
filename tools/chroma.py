"""Cut an illustration off a flat green-screen background.

    python tools/chroma.py <input> <output.webp> [width] [preview.png]

Alpha comes from how much greener than red/blue each pixel is, so soft veils
keep their see-through edges; green spill on the edges is pulled back to grey.
"""
import sys

import numpy as np
from PIL import Image, ImageFilter


def key(img):
    a = np.asarray(img.convert("RGB")).astype(np.float32)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    spill = g - np.maximum(r, b)              # 0 on the subject, ~255 on the screen
    alpha = 1 - np.clip((spill - 25) / 90, 0, 1)
    # despill: never let green exceed the brighter of red/blue
    a[..., 1] = np.minimum(g, np.maximum(r, b) + 4)
    out = np.dstack([a, alpha * 255]).astype(np.uint8)
    im = Image.fromarray(out, "RGBA")
    # shave the 1px fringe left by JPEG blocks
    al = im.getchannel("A").filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.6))
    im.putalpha(al)
    return im


def main():
    src, dst = sys.argv[1], sys.argv[2]
    width = int(sys.argv[3]) if len(sys.argv) > 3 else 0
    im = key(Image.open(src))
    im = im.crop(im.getchannel("A").point(lambda v: 255 if v > 8 else 0).getbbox())
    if width and im.width != width:
        im = im.resize((width, round(im.height * width / im.width)), Image.LANCZOS)
    im.save(dst, "WEBP", quality=88, method=6)
    print(f"{dst}: {im.width}x{im.height}")
    if len(sys.argv) > 4:
        bg = Image.new("RGBA", im.size, (11, 58, 46, 255))
        bg.alpha_composite(im)
        bg.convert("RGB").save(sys.argv[4])


if __name__ == "__main__":
    main()
