#!/usr/bin/env python3
"""
Generates the raster brand assets from the SVG mark.

Run with:  python3 scripts/generate-assets.py

Produces, into src/app/ where Next.js picks them up by filename convention:
  apple-icon.png        180x180  (iOS home screen)
  opengraph-image.png   1200x630 (Facebook, LinkedIn, WhatsApp)
  twitter-image.png     1200x630 (X/Twitter large card)

These are committed rather than generated at request time. next/og would work,
but it adds a runtime dependency to the one thing that has to render correctly
in someone else's crawler, and a committed PNG can actually be looked at before
it ships.

Needs: pillow, and ImageMagick's `convert` for the SVG rasterisation.
"""

import subprocess
import tempfile
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
APP = ROOT / "src" / "app"
ICON_SVG = APP / "icon.svg"

# Brand palette, matching globals.css.
GREEN_DARK = (7, 59, 40)
GREEN = (14, 122, 79)
GREEN_LIGHT = (143, 217, 182)
CREAM = (251, 249, 244)
MUTED = (159, 199, 180)
WHITE = (255, 255, 255)

FONT_DIRS = [
    "/usr/share/fonts/truetype/liberation2",
    "/usr/share/fonts/truetype/liberation",
    "/usr/share/fonts/truetype/dejavu",
]


def font(name_options, size):
    """Finds the first available font file from a list of candidate names."""
    for directory in FONT_DIRS:
        for name in name_options:
            path = Path(directory) / name
            if path.exists():
                return ImageFont.truetype(str(path), size)
    return ImageFont.load_default()


def bold(size):
    return font(["LiberationSans-Bold.ttf", "DejaVuSans-Bold.ttf"], size)


def regular(size):
    return font(["LiberationSans-Regular.ttf", "DejaVuSans.ttf"], size)


def rasterise_mark(px):
    """Renders icon.svg to a transparent PNG of the given size."""
    with tempfile.TemporaryDirectory() as tmp:
        out = Path(tmp) / f"mark-{px}.png"
        subprocess.run(
            ["convert", "-background", "none", str(ICON_SVG),
             "-resize", f"{px}x{px}", str(out)],
            check=True, capture_output=True,
        )
        return Image.open(out).convert("RGBA").copy()


def vertical_wash(size, top, bottom):
    """A soft top-to-bottom gradient — flat colour reads as unfinished at this size."""
    w, h = size
    base = Image.new("RGB", (1, h))
    for y in range(h):
        t = y / max(1, h - 1)
        base.putpixel((0, y), tuple(round(top[i] + (bottom[i] - top[i]) * t) for i in range(3)))
    return base.resize((w, h))


def radial_glow(size, centre, radius, colour, strength):
    """Adds a soft radial highlight, mirroring the .bg-grain treatment on the site."""
    w, h = size
    layer = Image.new("L", (w, h), 0)
    draw = ImageDraw.Draw(layer)
    steps = 48
    for i in range(steps, 0, -1):
        r = radius * i / steps
        alpha = int(strength * (1 - i / steps) ** 1.6)
        draw.ellipse(
            [centre[0] - r, centre[1] - r * 0.7, centre[0] + r, centre[1] + r * 0.7],
            fill=alpha,
        )
    tint = Image.new("RGB", (w, h), colour)
    return layer, tint


def wrap(draw, text, fnt, max_width):
    """Greedy word wrap against measured pixel width."""
    words, lines, line = text.split(), [], ""
    for word in words:
        trial = f"{line} {word}".strip()
        if draw.textlength(trial, font=fnt) <= max_width or not line:
            line = trial
        else:
            lines.append(line)
            line = word
    if line:
        lines.append(line)
    return lines


def build_og():
    W, H = 1200, 630
    img = vertical_wash((W, H), GREEN_DARK, (5, 44, 30)).convert("RGB")

    for centre, radius, colour, strength in [
        ((170, -40), 620, GREEN_LIGHT, 46),
        ((1120, 90), 460, (192, 119, 8), 34),
    ]:
        mask, tint = radial_glow((W, H), centre, radius, colour, strength)
        img = Image.composite(tint, img, mask.point(lambda v: min(v, 255)))
        img = Image.blend(img, img, 0)  # keep mode stable

    draw = ImageDraw.Draw(img)
    PAD = 72

    # Brand row
    mark = rasterise_mark(52)
    img.paste(mark, (PAD, 56), mark)
    draw.text((PAD + 68, 71), "HEALTH CLUB", font=bold(21), fill=GREEN_LIGHT)

    # Headline
    y = 168
    h_font = bold(72)
    draw.text((PAD, y), "A plan that knows", font=h_font, fill=WHITE)
    y += 84
    draw.text((PAD, y), "what ", font=h_font, fill=WHITE)
    eba_x = PAD + draw.textlength("what ", font=h_font)
    draw.text((eba_x, y), "eba", font=h_font, fill=GREEN_LIGHT)
    rest_x = eba_x + draw.textlength("eba", font=h_font)
    draw.text((rest_x, y), " costs you.", font=h_font, fill=WHITE)

    # Subline
    y += 118
    sub_font = regular(29)
    for line in wrap(
        draw,
        "Personalised meal, training and fasting plans built from food you can "
        "buy at any Nigerian market.",
        sub_font,
        W - PAD * 2 - 40,
    ):
        draw.text((PAD, y), line, font=sub_font, fill=MUTED)
        y += 42

    # Price chip
    chip_font = bold(25)
    label = "₦1,500 one-time  ·  no subscription"
    tw = draw.textlength(label, font=chip_font)
    cx, cy, cw, ch = PAD, H - 118, tw + 52, 60
    draw.rounded_rectangle([cx, cy, cx + cw, cy + ch], radius=30, fill=CREAM)
    draw.text((cx + 26, cy + 16), label, font=chip_font, fill=GREEN_DARK)

    dest = APP / "opengraph-image.png"
    img.save(dest, "PNG", optimize=True)
    # X/Twitter reads the same 1200x630 frame for a large summary card.
    img.save(APP / "twitter-image.png", "PNG", optimize=True)
    print(f"opengraph-image.png + twitter-image.png  {dest.stat().st_size // 1024} KB")


def build_apple_icon():
    """iOS renders this on the home screen and does not round transparent edges."""
    px = 180
    img = Image.new("RGB", (px, px), GREEN)
    mark = rasterise_mark(px)
    img.paste(mark, (0, 0), mark)
    dest = APP / "apple-icon.png"
    img.save(dest, "PNG", optimize=True)
    print(f"apple-icon.png  {dest.stat().st_size // 1024} KB")


if __name__ == "__main__":
    if not ICON_SVG.exists():
        sys.exit(f"missing {ICON_SVG}")
    build_apple_icon()
    build_og()
    print("done")
