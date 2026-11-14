"""Generate the stationery textures used by css/stationery.css.

    python tools/make-textures.py

assets/paper/grain.webp   tileable cotton-paper grain (multiply over ivory)
assets/paper/linen.webp   tileable linen weave overlay for the emerald background
assets/paper/deckle.png   mask with a soft torn edge, used as a 9-slice mask border
"""
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

OUT = Path(__file__).resolve().parent.parent / "assets" / "paper"
OUT.mkdir(parents=True, exist_ok=True)
rng = np.random.default_rng(7)


def tileable_noise(size, scale):
    """Smooth noise that wraps seamlessly (blurred with wrap-around borders)."""
    n = rng.random((size, size)).astype(np.float32)
    k = int(scale) * 2 + 1
    n = cv2.GaussianBlur(np.tile(n, (3, 3)), (k, k), scale)[size:2 * size, size:2 * size]
    return (n - n.min()) / (n.max() - n.min())


# Cotton paper: fine speckle + soft clouding + a few short fibres
S = 320
grain = 0.55 * tileable_noise(S, 0.6) + 0.35 * tileable_noise(S, 6) + 0.10 * tileable_noise(S, 18)
fibres = np.zeros((S, S), np.float32)
for _ in range(140):
    x, y = rng.integers(0, S, 2)
    ang, ln = rng.random() * np.pi, rng.integers(6, 18)
    x2, y2 = int(x + np.cos(ang) * ln), int(y + np.sin(ang) * ln)
    for dx in (-S, 0, S):            # draw wrapped so the tile stays seamless
        for dy in (-S, 0, S):
            cv2.line(fibres, (int(x) + dx, int(y) + dy), (x2 + dx, y2 + dy), 1.0, 1, cv2.LINE_AA)
grain = np.clip(grain - fibres * 0.25, 0, 1)
g8 = (226 + grain * 29).astype(np.uint8)          # 226–255: subtle under multiply
Image.fromarray(g8, "L").convert("RGB").save(OUT / "grain.webp", "WEBP", quality=80)

# Linen: crossing horizontal and vertical threads with slub variation
L = 240
yy, xx = np.mgrid[0:L, 0:L].astype(np.float32)
warp = np.sin(xx / L * 2 * np.pi * 80) * 0.5 + 0.5
weft = np.sin(yy / L * 2 * np.pi * 80) * 0.5 + 0.5
slub_w = tileable_noise(L, 3)[:, :1].repeat(L, 1)        # thickness varies thread to thread
slub_v = tileable_noise(L, 3)[:1, :].repeat(L, 0)
lin = (warp * (0.6 + 0.4 * slub_v) + weft * (0.6 + 0.4 * slub_w)) / 2
lin = lin * 0.75 + tileable_noise(L, 1.2) * 0.25
alpha = (np.abs(lin - 0.5) * 2 * 46).astype(np.uint8)      # faint, both lighter and darker
col = np.where(lin > 0.5, 255, 0).astype(np.uint8)
rgba = np.dstack([col, col, col, alpha])
Image.fromarray(rgba, "RGBA").save(OUT / "linen.webp", "WEBP", quality=82)

# Deckle edge: opaque centre, irregular soft edge. 9-slice friendly: edge noise is
# periodic along each side so repeated middle segments join without seams.
D, band = 240, 9
mask = np.ones((D, D), np.float32)
t = np.arange(D) / D * 2 * np.pi
for side in range(4):
    # Gentle, irregular waviness (whole-number frequencies keep each side periodic for 9-slice repeats)
    depth = band * (0.55 + 0.22 * np.sin(t * 2 + side) + 0.14 * np.sin(t * 5 + side * 1.7) + 0.09 * np.sin(t * 11 + side * 0.6))
    rough = cv2.GaussianBlur(rng.random((1, D)).astype(np.float32), (1, 7), 2.0)[0]
    depth += (rough - rough.mean()) * 6
    depth = np.clip(depth, 2, band)
    for i in range(D):
        d = int(depth[i])
        if side == 0: mask[:d, i] = 0
        if side == 1: mask[D - d:, i] = 0
        if side == 2: mask[i, :d] = 0
        if side == 3: mask[i, D - d:] = 0
mask = cv2.GaussianBlur(mask, (5, 5), 1.1)
m8 = (mask * 255).astype(np.uint8)
Image.fromarray(np.dstack([np.full_like(m8, 255)] * 3 + [m8]), "RGBA").save(OUT / "deckle.png", optimize=True)

for f in sorted(OUT.iterdir()):
    print(f.name, f.stat().st_size // 1024, "KB")
