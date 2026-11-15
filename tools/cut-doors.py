"""Split the gate picture into a fixed frame (arch, roses, sky) and two door leaves.

    python tools/cut-doors.py

Only the leaves swing when the gate opens; the frame stays put (or the camera walks
through it), so the sky and roses never turn with the doors.
Door shape, as fractions of assets/v3/world/gate.webp: a rectangle from x .055–.945,
y .45–.97 under a half-ellipse arch peaking at y .265 above the seam (x .5).
"""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "assets" / "v3" / "world"
X0, X1, SPRING, TOP, BOT, SEAM = .055, .945, .45, .265, .97, .5

gate = Image.open(OUT / "gate.webp").convert("RGBA")
W, H = gate.size
mask = Image.new("L", gate.size, 0)
d = ImageDraw.Draw(mask)
d.rectangle((X0 * W, SPRING * H, X1 * W, BOT * H), fill=255)
d.ellipse((X0 * W, TOP * H, X1 * W, (2 * SPRING - TOP) * H), fill=255)
mask = mask.filter(ImageFilter.GaussianBlur(1.2))

# the frame: the gate with a hole where the doors are
frame = gate.copy()
frame.putalpha(Image.eval(mask, lambda v: 255 - v))
frame.save(OUT / "gate-frame.webp", "WEBP", quality=82, method=6)

# the two leaves
for name, a, b in (("leaf-l", X0, SEAM), ("leaf-r", SEAM, X1)):
    box = (round(a * W), round(TOP * H), round(b * W), round(BOT * H))
    leaf = gate.crop(box)
    leaf.putalpha(mask.crop(box))
    leaf.save(OUT / f"{name}.webp", "WEBP", quality=84, method=6)
    print(name, leaf.size, [round(v / s * 100, 3) for v, s in zip(box, (W, H, W, H))])
print("frame", frame.size)
