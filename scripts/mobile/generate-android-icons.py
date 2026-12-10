#!/usr/bin/env python3
"""Generate white-background Hifzroom Android launcher icons from the approved logo mark."""
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / "apps/mobile/assets/brand/light/hifzroom-logo-vertical.png"
RES = ROOT / "apps/mobile/android/app/src/main/res"
DENSITIES = {
    "mipmap-mdpi": 48,
    "mipmap-hdpi": 72,
    "mipmap-xhdpi": 96,
    "mipmap-xxhdpi": 144,
    "mipmap-xxxhdpi": 192,
}


def load_mark():
    if not SOURCE.is_file():
        raise FileNotFoundError(f"Approved Hifzroom logo not found: {SOURCE}")
    image = Image.open(SOURCE).convert("RGBA")
    width, height = image.size
    if width < 500 or height < 500:
        raise ValueError(f"Unexpected Hifzroom logo dimensions: {image.size}")

    # The approved vertical lockup places the standalone brand symbol above
    # the wordmark. Crop only that upper region so launcher text is not tiny.
    symbol_region = image.crop((0, 0, width, round(height * 0.77)))
    bounds = symbol_region.getchannel("A").getbbox()
    if not bounds:
        raise ValueError("The approved logo symbol has no visible pixels.")
    mark = symbol_region.crop(bounds)
    ratio = mark.width / mark.height
    if not 0.75 <= ratio <= 1.35:
        raise ValueError(f"Unexpected logo symbol proportions: {ratio:.3f}")
    if bounds[3] >= round(height * 0.77):
        raise ValueError("Logo crop may include the wordmark; refusing to generate icons.")
    if mark.getchannel("A").getextrema() == (255, 255):
        raise ValueError("The approved logo mark has no transparent pixels; refusing to flatten it.")
    return mark


def compose_icon(mark, size, scale=0.68, background=(255, 255, 255, 255)):
    # Legacy launchers can render transparent pixels as black; their canvas
    # must be explicitly white. Adaptive foregrounds pass a transparent canvas.
    canvas = Image.new("RGBA", (size, size), background)
    safe_size = round(size * scale)
    fitted = mark.copy()
    fitted.thumbnail((safe_size, safe_size), Image.Resampling.LANCZOS)
    x = (size - fitted.width) // 2
    y = (size - fitted.height) // 2
    canvas.alpha_composite(fitted, (x, y))
    return canvas


def verify_white_icon_png(path):
    image = Image.open(path).convert("RGBA")
    if image.getchannel("A").getextrema() != (255, 255):
        raise ValueError(f"Launcher icon background must be fully opaque white: {path}")
    pixels = image.load()
    corners = (pixels[0, 0], pixels[image.width - 1, 0],
               pixels[0, image.height - 1], pixels[image.width - 1, image.height - 1])
    if any(pixel != (255, 255, 255, 255) for pixel in corners):
        raise ValueError(f"Launcher icon must have a white background: {path}")


def verify_transparent_foreground(path):
    image = Image.open(path).convert("RGBA")
    alpha_min, alpha_max = image.getchannel("A").getextrema()
    if alpha_min != 0 or alpha_max == 0:
        raise ValueError(f"Adaptive foreground must retain transparent and visible pixels: {path}")


def main():
    mark = load_mark()

    # Legacy launcher resources for pre-adaptive-icon Android versions.
    for folder, size in DENSITIES.items():
        target = RES / folder
        target.mkdir(parents=True, exist_ok=True)
        icon = compose_icon(mark, size)
        icon.save(target / "ic_launcher.png", format="PNG", optimize=True)
        icon.save(target / "ic_launcher_round.png", format="PNG", optimize=True)
        verify_white_icon_png(target / "ic_launcher.png")
        verify_white_icon_png(target / "ic_launcher_round.png")

    # Adaptive icon foreground remains transparent; Android applies its mask.
    drawable_dir = RES / "drawable-nodpi"
    drawable_dir.mkdir(parents=True, exist_ok=True)
    foreground = compose_icon(mark, 432, scale=0.60, background=(0, 0, 0, 0))
    foreground_path = drawable_dir / "hifzroom_launcher_foreground.png"
    foreground.save(foreground_path, format="PNG", optimize=True)
    verify_transparent_foreground(foreground_path)

    adaptive_dir = RES / "mipmap-anydpi-v26"
    adaptive_dir.mkdir(parents=True, exist_ok=True)
    adaptive = '''<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@android:color/white" />
    <foreground android:drawable="@drawable/hifzroom_launcher_foreground" />
</adaptive-icon>
'''
    (adaptive_dir / "ic_launcher.xml").write_text(adaptive, encoding="utf-8")
    (adaptive_dir / "ic_launcher_round.xml").write_text(adaptive, encoding="utf-8")

    print("Generated white-background Hifzroom launcher icons with a transparent adaptive foreground for all Android densities.")


if __name__ == "__main__":
    main()
