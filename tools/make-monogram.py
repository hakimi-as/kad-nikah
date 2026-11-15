"""Render the couple's monogram as a finished image: embossed silver initials
inside the silver wreath (assets/v3/wreath.webp). Baked into a picture so it
looks the same on every phone (no web-font or SVG-filter differences).

    python tools/make-monogram.py I N [font.ttf] [out.webp]
    python tools/make-monogram.py --sheet          # compare candidate fonts
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parent.parent
WREATH = ROOT / "assets" / "v3" / "wreath.webp"
WIN = Path("C:/Windows/Fonts")
SIZE = 900  # output square


def text_mask(a, b, font_path, scale=1.0, overlap=0.18, drop=0.12):
    """Two initials, the second set slightly lower and tucked under the first's swash."""
    fs = int(SIZE * 0.42 * scale)
    font = ImageFont.truetype(str(font_path), fs)
    big = Image.new("L", (SIZE * 2, SIZE * 2), 0)
    d = ImageDraw.Draw(big)
    ba = d.textbbox((0, 0), a, font=font)
    bb = d.textbbox((0, 0), b, font=font)
    wa, wb = ba[2] - ba[0], bb[2] - bb[0]
    gap = -overlap * fs
    total = wa + wb + gap
    x0 = SIZE - total / 2
    y0 = SIZE - (ba[3] - ba[1]) / 2 - drop * fs / 2
    d.text((x0 - ba[0], y0 - ba[1]), a, font=font, fill=255)
    d.text((x0 + wa + gap - bb[0], y0 - bb[1] + drop * fs), b, font=font, fill=255)
    m = big.crop(big.getbbox())
    return m


def metal(mask, tone="silver"):
    """Bevel + light the mask like polished metal."""
    m = np.asarray(mask, np.float32) / 255
    h = np.asarray(mask.filter(ImageFilter.GaussianBlur(max(2, mask.width // 160))), np.float32) / 255
    gy, gx = np.gradient(h)
    n = np.dstack([-gx * 6, -gy * 6, np.ones_like(h)])
    n /= np.linalg.norm(n, axis=2, keepdims=True)
    light = np.array([-0.55, -0.6, 0.58])
    light /= np.linalg.norm(light)
    diff = np.clip((n * light).sum(2), 0, 1)
    spec = diff ** 24
    yy, xx = np.mgrid[0:m.shape[0], 0:m.shape[1]].astype(np.float32)
    bands = 0.5 + 0.5 * np.sin((yy * 0.9 + xx * 0.35) / m.shape[0] * 7.0)
    if tone == "gold":
        lo, hi = np.array([120, 88, 38]), np.array([250, 226, 160])
    else:
        lo, hi = np.array([118, 124, 132]), np.array([246, 247, 249])
    base = lo + (hi - lo) * (0.35 + 0.65 * bands[..., None])
    col = base * (0.45 + 0.75 * diff[..., None]) + 255 * spec[..., None] * 0.9
    col = np.clip(col, 0, 255)
    out = np.dstack([col, m * 255]).astype(np.uint8)
    return Image.fromarray(out, "RGBA")


def compose(a, b, font_path, scale=1.0, **kw):
    canvas = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    wreath = Image.open(WREATH).convert("RGBA").resize((SIZE, SIZE), Image.LANCZOS)
    canvas.alpha_composite(wreath)
    mask = text_mask(a, b, font_path, scale, **kw)
    # keep the letters inside the ring (inner diameter ≈ 70% of the wreath)
    inner = SIZE * 0.6
    k = min(1, inner / mask.width, inner * 0.92 / mask.height)
    if k < 1:
        mask = mask.resize((int(mask.width * k), int(mask.height * k)), Image.LANCZOS)
    letters = metal(mask)
    # a thin dark edge and a soft shadow so the letters read on carved wood or bright sky
    edge = mask.filter(ImageFilter.MaxFilter(5))
    shadow = Image.new("RGBA", mask.size, (25, 15, 6, 0))
    shadow.putalpha(edge.point(lambda v: int(v * 0.75)))
    soft = Image.new("RGBA", mask.size, (0, 0, 0, 0))
    soft.putalpha(edge.filter(ImageFilter.GaussianBlur(10)).point(lambda v: int(v * 0.55)))
    x = (SIZE - mask.width) // 2
    y = (SIZE - mask.height) // 2
    canvas.alpha_composite(soft, (x + 4, y + 10))
    canvas.alpha_composite(shadow, (x, y + 2))
    canvas.alpha_composite(letters, (x, y))
    return canvas


def disc_mask(d):
    m = Image.new("L", (d, d), 0)
    ImageDraw.Draw(m).ellipse((0, 0, d - 1, d - 1), fill=255)
    return m


def enamel(d, rgb=(92, 18, 36)):
    """A domed enamel disc with a thin bevelled silver rim."""
    yy, xx = np.mgrid[0:d, 0:d].astype(np.float32)
    r = np.hypot(xx - d / 2, yy - d / 2) / (d / 2)
    base = np.array(rgb, np.float32)
    # dome: lighter towards the upper left, darker at the rim
    shade = 1.15 - 0.45 * r ** 2 + 0.25 * np.clip(1 - np.hypot(xx - d * .36, yy - d * .3) / (d * .45), 0, 1)
    col = np.clip(base * shade[..., None], 0, 255)
    disc = Image.fromarray(np.dstack([col, np.full((d, d), 255, np.float32)]).astype(np.uint8), "RGBA")
    disc.putalpha(disc_mask(d))
    rim_w = max(6, d // 40)
    ring = disc_mask(d)
    ImageDraw.Draw(ring).ellipse((rim_w, rim_w, d - 1 - rim_w, d - 1 - rim_w), fill=0)
    rim = metal(ring)
    disc.alpha_composite(rim)
    return disc


def letters_mask(a, b, letter_font, amp_font=None, thicken=0):
    """'A & B' on one line (or 'AB' when amp_font is None), rendered large then thickened."""
    fs = 520
    fl = ImageFont.truetype(str(letter_font), fs)
    big = Image.new("L", (fs * 4, fs * 2), 0)
    d = ImageDraw.Draw(big)
    x, base_y = fs // 3, fs
    parts = [(a, fl, 1.0)]
    if amp_font:
        parts.append(("&", ImageFont.truetype(str(amp_font), int(fs * .55)), .55))
    parts.append((b, fl, 1.0))
    for ch, f, k in parts:
        bb = d.textbbox((0, 0), ch, font=f, anchor="ls")
        d.text((x - bb[0], base_y - (0 if k == 1 else fs * .08)), ch, font=f, fill=255, anchor="ls")
        x += (bb[2] - bb[0]) + fs * (.04 if k == 1 else .06)
    if thicken:
        big = big.filter(ImageFilter.MaxFilter(thicken))
    return big.crop(big.getbbox())


def medallion(a, b, letter_font, amp_font=None, thicken=0, rgb=(92, 18, 36), fill=(.74, .5)):
    canvas = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    dd = int(SIZE * 0.64)
    shadow = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    sm = Image.new("L", (SIZE, SIZE), 0)
    sm.paste(disc_mask(dd), ((SIZE - dd) // 2, (SIZE - dd) // 2 + 10))
    shadow.putalpha(sm.filter(ImageFilter.GaussianBlur(14)).point(lambda v: int(v * .6)))
    canvas.alpha_composite(shadow)
    canvas.alpha_composite(enamel(dd, rgb), ((SIZE - dd) // 2, (SIZE - dd) // 2))
    wreath = Image.open(WREATH).convert("RGBA").resize((SIZE, SIZE), Image.LANCZOS)
    canvas.alpha_composite(wreath)
    mask = letters_mask(a, b, letter_font, amp_font, thicken)
    k = min(dd * fill[0] / mask.width, dd * fill[1] / mask.height)
    mask = mask.resize((int(mask.width * k), int(mask.height * k)), Image.LANCZOS)
    let = metal(mask)
    sh = Image.new("RGBA", mask.size, (0, 0, 0, 0))
    sh.putalpha(mask.filter(ImageFilter.GaussianBlur(4)).point(lambda v: int(v * .7)))
    x, y = (SIZE - mask.width) // 2, (SIZE - mask.height) // 2
    canvas.alpha_composite(sh, (x + 2, y + 6))
    canvas.alpha_composite(let, (x, y))
    return canvas


GV = ROOT / "assets" / "fonts" / "GreatVibes-Regular.ttf"
ALLURA = ROOT / "tools" / "fonts" / "Allura-Regular.ttf"  # OFL, see Allura-OFL.txt
MEDALLIONS = {
    # the one in use: flowing calligraphy that still reads clearly as "I & N"
    "allura": dict(letter_font=ALLURA, amp_font=ALLURA, thicken=9, fill=(.86, .62)),
    "bodoni": dict(letter_font=WIN / "BOD_I.TTF", amp_font=GV),
    "vibes": dict(letter_font=GV, amp_font=None, thicken=9),
    "edwardian": dict(letter_font=WIN / "ITCEDSCR.TTF", amp_font=None, thicken=11),
    "bodoni-green": dict(letter_font=WIN / "BOD_I.TTF", amp_font=GV, rgb=(14, 62, 46)),
}


def chrome(mask):
    """Chunky polished chrome, like the video's monogram: a rounded bevel, a dark rim and
    bright highlights."""
    m = np.asarray(mask, np.float32) / 255
    # distance-like dome: several blurs of the shape stacked give a rounded bevel
    h = np.zeros_like(m)
    for r in (2, 5, 10, 18):
        h += np.asarray(mask.filter(ImageFilter.GaussianBlur(r)), np.float32) / 255
    h /= 4
    gy, gx = np.gradient(h)
    n = np.dstack([-gx * 60, -gy * 60, np.ones_like(h)])
    n /= np.linalg.norm(n, axis=2, keepdims=True)
    L = np.array([-0.45, -0.7, 0.55]); L /= np.linalg.norm(L)
    diff = np.clip((n * L).sum(2), 0, 1)
    # chrome reflects its surroundings: a dark band where the surface faces the horizon,
    # bright where it faces the sky, a hard white glint where it faces the light
    face = n[..., 1] * 0.8 + n[..., 0] * 0.35
    refl = np.clip(0.55 + 0.45 * np.sin(face * 6.0 + 0.6), 0, 1)
    v = 0.38 + 0.58 * refl * (0.5 + 0.5 * diff) + 0.55 * diff ** 22
    v = np.clip(v, 0, 1)
    col = np.dstack([v * 248 + 4, v * 250 + 4, v * 255 + 2])
    out = np.dstack([np.clip(col, 0, 255), m * 255]).astype(np.uint8)
    return Image.fromarray(out, "RGBA")


def script_monogram(a, b, font, thicken=15, overlap=0.32, drop=0.2, size=1100):
    """Interlocked script initials as standalone chrome letters (no disc, no wreath)."""
    fs = 640
    f = ImageFont.truetype(str(font), fs)
    big = Image.new("L", (fs * 4, fs * 3), 0)
    d = ImageDraw.Draw(big)
    ba = d.textbbox((0, 0), a, font=f)
    x0, y0 = fs, fs
    d.text((x0, y0), a, font=f, fill=255)
    d.text((x0 + (ba[2] - ba[0]) * (1 - overlap), y0 + fs * drop), b, font=f, fill=255)
    if thicken:
        big = big.filter(ImageFilter.MaxFilter(thicken))
    mask = big.crop(big.getbbox())
    k = size * 0.86 / max(mask.size)
    mask = mask.resize((int(mask.width * k), int(mask.height * k)), Image.LANCZOS)
    pad = 60  # room for the shadow's blur, so it never ends in a hard edge
    padded = Image.new("L", (mask.width + pad * 2, mask.height + pad * 2), 0)
    padded.paste(mask, (pad, pad))
    mask = padded
    canvas = Image.new("RGBA", (mask.width + 40, mask.height + 60), (0, 0, 0, 0))
    x, y = 20, 20
    edge = mask.filter(ImageFilter.MaxFilter(5))
    shadow = Image.new("RGBA", mask.size, (0, 0, 0, 0))
    shadow.putalpha(edge.filter(ImageFilter.GaussianBlur(14)).point(lambda v: int(v * .7)))
    canvas.alpha_composite(shadow, (x + 6, y + 16))
    outline = Image.new("RGBA", mask.size, (30, 30, 34, 0))
    outline.putalpha(edge)
    canvas.alpha_composite(outline, (x, y))
    canvas.alpha_composite(chrome(mask), (x, y))
    return canvas


def font_sheet(a, b, font_dir, out, thicken=7):
    """Every .ttf in font_dir as a medallion, to pick the calligraphy."""
    door = Image.open(ROOT / "assets" / "v3" / "raw" / "gate.jpg").convert("RGBA")
    door = door.crop((300, 700, 1236, 1636)).resize((360, 360))
    fonts = sorted(Path(font_dir).glob("*.ttf"))
    cols = 4
    s = Image.new("RGB", (360 * cols, 360 * ((len(fonts) + cols - 1) // cols)))
    for i, f in enumerate(fonts):
        t = door.copy()
        t.alpha_composite(medallion(a, b, f, f, thicken).resize((340, 340), Image.LANCZOS), (10, 6))
        ImageDraw.Draw(t).text((8, 344), f.stem, fill=(255, 255, 255, 255))
        s.paste(t.convert("RGB"), ((i % cols) * 360, (i // cols) * 360))
    s.save(out)
    print(out)


def medal_sheet(a, b, out):
    door = Image.open(ROOT / "assets" / "v3" / "raw" / "gate.jpg").convert("RGBA")
    door = door.crop((300, 700, 1236, 1636)).resize((420, 420))
    sky = Image.open(ROOT / "assets" / "v3" / "raw" / "house.jpg").convert("RGBA").crop((300, 0, 1236, 936)).resize((420, 420))
    s = Image.new("RGB", (420 * len(MEDALLIONS), 840))
    for i, (name, kw) in enumerate(MEDALLIONS.items()):
        m = medallion(a, b, **kw).resize((380, 380), Image.LANCZOS)
        for j, bg in enumerate((door, sky)):
            t = bg.copy()
            t.alpha_composite(m, (20, 20))
            ImageDraw.Draw(t).text((10, 400), name, fill=(255, 255, 255, 255))
            s.paste(t.convert("RGB"), (i * 420, j * 420))
    s.save(out)
    print(out)


CANDIDATES = [
    ("Great Vibes", ROOT / "assets" / "fonts" / "GreatVibes-Regular.ttf", {}),
    ("Edwardian Script", WIN / "ITCEDSCR.TTF", {"scale": 1.25}),
    ("Kunstler Script", WIN / "KUNSTLER.TTF", {"scale": 1.2}),
    ("Palace Script", WIN / "PALSCRI.TTF", {"scale": 1.3}),
    ("Bodoni Italic", WIN / "BOD_I.TTF", {"overlap": 0.05, "drop": 0.0}),
    ("Monotype Corsiva", WIN / "MTCORSVA.TTF", {"overlap": 0.06}),
]


def sheet(a, b, out):
    door = Image.open(ROOT / "assets" / "v3" / "raw" / "gate.jpg").convert("RGBA")
    door = door.crop((300, 700, 1236, 1636)).resize((420, 420))
    tiles = []
    for name, path, kw in CANDIDATES:
        tile = door.copy()
        tile.alpha_composite(compose(a, b, path, **kw).resize((380, 380), Image.LANCZOS), (20, 20))
        ImageDraw.Draw(tile).text((10, 400), name, fill=(255, 255, 255, 255))
        tiles.append(tile)
    s = Image.new("RGB", (420 * 3, 420 * 2))
    for i, t in enumerate(tiles):
        s.paste(t.convert("RGB"), ((i % 3) * 420, (i // 3) * 420))
    s.save(out)
    print(out)


if __name__ == "__main__":
    if sys.argv[1] == "--sheet":
        sheet("I", "N", sys.argv[2])
    elif sys.argv[1] == "--fonts":   # --fonts <dir with .ttf> out.png
        font_sheet("I", "N", sys.argv[2], sys.argv[3])
    elif sys.argv[1] == "--medals":
        medal_sheet("I", "N", sys.argv[2])
    elif sys.argv[1] == "--script":  # --script A B out.webp  (the chrome calligraphy in use)
        im = script_monogram(sys.argv[2], sys.argv[3], ROOT / "tools" / "fonts" / "PinyonScript-Regular.ttf",
                             thicken=19, overlap=.3, drop=.18)
        im = im.crop(im.getbbox())
        im.resize((760, round(im.height * 760 / im.width)), Image.LANCZOS).save(sys.argv[4], "WEBP", quality=88, method=6)
        print(sys.argv[4])
    elif sys.argv[1] == "--medal":   # --medal A B style out.webp
        medallion(sys.argv[2], sys.argv[3], **MEDALLIONS[sys.argv[4]]).save(sys.argv[5], "WEBP", quality=90, method=6)
        print(sys.argv[5])
    else:
        a, b = sys.argv[1], sys.argv[2]
        font = Path(sys.argv[3]) if len(sys.argv) > 3 else CANDIDATES[0][1]
        out = Path(sys.argv[4]) if len(sys.argv) > 4 else ROOT / "assets" / "v3" / "medal.webp"
        kw = next((k for _, p, k in CANDIDATES if p == font), {})
        compose(a, b, font, **kw).save(out, "WEBP", quality=90, method=6)
        print(out)
