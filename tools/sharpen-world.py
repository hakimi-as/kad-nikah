"""Sharper garden tiles from a Real-ESRGAN 4x upscale (assets/v3/world/w0-w3, n0-n3).

    python tools/sharpen-world.py [height]

Inputs in assets/v3/raw/real (made with realesrgan-ncnn-vulkan -n realesrgan-x4plus):
  world-4x.png         the day garden (from world-1.jpg)
  world-night-4x.png   the night garden (from world-night.jpg)
The 4x picture is brought down to `height` (default 2880, the size the page is built
for) so it keeps the upscaler's crisp detail without costing phones more memory.
"""
import sys
from pathlib import Path

from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "assets" / "v3" / "raw" / "real"
OUT = ROOT / "assets" / "v3" / "world"
H = int(sys.argv[1]) if len(sys.argv) > 1 else 2880

for src, prefix in (("world-4x.png", "w"), ("world-night-4x.png", "n")):
    if not (RAW / src).exists():
        print("missing", src)
        continue
    im = Image.open(RAW / src).convert("RGB")
    im = im.resize((round(im.width * H / im.height), H), Image.LANCZOS)
    im = im.filter(ImageFilter.UnsharpMask(radius=1.2, percent=60, threshold=2))
    w = im.width
    for i in range(4):
        im.crop((round(i * w / 4), 0, round((i + 1) * w / 4), H)).save(
            OUT / f"{prefix}{i}.webp", "WEBP", quality=82, method=6)
    print(prefix, im.size)
