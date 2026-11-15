"""Turn the raw Gemini images in assets/v3/raw into web assets for design v3.

    python tools/prep-v3.py
"""
import subprocess
import sys
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "assets" / "v3" / "raw"
OUT = ROOT / "assets" / "v3"


def save(im, name, width=None, q=82):
    if width and im.width > width:
        im = im.resize((width, round(im.height * width / im.width)), Image.LANCZOS)
    im.save(OUT / name, "WEBP", quality=q, method=6)
    print(f"{name}: {im.width}x{im.height}")


# Scenes: tall backgrounds the camera moves across
for n in ("house", "tree", "table"):
    save(Image.open(RAW / f"{n}.jpg").convert("RGB"), f"{n}.webp", 1200)

# Gate: split down the seam so each door can swing on its own hinge
gate = Image.open(RAW / "gate.jpg").convert("RGB")
mid = gate.width // 2
save(gate.crop((0, 0, mid, gate.height)), "gate-l.webp", 600, 80)
save(gate.crop((mid, 0, gate.width, gate.height)), "gate-r.webp", 600, 80)

# Props: a 3 x 2 sheet on white, cut apart then each cut out
props = Image.open(RAW / "props.png").convert("RGB")
names = ["ring", "calendar", "clock", "phone", "pin", "envelope"]
cw, ch = props.width / 3, props.height / 2
for i, n in enumerate(names):
    x, y = i % 3, i // 3
    cell = props.crop((round(x * cw), round(y * ch), round((x + 1) * cw), round((y + 1) * ch)))
    tmp = RAW / f"_cell-{n}.png"
    cell.save(tmp)
    subprocess.run([sys.executable, str(ROOT / "tools" / "cutout_grabcut.py"), str(tmp),
                    str(OUT / f"prop-{n}.webp"), "300"], check=True)
    tmp.unlink()
    # Fill holes the cutout punched in white parts (calendar page, pin centre):
    # anything transparent that isn't connected to the border becomes solid again
    cut = Image.open(OUT / f"prop-{n}.webp").convert("RGBA")
    a = np.asarray(cut.getchannel("A")).copy()
    solid = np.where(a > 40, 255, 0).astype(np.uint8)
    flood = np.pad(solid, 1)
    cv2.floodFill(flood, None, (0, 0), 128)
    holes = flood[1:-1, 1:-1] == 0
    if n == "calendar":  # the page isn't fully outlined, so fill the whole convex shape
        hull = np.zeros_like(solid)
        pts = cv2.findNonZero(np.where(a > 120, 255, 0).astype(np.uint8))
        cv2.fillConvexPoly(hull, cv2.convexHull(pts), 255)
        holes |= (hull > 0) & (a <= 40)
    if holes.any():
        a[holes] = 255
        cut.putalpha(Image.fromarray(a))
        # the cutout may have blanked the colour there too: paint it paper-white
        px = np.asarray(cut).copy()
        px[holes, :3] = np.maximum(px[holes, :3], 240)
        Image.fromarray(px, "RGBA").save(OUT / f"prop-{n}.webp", "WEBP", quality=85, method=6)
        print(f"  filled {int(holes.sum())} px of holes in prop-{n}")
