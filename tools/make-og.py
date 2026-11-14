"""Build assets/og.jpg, the preview card WhatsApp shows for the invitation link.

    python tools/make-og.py "Ikhmal" "Tasha" "13 . 03 . 2027"

Uses the florals in assets/florals and Windows fonts (Edwardian Script, Garamond).
"""
import math
import sys
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parent.parent
W, H = 1200, 630
EMERALD_DARK, EMERALD = (11, 42, 33), (26, 90, 71)
GOLD, GOLD_LIGHT, IVORY = (201, 164, 92), (232, 211, 159), (248, 242, 228)
PAPER, GOLD_DEEP, EMERALD_INK, INK = (246, 239, 223), (160, 122, 48), (15, 59, 46), (70, 84, 77)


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

    # Linen weave over the emerald, as on the site
    linen = Image.open(ROOT / "assets" / "paper" / "linen.webp").convert("RGBA")
    for x in range(0, W, linen.width):
        for y in range(0, H, linen.height):
            img.alpha_composite(linen, (x, y))

    # Ivory cotton card (arch) with a soft shadow falling down-right, like the cover card
    aw, ax, ay, ah = 380, (W - 380) // 2, 46, 540

    def arch_path(x, y, w, h, inset):
        r = w / 2
        pts = [(x + inset, y + h - inset)]
        for i in range(181):
            a = math.pi + math.pi * i / 180
            pts.append((x + r + (r - inset) * math.cos(a), y + r + (r - inset) * math.sin(a)))
        pts.append((x + w - inset, y + h - inset))
        return pts

    shadow = Image.new("RGBA", (W, H))
    ImageDraw.Draw(shadow).polygon(arch_path(ax + 12, ay + 20, aw, ah, 0), fill=(0, 0, 0, 120))
    img.alpha_composite(shadow.filter(ImageFilter.GaussianBlur(22)))

    card = Image.new("RGBA", (W, H))
    cd = ImageDraw.Draw(card)
    cd.polygon(arch_path(ax, ay, aw, ah, 0), fill=PAPER + (255,))
    grain = Image.open(ROOT / "assets" / "paper" / "grain.webp").convert("RGB")
    tiled = Image.new("RGB", (W, H))
    for x in range(0, W, grain.width):
        for y in range(0, H, grain.height):
            tiled.paste(grain, (x, y))
    card_rgb = ImageChops.multiply(card.convert("RGB"), tiled)
    card = Image.merge("RGBA", (*card_rgb.split(), card.getchannel("A")))
    ImageDraw.Draw(card).line(arch_path(ax, ay, aw, ah, 12) + [arch_path(ax, ay, aw, ah, 12)[0]], fill=GOLD_DEEP + (200,), width=2)
    img.alpha_composite(card)

    # Florals from the matching v2 set: corner piece top-left, mirrored bottom-right, garland at the foot
    tl = floral("v2-corner-tl", 250)
    img.alpha_composite(tl, (ax - 95, ay - 28))
    br = floral("v2-corner-tl", 240).rotate(180, expand=True)
    img.alpha_composite(br, (ax + aw - 145, ay + ah - 215))
    garland = floral("v2-garland", 600)
    img.alpha_composite(garland, ((W - garland.width) // 2, ay + ah - garland.height // 2 + 6))

    # Text: printed on the ivory card
    d = ImageDraw.Draw(img)
    centered(d, "WALIMATUL URUS", 150, font("GARABD.TTF", 18), GOLD_DEEP, spacing=7)
    script = font("ITCEDSCR.TTF", 112)
    centered(d, groom, 182, script, EMERALD_INK)
    centered(d, "&", 280, font("ITCEDSCR.TTF", 70), GOLD_DEEP)
    centered(d, bride, 318, script, EMERALD_INK)
    dy = 452
    d.line((520, dy, 584, dy), fill=GOLD_DEEP, width=2)
    d.line((616, dy, 680, dy), fill=GOLD_DEEP, width=2)
    d.polygon([(600, dy - 8), (608, dy), (600, dy + 8), (592, dy)], fill=GOLD_DEEP)
    centered(d, date, 466, font("GARA.TTF", 26), INK, spacing=4)

    out = ROOT / "assets" / "og.jpg"
    img.convert("RGB").save(out, "JPEG", quality=86, optimize=True, progressive=True)
    print(f"{out} ({out.stat().st_size // 1024} KB)")


if __name__ == "__main__":
    a = sys.argv[1:]
    main(a[0] if len(a) > 0 else "Ikhmal", a[1] if len(a) > 1 else "Tasha", a[2] if len(a) > 2 else "13 . 03 . 2027")
