"""Web assets for design v3 (photoreal set) from assets/v3/raw/real.

    python tools/prep-real.py

Gemini only hands over 572x1024 previews for most images, so scenes are upscaled
2x with a light sharpen (they are soft, photographic paintings; this holds up on phones).
"""
import subprocess
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "assets" / "v3" / "raw" / "real"
OUT = ROOT / "assets" / "v3" / "real"
OUT.mkdir(exist_ok=True)
W, H = 1144, 2048  # scene size (all scenes share the 0.5586 aspect)


def scene(src, name, q=80):
    im = Image.open(src).convert("RGB")
    if im.size != (W, H):
        im = im.resize((W, H), Image.LANCZOS).filter(ImageFilter.UnsharpMask(radius=1.6, percent=70, threshold=2))
    im.save(OUT / f"{name}.webp", "WEBP", quality=q, method=6)
    print(name, im.size)
    return im


scene(RAW / "house.jpg", "house")
for n in ("tree", "stairs", "table"):
    scene(RAW / f"{n}-prev.png", n)
scene(RAW / "gate-open-prev.png", "gate-open")
closed = scene(RAW / "gate-prev.png", "gate-closed")

# Door leaves cut from the closed gate, in preview-pixel units (572x1024) then scaled.
# Arch: an ellipse centred on the seam; below its springline the leaves are straight.
k = W / 572
X0, SEAM, X1, TOP, BOT = 178, 297, 418, 338, 750
CX, CY, RX, RY = 297, 436, 120, 98


def leaf(x0, x1, name):
    box = (round(x0 * k), round(TOP * k), round(x1 * k), round(BOT * k))
    part = closed.crop(box).convert("RGBA")
    m = Image.new("L", part.size, 0)
    d = ImageDraw.Draw(m)
    # rectangle below the springline + the arch ellipse
    d.rectangle((0, round((CY - TOP) * k), part.width, part.height), fill=255)
    ex = (round((CX - RX - x0) * k), round((CY - RY - TOP) * k), round((CX + RX - x0) * k), round((CY + RY - TOP) * k))
    d.ellipse(ex, fill=255)
    part.putalpha(m.filter(ImageFilter.GaussianBlur(1)))
    part.save(OUT / f"{name}.webp", "WEBP", quality=82, method=6)
    print(name, part.size, "box %", [round(b / s * 100, 3) for b, s in zip(box, (W, H, W, H))])


leaf(X0, SEAM, "leaf-l")
leaf(SEAM, X1, "leaf-r")

# Cut-outs on chroma screens
chroma = [sys.executable, str(ROOT / "tools" / "chroma.py")]
for src, dst, width, screen in (("couple-g.png", "couple.webp", 900, "green"),
                                ("groom-g.png", "groom.webp", 800, "green"),
                                ("bride-g.png", "bride.webp", 800, "green"),
                                ("fg-m.png", "fg.webp", 1400, "magenta")):
    subprocess.run(chroma + [str(RAW / src), str(OUT / dst), str(width), "-", screen], check=True)
