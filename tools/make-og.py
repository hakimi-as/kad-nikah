"""Build assets/og.jpg, the preview card WhatsApp shows for the invitation link.

    python tools/make-og.py "Ikhmal" "Tasha" "13 . 03 . 2027"

Uses the florals in assets/florals and Windows fonts (Edwardian Script, Garamond).
"""
import math
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
W, H = 1200, 630
EMERALD_DARK, EMERALD = (11, 42, 33), (26, 90, 71)
GOLD, GOLD_LIGHT, IVORY = (201, 164, 92), (232, 211, 159), (248, 242, 228)


def font(name, size):
    return ImageFont.truetype(str(Path("C:/Windows/Fonts") / name), size)


def floral(name, width, angle=0, flip=False):
    im = Image.open(ROOT / "assets" / "florals" / f"{name}.webp").convert("RGBA")
    im = im.resize((width, round(im.height * width / im.width)), Image.LANCZOS)
    if flip:
        im = im.transpose(Image.FLIP_LEFT_RIGHT)
    return im.rotate(angle, expand=True, resample=Image.BICUBIC) if angle else im


def centered(draw, text, y, fnt, fill, spacing=0):
    if spacing:
        widths = [draw.textlength(ch, font=fnt) for ch in text]
        x = (W - (sum(widths) + spacing * (len(text) - 1))) / 2
        for ch, w in zip(text, widths):
            draw.text((x, y), ch, font=fnt, fill=fill)
            x += w + spacing
    else:
        draw.text(((W - draw.textlength(text, font=fnt)) / 2, y), text, font=fnt, fill=fill)


def main(groom, bride, date):
    # Radial emerald glow
    img = Image.new("RGBA", (W, H), EMERALD_DARK + (255,))
    glow = Image.new("L", (W, H))
    gd = ImageDraw.Draw(glow)
    for r in range(700, 0, -10):
        gd.ellipse((W / 2 - r * 1.3, H * .42 - r, W / 2 + r * 1.3, H * .42 + r), fill=int(255 * (1 - r / 700) ** 1.4))
    img.paste(Image.new("RGBA", (W, H), EMERALD + (255,)), (0, 0), glow)

    # Faint diamond lattice
    lattice = Image.new("RGBA", (W, H))
    ld = ImageDraw.Draw(lattice)
    for k in range(-H, W + H, 34):
        ld.line((k, 0, k + H, H), fill=GOLD + (16,))
        ld.line((k, 0, k - H, H), fill=GOLD + (16,))
    img.alpha_composite(lattice)

    # Arch frame
    aw, ax, ay, ah = 380, (W - 380) // 2, 46, 540
    arch = Image.new("RGBA", (W, H))
    ad = ImageDraw.Draw(arch)

    def arch_path(x, y, w, h, inset):
        r = w / 2
        pts = [(x + inset, y + h - inset)]
        for i in range(181):
            a = math.pi + math.pi * i / 180
            pts.append((x + r + (r - inset) * math.cos(a), y + r + (r - inset) * math.sin(a)))
        pts.append((x + w - inset, y + h - inset))
        return pts

    ad.polygon(arch_path(ax, ay, aw, ah, 0), fill=EMERALD_DARK + (130,))
    ad.line(arch_path(ax, ay, aw, ah, 0) + [arch_path(ax, ay, aw, ah, 0)[0]], fill=GOLD + (255,), width=2)
    ad.line(arch_path(ax, ay, aw, ah, 12) + [arch_path(ax, ay, aw, ah, 12)[0]], fill=GOLD + (120,), width=1)
    img.alpha_composite(arch)

    # Florals: bouquets at the arch foot, rose spray crowning the top right, garland underneath
    garland = floral("garland", 560)
    img.alpha_composite(garland, ((W - garland.width) // 2, ay + ah - garland.height // 2 - 10))
    left = floral("bouquet", 270, angle=16)
    img.alpha_composite(left, (ax - 235, H - left.height + 85))
    right = floral("bouquet", 255, angle=-14, flip=True)
    img.alpha_composite(right, (ax + aw - 25, H - right.height + 90))
    spray = floral("spray", 230, flip=True)
    img.alpha_composite(spray, (ax + aw - 70, ay - 75))

    # Text
    d = ImageDraw.Draw(img)
    centered(d, "WALIMATUL URUS", 150, font("GARABD.TTF", 18), GOLD, spacing=7)
    script = font("ITCEDSCR.TTF", 112)
    centered(d, groom, 182, script, IVORY)
    centered(d, "&", 280, font("ITCEDSCR.TTF", 70), GOLD_LIGHT)
    centered(d, bride, 318, script, IVORY)
    dy = 452
    d.line((520, dy, 584, dy), fill=GOLD, width=2)
    d.line((616, dy, 680, dy), fill=GOLD, width=2)
    d.polygon([(600, dy - 8), (608, dy), (600, dy + 8), (592, dy)], fill=GOLD)
    centered(d, date, 466, font("GARA.TTF", 26), GOLD_LIGHT, spacing=4)

    out = ROOT / "assets" / "og.jpg"
    img.convert("RGB").save(out, "JPEG", quality=86, optimize=True, progressive=True)
    print(f"{out} ({out.stat().st_size // 1024} KB)")


if __name__ == "__main__":
    a = sys.argv[1:]
    main(a[0] if len(a) > 0 else "Ikhmal", a[1] if len(a) > 1 else "Tasha", a[2] if len(a) > 2 else "13 . 03 . 2027")
