#!/usr/bin/env python3
"""Generate Hifzroom Android launcher icons from the approved vertical logo mark."""
from pathlib import Path
from PIL import Image, ImageColor

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / "apps/mobile/assets/brand/light/hifzroom-logo-vertical.png"
RES = ROOT / "apps/mobile/android/app/src/main/res"
BACKGROUND = ImageColor.getrgb("#064C40")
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
    alpha = symbol_region.getchannel("A")
    bounds = alpha.getbbox()
    if not bounds:
        raise ValueError("The approved logo symbol has no visible pixels.")
    mark = symbol_region.crop(bounds)
    ratio = mark.width / mark.height
    if not 0.75 <= ratio <= 1.35:
        raise ValueError(f"Unexpected logo symbol proportions: {ratio:.3f}")
    if bounds[3] >= round(height * 0.77):
        raise ValueError("Logo crop may include the wordmark; refusing to generate icons.")
    return mark


def compose_icon(mark, size, background, scale=0.68):
    canvas = Image.new("RGBA", (size, size), background + (255,) if len(background) == 3 else background)
    safe_size = round(size * scale)
    fitted = mark.copy()
    fitted.thumbnail((safe_size, safe_size), Image.Resampling.LANCZOS)
    x = (size - fitted.width) // 2
    y = (size - fitted.height) // 2
    canvas.alpha_composite(fitted, (x, y))
    return canvas


def main():
    mark = load_mark()

    # Legacy launcher resources for pre-adaptive-icon Android versions.
    for folder, size in DENSITIES.items():
        target = RES / folder
        target.mkdir(parents=True, exist_ok=True)
        icon = compose_icon(mark, size, BACKGROUND)
        icon.save(target / "ic_launcher.png", format="PNG", optimize=True)
        icon.save(target / "ic_launcher_round.png", format="PNG", optimize=True)

    # Adaptive icon foreground remains transparent; Android applies its mask.
    drawable_dir = RES / "drawable-nodpi"
    drawable_dir.mkdir(parents=True, exist_ok=True)
    foreground = compose_icon(mark, 432, (0, 0, 0, 0), scale=0.60)
    foreground.save(drawable_dir / "hifzroom_launcher_foreground.png", format="PNG", optimize=True)

    adaptive_dir = RES / "mipmap-anydpi-v26"
    adaptive_dir.mkdir(parents=True, exist_ok=True)
    adaptive = '''<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/hifzroom_launcher_background" />
    <foreground android:drawable="@drawable/hifzroom_launcher_foreground" />
</adaptive-icon>
'''
    (adaptive_dir / "ic_launcher.xml").write_text(adaptive, encoding="utf-8")
    (adaptive_dir / "ic_launcher_round.xml").write_text(adaptive, encoding="utf-8")

    values = RES / "values"
    values.mkdir(parents=True, exist_ok=True)
    (values / "hifzroom_launcher_colors.xml").write_text(
        '''<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="hifzroom_launcher_background">#064C40</color>
</resources>
''',
        encoding="utf-8",
    )
    print("Generated branded Hifzroom launcher icons for all Android densities and adaptive launchers.")


if __name__ == "__main__":
    main()
