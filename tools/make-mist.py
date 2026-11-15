"""Soft white mist cloud (the backdrop behind text in design v3).

    python tools/make-mist.py
"""
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

W, H = 900, 700
rng = np.random.default_rng(7)
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)

# Many soft puffs inside an ellipse: denser in the middle, wispy at the edges
alpha = np.zeros((H, W), np.float32)
for _ in range(140):
    ang = rng.uniform(0, 2 * np.pi)
    rad = rng.uniform(0, 1) ** 0.7
    cx = W / 2 + np.cos(ang) * rad * W * 0.36
    cy = H / 2 + np.sin(ang) * rad * H * 0.34
    r = rng.uniform(70, 160) * (1.15 - rad * 0.5)
    alpha += np.exp(-((xx - cx) ** 2 + (yy - cy) ** 2) / (2 * r * r)) * rng.uniform(0.25, 0.6)

# Fine billowy texture
noise = Image.fromarray((rng.random((H // 8, W // 8)) * 255).astype(np.uint8)).resize((W, H), Image.BICUBIC)
noise = np.asarray(noise.filter(ImageFilter.GaussianBlur(6)), np.float32) / 255
alpha = np.clip(alpha / np.percentile(alpha, 70), 0, 1) * (0.8 + 0.2 * noise)
# fade to nothing well before the canvas edge
edge = 1 - np.clip(((xx - W / 2) / (W * 0.5)) ** 2 + ((yy - H / 2) / (H * 0.5)) ** 2, 0, 1)
alpha = np.clip(alpha * edge ** 0.6 * 1.15, 0, 0.96)

img = np.dstack([np.full((H, W, 3), 255, np.uint8), (alpha * 255).astype(np.uint8)])
out = Path(__file__).resolve().parent.parent / "assets" / "v3" / "mist.webp"
Image.fromarray(img, "RGBA").filter(ImageFilter.GaussianBlur(2)).save(out, "WEBP", quality=80, method=6)
print(out)
