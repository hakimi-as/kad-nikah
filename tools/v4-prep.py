"""Web assets for design v4, the hand-drawn garden (assets/v4).

    python tools/v4-prep.py [world|gate|couple|icons|mono|all]

Inputs in assets/v4/raw (Gemini originals, kept out of git):
  world-sketch-4x.png   the ink garden (world-sketch-1.jpg upscaled 4x with
                        realesrgan-x4plus-anime, which keeps pen lines crisp)
  world-wash-1.jpg      the same garden with watercolour (only its colour is used)
  gate-sketch-1.jpg     the gate in ink;  gate-wash-1.jpg  with watercolour
  couple-sketch-1.jpg   the couple in ink;  couple-wash-1.jpg  with watercolour
  icons-blue.jpg        12 small ink-and-watercolour vignettes, 4 per row, on flat blue
  couple-blue.jpg       the couple on flat blue (cut out by colour key: clean edges)
  tape-blue.jpg         6 strips of washi tape on flat blue (the photo album)

Every drawing is finished the same way: cream paper x watercolour tint x sepia ink, so the
page can draw it in live (WebGL, js/v4.js) and land exactly on the finished picture.
For the drawing-in each picture also gets:
  <name>-ink.webp    the ink alone (white paper, dark lines)
  <name>-tint.webp   the watercolour alone (white = bare paper)
  <name>-time.png    when the pen reaches each line (0..255, greyscale)
"""
import sys
from pathlib import Path

import cv2
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "assets" / "v4" / "raw"
OUT = ROOT / "assets" / "v4"
(OUT / "world").mkdir(parents=True, exist_ok=True)

PAPER = np.array([223, 238, 246], np.float32) / 255  # BGR of #f6eedf
SEPIA = np.array([26, 41, 59], np.float32) / 255     # BGR of #3b291a
MIDNIGHT = np.array([58, 30, 20], np.float32) / 255  # BGR of #141e3a
GOLD = np.array([120, 196, 236], np.float32) / 255   # BGR of #ecc478


def webp(path, img, q=84):
    cv2.imwrite(str(path), img, [cv2.IMWRITE_WEBP_QUALITY, q])


def ink_of(gray):
    """Ink darkness from a drawing: 1 = paper, 0 = solid ink."""
    paper = np.percentile(gray, 92)
    v = np.clip((gray.astype(np.float32) - 40) / (paper - 40), 0, 1)
    return v ** 1.15


def tint_of(wash, size):
    """The watercolour's colour on its own, aligned to the ink drawing (white = paper)."""
    f = cv2.resize(wash, size, interpolation=cv2.INTER_AREA).astype(np.float32) / 255
    closed = cv2.morphologyEx(f, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))  # fill its own thin lines
    soft = cv2.GaussianBlur(closed, (0, 0), 2.2)
    paper = np.percentile(soft.reshape(-1, 3), 97, axis=0)
    tint = np.clip(soft / paper, 0, 1)
    return np.clip(1 - (1 - tint) * 1.15, 0, 1)  # a touch richer, like pigment drying darker


def align(ink_gray, wash):
    """Small shift/scale between Gemini's two versions of the same picture."""
    sw, sh = 1024, round(1024 * ink_gray.shape[0] / ink_gray.shape[1])
    a = cv2.GaussianBlur(cv2.resize(ink_gray, (sw, sh), interpolation=cv2.INTER_AREA), (0, 0), 3).astype(np.float32) / 255
    b = cv2.GaussianBlur(cv2.cvtColor(cv2.resize(wash, (sw, sh)), cv2.COLOR_BGR2GRAY), (0, 0), 3).astype(np.float32) / 255
    warp = np.eye(2, 3, dtype=np.float32)
    try:
        _, warp = cv2.findTransformECC(a, b, warp, cv2.MOTION_AFFINE,
                                       (cv2.TERM_CRITERIA_EPS | cv2.TERM_CRITERIA_COUNT, 300, 1e-6), None, 5)
    except cv2.error:
        pass
    sx, sy = wash.shape[1] / sw, wash.shape[0] / sh
    full = warp.copy()
    full[0, 2] *= sx
    full[1, 2] *= sy
    return cv2.warpAffine(wash, full, (wash.shape[1], wash.shape[0]), flags=cv2.INTER_LINEAR + cv2.WARP_INVERSE_MAP,
                          borderMode=cv2.BORDER_REFLECT)


def grain(h, w, seed=3):
    rng = np.random.default_rng(seed)
    g = cv2.GaussianBlur(rng.normal(0, 1, (h // 2 + 1, w // 2 + 1)).astype(np.float32), (0, 0), 1.2)
    return cv2.resize(g, (w, h))[..., None] * .018  # cold-pressed paper tooth


def finish(inkv, tint, with_grain=True):
    """The finished day picture (the shader in js/v4.js does the same sums)."""
    i = inkv[..., None]
    paper = PAPER + (grain(*inkv.shape) if with_grain else 0)
    day = paper * tint
    day = day * i + SEPIA * (1 - i) * (0.55 + 0.45 * tint)
    return np.clip(day * 255, 0, 255).astype(np.uint8)


def finish_night(inkv, tint):
    i = inkv[..., None]
    amount = (1 - tint).mean(axis=2, keepdims=True)
    night = MIDNIGHT + grain(*inkv.shape) * .6 + amount * .5 * (GOLD * .55 + MIDNIGHT * .2)
    night = night * i + GOLD * (1 - i)
    return np.clip(night * 255, 0, 255).astype(np.uint8)


def even(t, where):
    """0..1 by rank among where: the same amount of ink appears every moment."""
    levels = np.sort(t[where])
    return np.searchsorted(levels, np.where(np.isfinite(t), t, levels[-1]), side="right") / len(levels)


def time_map(inkv, origin, spread=.8, focus=None):
    """When the pen reaches each pixel (0..1). Every separate stroke is drawn along its
    length from its end nearest `origin`; strokes further away start later; the pace is
    even (the same amount of ink appears every moment)."""
    th, tw = inkv.shape
    mask = (inkv < .78).astype(np.uint8)
    n, labels = cv2.connectedComponents(mask, connectivity=8)
    yy, xx = np.mgrid[0:th, 0:tw]
    dist = np.hypot(xx - origin[0] * tw, (yy - origin[1] * th) * 1.25)
    flat_l, flat_d = labels.ravel(), dist.ravel()
    order = np.lexsort((flat_d, flat_l))
    first = order[np.r_[True, flat_l[order][1:] != flat_l[order][:-1]]]
    geo = np.full(tw * th, -1, np.float32)
    front = np.zeros((th, tw), np.uint8)
    front.flat[first[flat_l[first] > 0]] = 1
    geo[front.ravel() > 0] = 0
    kernel = np.ones((3, 3), np.uint8)  # the same 8-way connection as the strokes
    step = 0
    while True:
        step += 1
        grown = cv2.dilate(front, kernel) & mask
        new = (grown > 0).ravel() & (geo < 0)
        if not new.any():
            break
        geo[new] = step
        front = grown
    geo[geo < 0] = 0
    maxd = np.zeros(n, np.float32)
    np.maximum.at(maxd, flat_l, geo)
    size = np.bincount(flat_l, minlength=n).astype(np.float32)
    rng = np.random.default_rng(7)
    start = np.zeros(n, np.float32)
    start[flat_l[first]] = flat_d[first] / dist.max() * spread + rng.random(len(first)) * .04
    dur = .015 + .25 * np.sqrt(size / max(size[1:].max(), 1))  # big strokes take longer
    t = start[flat_l] + geo / np.maximum(maxd[flat_l], 1) * dur[flat_l]
    t[flat_l == 0] = np.inf
    t = t.reshape(th, tw)
    for _ in range(2):  # cover the anti-aliased edges of the lines too
        near = cv2.erode(np.where(np.isfinite(t), t, 9).astype(np.float32), kernel)
        t = np.where(np.isfinite(t), t, near)
    t[t >= 9] = np.inf
    tn = even(t, mask > 0)
    if focus:
        inside = np.zeros_like(mask, bool)
        inside[:, round(focus[0] * tw):round(focus[1] * tw)] = True
        tn = np.where(inside, even(t, (mask > 0) & inside) * .9, .9 + even(t, (mask > 0) & ~inside) * .1)
    return (np.clip(tn * .985, 0, 1) * 255).astype(np.uint8)  # 256 steps: ~20 ms apart over a 5 s drawing


def drawable(name, ink_src, wash_src, H, origin, draw_w, out_dir, tiles=1, night=False, focus=None, crop=None):
    src = cv2.imread(str(RAW / ink_src), cv2.IMREAD_GRAYSCALE)
    W = round(src.shape[1] * H / src.shape[0])
    gray = cv2.resize(src, (W, H), interpolation=cv2.INTER_AREA)
    inkv = ink_of(gray)
    wash = align(gray, cv2.imread(str(RAW / wash_src)))
    tint_small = tint_of(wash, (1024, round(1024 * H / W)))
    tint = cv2.resize(tint_small, (W, H), interpolation=cv2.INTER_CUBIC)
    day = finish(inkv, tint)
    parts = [day] if tiles == 1 else [day[:, round(i * W / tiles):round((i + 1) * W / tiles)] for i in range(tiles)]
    for i, p in enumerate(parts):
        webp(out_dir / (f"w{i}.webp" if tiles > 1 else f"{name}.webp"), p)
    nt = None
    if night:
        nt = finish_night(inkv, tint)
        if tiles > 1:
            for i in range(tiles):
                webp(out_dir / f"n{i}.webp", nt[:, round(i * W / tiles):round((i + 1) * W / tiles)])
    # the drawing-in textures, smaller (they're only on screen for a few seconds); with
    # crop (x0, x1) only that slice of the picture is drawn live: the part a phone sees
    if crop:
        cx0, cx1 = round(crop[0] * W), round(crop[1] * W)
        inkv, tint_small = inkv[:, cx0:cx1], tint_of(wash[:, round(crop[0] * wash.shape[1]):round(crop[1] * wash.shape[1])], (1024, round(1024 * H / (cx1 - cx0))))
        W = cx1 - cx0
    dh = round(draw_w * H / W)
    small = cv2.resize(inkv, (draw_w, dh), interpolation=cv2.INTER_AREA)
    small = np.where(small > .86, 1, small)  # bare paper as pure white: the paper's own grain is baked into the finished picture, not needed here (and it doubles the file)
    webp(out_dir / f"{name}-ink.webp", (small * 255).astype(np.uint8), 72)
    webp(out_dir / f"{name}-tint.webp", (tint_small * 255).astype(np.uint8), 90)
    tm_w = draw_w // 2
    cv2.imwrite(str(out_dir / f"{name}-time.png"),
                time_map(cv2.resize(inkv, (tm_w, round(tm_w * H / W)), interpolation=cv2.INTER_AREA), origin, focus=focus))
    print(name, W, "x", H)
    return day, nt


def world():
    _ = drawable("world", "world-sketch-4x.png", "world-wash-1.jpg", 3072, (.5, 1.05), 1792, OUT / "world", tiles=4, night=True,
                 crop=(.3, .7))  # only what a phone sees as the doors open is drawn live


def gate():
    # The gate: drawn from its seam outwards; then cut into a fixed frame and two leaves,
    # by day and by night (gold ink on midnight paper, like the night garden)
    day, night = drawable("gate", "gate-sketch-1.jpg", "gate-wash-1.jpg", 2752, (.5, .55), 1536, OUT / "world", night=True)
    H, W = day.shape[:2]
    X0, X1, SPRING, TOP, BOT, SEAM = .055, .945, .45, .25, .985, .5
    mask = np.zeros((H, W), np.uint8)
    cv2.rectangle(mask, (round(X0 * W), round(SPRING * H)), (round(X1 * W), round(BOT * H)), 255, -1)
    cv2.ellipse(mask, (round(W / 2), round(SPRING * H)), (round((X1 - X0) / 2 * W), round((SPRING - TOP) * H)), 0, 180, 360, 255, -1)
    mask = cv2.GaussianBlur(mask, (0, 0), 1.2)
    for img, suffix in ((day, ""), (night, "-night")):
        bgra = cv2.cvtColor(img, cv2.COLOR_BGR2BGRA)
        frame = bgra.copy()
        frame[..., 3] = 255 - mask
        webp(OUT / "world" / f"gate-frame{suffix}.webp", frame, 84)
        for name, a, b in (("leaf-l", X0, SEAM), ("leaf-r", SEAM, X1)):
            box = (round(a * W), round(TOP * H), round(b * W), round(BOT * H))
            leaf = bgra[box[1]:box[3], box[0]:box[2]].copy()
            leaf[..., 3] = mask[box[1]:box[3], box[0]:box[2]]
            webp(OUT / "world" / f"{name}{suffix}.webp", leaf, 86)
    (OUT / "world" / "gate.webp").unlink()  # only its pieces are used

def cut_paper(img, lo=10, hi=42):
    """Alpha from how far each pixel is from the cream paper."""
    f = img.astype(np.float32)
    paper = np.median(np.concatenate([f[:20].reshape(-1, 3), f[-20:].reshape(-1, 3), f[:, :20].reshape(-1, 3), f[:, -20:].reshape(-1, 3)]), axis=0)
    d = np.linalg.norm(f - paper, axis=2)
    a = np.clip((d - lo) / (hi - lo), 0, 1)
    return a


def key_blue(img):
    """Cut a drawing off a flat pure-blue background (Gemini, #0000FF): alpha from how much
    blue each pixel has beyond its red and green, then the blue taken back out of the
    soft edges (pixel = colour * a + blue * (1 - a)), so no blue fringe is left."""
    f = img.astype(np.float32)
    b, g, r = f[..., 0], f[..., 1], f[..., 2]
    bg = np.median(np.concatenate([f[:12].reshape(-1, 3), f[-12:].reshape(-1, 3), f[:, :12].reshape(-1, 3), f[:, -12:].reshape(-1, 3)]), axis=0)
    k_bg = bg[0] - max(bg[1], bg[2])
    k = b - np.maximum(g, r)
    a = 1 - np.clip((k - 18) / (k_bg - 40), 0, 1)
    a = cv2.GaussianBlur(a, (0, 0), .5)
    # specks of background left inside: none; a lone noisy blue pixel inside a figure stays opaque
    solid = cv2.morphologyEx((a > .5).astype(np.uint8), cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
    n, lab, stats, _ = cv2.connectedComponentsWithStats(solid)
    keep = np.zeros(n, bool)
    keep[1:] = stats[1:, cv2.CC_STAT_AREA] > 300  # crumbs of noise in the blue go
    a = a * keep[lab].astype(np.float32) + a * (cv2.dilate(keep[lab].astype(np.uint8), np.ones((9, 9), np.uint8)) * (1 - keep[lab]))
    ac = np.clip(a, 1e-3, 1)[..., None]
    col = np.clip((f - (1 - ac) * bg) / ac, 0, 255)
    col[..., 0] = np.minimum(col[..., 0], np.maximum(col[..., 1], col[..., 2]) + 12)  # no blue tinge on edges
    out = np.dstack([col, a * 255]).astype(np.uint8)
    return out


def paper_of(img):
    """The paper's colour at every pixel: the sheet is shaded unevenly, so it's estimated
    from the clearly-bare paper around the drawing and smoothly filled in under it."""
    f = img.astype(np.float32)
    h, w = f.shape[:2]
    s = 8
    small = cv2.resize(f, (w // s, h // s), interpolation=cv2.INTER_AREA)
    bare = cut_paper(small.astype(np.uint8), 6, 20) < .02
    bare = cv2.erode(bare.astype(np.uint8), np.ones((5, 5), np.uint8)) > 0
    holes = (~bare).astype(np.uint8) * 255
    est = cv2.inpaint(np.clip(small, 0, 255).astype(np.uint8), holes, 12, cv2.INPAINT_TELEA).astype(np.float32)
    est = cv2.GaussianBlur(est, (0, 0), 6)
    return cv2.resize(est, (w, h), interpolation=cv2.INTER_CUBIC)


def unmix(img, alpha, solid):
    """Clean edges: take the paper colour back out of every see-through pixel
    (pixel = colour * a + paper * (1 - a)), so no cream fringe shows on the night garden.
    Inside the solid silhouette the drawing is kept exactly as it is."""
    f = img.astype(np.float32)
    paper = paper_of(img)
    a = np.clip(alpha, 1e-3, 1)[..., None]
    col = np.clip(paper + (f - paper) / a, 0, 255)
    keep = (solid > .98)[..., None]
    out = np.where(keep, f, col)
    # ink lines darken the paper: their own alpha comes from how much darker they are,
    # so thin pen strokes at the edge stay crisp instead of turning into a pale halo
    return out.astype(np.uint8)


def matte(img, solid_close=7):
    """Alpha for a drawing on cream paper: soft where it fades into the paper (washes,
    pen strokes), solid inside the figure (cream cloth that happens to match the paper)."""
    f = img.astype(np.float32)
    paper = paper_of(img)
    # how much each pixel departs from the paper, per channel, as a fraction of what it could
    darker = np.max(np.clip((paper - f) / np.maximum(paper, 1), 0, 1), axis=2)
    lighter = np.max(np.clip((f - paper) / 60, 0, 1), axis=2)  # (not / (255 - paper): near-white paper would blow up its grain)
    dev = np.maximum(darker, lighter * .5)
    soft = np.clip((dev - .045) / .16, 0, 1)   # the paper's own grain stays clear
    soft = cv2.GaussianBlur(soft, (0, 0), .6)
    solid = fill_holes((soft > .5).astype(np.float32), solid_close)
    solid = cv2.erode(solid, np.ones((3, 3), np.uint8))  # the solid part stays inside the outline
    return np.maximum(soft, solid), solid, soft


def fill_holes(alpha, close=25):
    """Inside a figure the cream fabric matches the paper: make the silhouette solid."""
    m = (alpha > .5).astype(np.uint8) * 255
    m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((close, close), np.uint8))
    h, w = m.shape
    flood = m.copy()
    cv2.floodFill(flood, np.zeros((h + 2, w + 2), np.uint8), (0, 0), 255)
    solid = m | cv2.bitwise_not(flood)
    solid = cv2.erode(solid, np.ones((3, 3), np.uint8))
    return np.maximum(alpha, cv2.GaussianBlur(solid.astype(np.float32) / 255, (0, 0), 1.5))


def couple():
    out = key_blue(cv2.imread(str(RAW / "couple-blue.jpg")))
    ys, xs = np.where(out[..., 3] > 10)
    out = out[max(ys.min() - 6, 0):ys.max() + 6, max(xs.min() - 6, 0):xs.max() + 6]
    webp(OUT / "world" / "couple.webp", out, 92)
    print("couple", out.shape[1], "x", out.shape[0], "(ratio", round(out.shape[1] / out.shape[0], 4), ")")

ICONS = ["ring", "calendar", "watch", "phone", "pin", "camera", "envelope", "quill", "book", "lantern", "moon", "rings"]


def pieces(sheet, rows, cols, names, size, prefix, keep_rows=None):
    """Cut a sheet of drawings on blue into separate pictures, one per grid cell."""
    img = cv2.imread(str(RAW / sheet))
    if keep_rows:
        img = img[:round(img.shape[0] * keep_rows)]
    cut = key_blue(img)
    a = cut[..., 3]
    H, W = a.shape
    n, lab, stats, cent = cv2.connectedComponentsWithStats(cv2.dilate((a > 20).astype(np.uint8), np.ones((15, 15), np.uint8)))
    cell = {}
    for k in range(1, n):
        if stats[k, cv2.CC_STAT_AREA] < 600:
            continue
        key = (min(int(cent[k][1] / (H / rows)), rows - 1), min(int(cent[k][0] / (W / cols)), cols - 1))
        cell.setdefault(key, []).append(k)
    for idx, name in enumerate(names):
        m = np.isin(lab, cell.get(divmod(idx, cols), []))
        ys, xs = np.where(m & (a > 10))
        x0, x1, y0, y1 = max(xs.min() - 4, 0), min(xs.max() + 5, W), max(ys.min() - 4, 0), min(ys.max() + 5, H)
        out = cut[y0:y1, x0:x1].copy()
        out[..., 3] = (out[..., 3] * m[y0:y1, x0:x1]).astype(np.uint8)
        s = size / max(out.shape[:2])
        out = cv2.resize(out, (round(out.shape[1] * s), round(out.shape[0] * s)), interpolation=cv2.INTER_AREA)
        webp(OUT / f"{prefix}{name}.webp", out, 90)
    print(prefix, len(names))


def icons():
    pieces("icons-blue.jpg", 3, 4, ICONS, 320, "icon-", keep_rows=.74)  # (Gemini repeated a 4th row)


TAPES = ["sprig", "sage", "blush", "kraft", "stripe", "jasmine"]


def tapes():
    # (Gemini drew a few icons between the tapes: only the long strips are taken)
    cut = key_blue(cv2.imread(str(RAW / "tape-blue.jpg")))
    a = cut[..., 3]
    core = cv2.erode((a > 40).astype(np.uint8), np.ones((19, 19), np.uint8))  # unstick strips from icons touching them
    n, lab, stats, cent = cv2.connectedComponentsWithStats(core)
    lab = cv2.dilate(lab.astype(np.float32), np.ones((21, 21), np.uint8)).astype(np.int32) * (a > 0)
    for k in range(1, n):  # a strip still stuck to an icon above it: keep the strip's own band
        x, y, w, h = stats[k, :4]
        if w > 600 and h > 400:
            stats[k, 1], stats[k, 3] = y + h - 256, 256
            cent[k][1] = y + h - 135
    strips = [k for k in range(1, n) if stats[k, cv2.CC_STAT_WIDTH] > 2.4 * stats[k, cv2.CC_STAT_HEIGHT] and stats[k, cv2.CC_STAT_AREA] > 20000]
    strips.sort(key=lambda k: (round(cent[k][1] / 300), cent[k][0]))
    for name, k in zip(TAPES, strips):
        x, y, w, h = stats[k, :4]
        out = cut[y:y + h, x:x + w].copy()
        out[..., 3] = (out[..., 3] * (lab[y:y + h, x:x + w] == k)).astype(np.uint8)
        ys = np.where(out[..., 3].max(axis=1) > 40)[0]
        out = out[ys.min():ys.max() + 1]; h = out.shape[0]
        out[..., 3] = (out[..., 3] * .88).astype(np.uint8)  # tape is a little see-through
        s = 360 / w
        webp(OUT / f"tape-{name}.webp", cv2.resize(out, (360, round(h * s)), interpolation=cv2.INTER_AREA), 88)
    print("tapes", len(strips))

def mono():
    """The chosen Edwardian I&N (assets/v3/mono.webp, chrome) recoloured as gold foil."""
    m = cv2.imread(str(ROOT / "assets" / "v3" / "mono.webp"), cv2.IMREAD_UNCHANGED)
    lum = cv2.cvtColor(m[..., :3], cv2.COLOR_BGR2GRAY).astype(np.float32) / 255
    stops = np.array([0, .35, .6, .85, 1])
    cols = np.array([[22, 52, 92], [40, 105, 168], [95, 170, 222], [170, 226, 248], [215, 245, 255]], np.float32)  # BGR
    out = np.zeros_like(m)
    for ch in range(3):
        out[..., ch] = np.interp(lum, stops, cols[:, ch]).astype(np.uint8)
    out[..., 3] = m[..., 3]
    webp(OUT / "mono-gold.webp", out, 90)
    print("mono", m.shape[1], "x", m.shape[0])


if __name__ == "__main__":
    what = sys.argv[1] if len(sys.argv) > 1 else "all"
    for fn in (world, gate, couple, icons, tapes, mono):
        if what in ("all", fn.__name__):
            fn()
