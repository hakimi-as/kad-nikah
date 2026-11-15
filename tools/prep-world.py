"""Web assets for the one-garden design (assets/v3/world).

    python tools/prep-world.py

Inputs in assets/v3/raw/real:
  world-2x.jpg (or world-1.jpg)     the whole garden, upscaled by tools/upscale.py
  gate-doors-2x.jpg (or gate-doors.png)   the carved gate, cropped to its doors
  full-couple-g.jpg                  the couple on a green screen
  full-fg-m.jpg                      foreground flowers on a magenta screen
"""
import subprocess
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "assets" / "v3" / "raw" / "real"
OUT = ROOT / "assets" / "v3" / "world"
OUT.mkdir(exist_ok=True)


def pick(*names):
    for n in names:
        if (RAW / n).exists():
            return RAW / n
    raise FileNotFoundError(names)


# The garden in four vertical tiles (big single images are hard on phones' memory)
world = Image.open(pick("world-2x.jpg", "world-1.jpg")).convert("RGB")
w, h = world.size
for i in range(4):
    world.crop((round(i * w / 4), 0, round((i + 1) * w / 4), h)).save(OUT / f"w{i}.webp", "WEBP", quality=78, method=6)
print("world", world.size)

gate = Image.open(pick("gate-doors-2x.jpg", "gate-doors.png")).convert("RGB")
gate.save(OUT / "gate.webp", "WEBP", quality=82, method=6)
print("gate", gate.size)

# The couple, as large as their source allows (the camera gets close)
chroma = [sys.executable, str(ROOT / "tools" / "chroma.py")]
subprocess.run(chroma + [str(RAW / "full-couple-g.jpg"), str(OUT / "couple.webp"), "1600", "-", "green"], check=True)

# Foreground flowers: the strip followed by its mirror image, so it repeats without a seam
subprocess.run(chroma + [str(RAW / "full-fg-m.jpg"), str(OUT / "_fg.webp"), "2000", "-", "magenta"], check=True)
fg = Image.open(OUT / "_fg.webp").convert("RGBA")
strip = Image.new("RGBA", (fg.width * 2, fg.height))
strip.paste(fg, (0, 0))
strip.paste(fg.transpose(Image.FLIP_LEFT_RIGHT), (fg.width, 0))
strip = strip.resize((strip.width * 600 // strip.height, 600), Image.LANCZOS)
strip.save(OUT / "fg-strip.webp", "WEBP", quality=80, method=6)
(OUT / "_fg.webp").unlink()
print("fg strip", strip.size)
