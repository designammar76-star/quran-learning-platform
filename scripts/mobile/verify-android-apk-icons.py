#!/usr/bin/env python3
"""Verify launcher icon resources survived Android APK packaging unchanged."""
from io import BytesIO
from pathlib import Path
import sys
from zipfile import BadZipFile, ZipFile

from PIL import Image

DENSITIES = {
    "mdpi": 48,
    "hdpi": 72,
    "xhdpi": 96,
    "xxhdpi": 144,
    "xxxhdpi": 192,
}
ADAPTIVE_XML = (
    "res/mipmap-anydpi-v26/ic_launcher.xml",
    "res/mipmap-anydpi-v26/ic_launcher_round.xml",
)
FOREGROUND = "res/drawable-nodpi-v4/hifzroom_launcher_foreground.png"


def verify_png(archive: ZipFile, name: str, expected_size: int, *, white_background: bool) -> None:
    try:
        data = archive.read(name)
    except KeyError as error:
        raise ValueError(f"Missing packaged launcher resource: {name}") from error

    try:
        image = Image.open(BytesIO(data)).convert("RGBA")
    except Exception as error:
        raise ValueError(f"Invalid packaged launcher PNG: {name}") from error

    if image.size != (expected_size, expected_size):
        raise ValueError(f"Unexpected launcher dimensions for {name}: {image.size}")

    alpha_min, alpha_max = image.getchannel("A").getextrema()
    if white_background:
        if (alpha_min, alpha_max) != (255, 255):
            raise ValueError(f"Launcher icon must have a fully opaque white background: {name}")
        corners = (
            image.getpixel((0, 0)), image.getpixel((expected_size - 1, 0)),
            image.getpixel((0, expected_size - 1)), image.getpixel((expected_size - 1, expected_size - 1)),
        )
        if any(pixel != (255, 255, 255, 255) for pixel in corners):
            raise ValueError(f"Launcher icon background is not white: {name}")
    elif alpha_min != 0 or alpha_max == 0:
        raise ValueError(f"Adaptive foreground must retain transparent and visible pixels: {name}")


def verify_apk(apk_path: Path) -> None:
    try:
        archive = ZipFile(apk_path)
    except (OSError, BadZipFile) as error:
        raise ValueError(f"Cannot open Android APK archive: {apk_path}") from error

    with archive:
        names = set(archive.namelist())
        for xml in ADAPTIVE_XML:
            if xml not in names:
                raise ValueError(f"Missing adaptive launcher XML: {xml}")

        verify_png(archive, FOREGROUND, 432, white_background=False)
        for density, size in DENSITIES.items():
            folder = f"res/mipmap-{density}-v4"
            verify_png(archive, f"{folder}/ic_launcher.png", size, white_background=True)
            verify_png(archive, f"{folder}/ic_launcher_round.png", size, white_background=True)

    print(
        "Packaged launcher resources verified: white opaque launcher backgrounds, "
        "transparent adaptive foreground, two adaptive XML resources, and 10 density PNGs."
    )


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit("Usage: verify-android-apk-icons.py <apk-path>")
    try:
        verify_apk(Path(sys.argv[1]))
    except ValueError as error:
        raise SystemExit(str(error)) from error
