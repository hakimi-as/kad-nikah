"""2x AI upscale (OpenCV EDSR) in overlapping tiles, so zoom-ins stay sharp.

    python tools/upscale.py <in> <out> <EDSR_x2.pb> [max_seconds]

Resumable: each finished tile is saved next to <out> (in <out>.tiles/), so the job can
run in short chunks; it stops after max_seconds and carries on where it left off on the
next run. When every tile is done it writes <out>.
The model file isn't in the repo: github.com/Saafke/EDSR_Tensorflow (models/EDSR_x2.pb).
"""
import sys
import time
from pathlib import Path

import cv2
import numpy as np

src, dst, model = sys.argv[1:4]
budget = float(sys.argv[4]) if len(sys.argv) > 4 else 1e9
cache = Path(dst + ".tiles")
cache.mkdir(exist_ok=True)

img = cv2.imread(src)
h, w = img.shape[:2]
T, P = 384, 16  # tile, overlap padding
tiles = [(x, y) for y in range(0, h, T) for x in range(0, w, T)]
todo = [t for t in tiles if not (cache / f"{t[0]}_{t[1]}.png").exists()]
print(f"{len(tiles) - len(todo)}/{len(tiles)} tiles already done", flush=True)

t0 = time.time()
if todo:
    sr = cv2.dnn_superres.DnnSuperResImpl_create()
    sr.readModel(model)
    sr.setModel("edsr", 2)
for x, y in todo:
    if time.time() - t0 > budget:
        print("time budget used; run again to continue", flush=True)
        sys.exit(2)
    x0, y0 = max(0, x - P), max(0, y - P)
    x1, y1 = min(w, x + T + P), min(h, y + T + P)
    up = sr.upsample(img[y0:y1, x0:x1])
    # keep only the tile's own area (drop the padding, which has edge artifacts)
    ox, oy = (x - x0) * 2, (y - y0) * 2
    tw, th = (min(x + T, w) - x) * 2, (min(y + T, h) - y) * 2
    cv2.imwrite(str(cache / f"{x}_{y}.png"), up[oy:oy + th, ox:ox + tw])
    print(f"tile {x},{y} done ({time.time() - t0:.0f}s)", flush=True)

out = np.zeros((h * 2, w * 2, 3), np.uint8)
for x, y in tiles:
    t = cv2.imread(str(cache / f"{x}_{y}.png"))
    out[y * 2:y * 2 + t.shape[0], x * 2:x * 2 + t.shape[1]] = t
cv2.imwrite(dst, out, [cv2.IMWRITE_JPEG_QUALITY, 95])
print("done", out.shape[1], "x", out.shape[0])
