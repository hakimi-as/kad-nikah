"""2x AI upscale (OpenCV EDSR) in overlapping tiles, so zoom-ins stay sharp.

    python tools/upscale.py <in> <out> <EDSR_x2.pb>

The model file isn't in the repo: github.com/Saafke/EDSR_Tensorflow (models/EDSR_x2.pb).
"""
import sys
import time

import cv2
import numpy as np

src, dst, model = sys.argv[1:4]
sr = cv2.dnn_superres.DnnSuperResImpl_create()
sr.readModel(model)
sr.setModel("edsr", 2)

img = cv2.imread(src)
h, w = img.shape[:2]
T, P = 384, 16  # tile, overlap padding
out = np.zeros((h * 2, w * 2, 3), np.uint8)
t0 = time.time()
n = 0
for y in range(0, h, T):
    for x in range(0, w, T):
        x0, y0 = max(0, x - P), max(0, y - P)
        x1, y1 = min(w, x + T + P), min(h, y + T + P)
        up = sr.upsample(img[y0:y1, x0:x1])
        # keep only the tile's own area (drop the padding, which has edge artifacts)
        ox, oy = (x - x0) * 2, (y - y0) * 2
        tw, th = (min(x + T, w) - x) * 2, (min(y + T, h) - y) * 2
        out[y * 2:y * 2 + th, x * 2:x * 2 + tw] = up[oy:oy + th, ox:ox + tw]
        n += 1
        if n % 10 == 0:
            print(f"{n} tiles, {time.time() - t0:.0f}s", flush=True)
cv2.imwrite(dst, out, [cv2.IMWRITE_JPEG_QUALITY, 95])
print("done", out.shape[1], "x", out.shape[0], f"{time.time() - t0:.0f}s")
