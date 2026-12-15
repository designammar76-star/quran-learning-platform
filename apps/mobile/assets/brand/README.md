# Hifzroom logo assets

This directory contains the four approved logo lockups supplied by the project owner.

## Theme mapping

| App theme | Layout | Asset | Original upload |
|---|---|---|---|
| Light | Horizontal | `light/hifzroom-logo-horizontal.png` | `Horizontal_logo_1.png` |
| Light | Vertical | `light/hifzroom-logo-vertical.png` | `vertical_logo_1.png` |
| Dark | Horizontal | `dark/hifzroom-logo-horizontal.png` | `Horizontal_logo_2.png` |
| Dark | Vertical | `dark/hifzroom-logo-vertical.png` | `Vertical_logo_2.png` |

## Usage

Import `HIFZROOM_LOGOS` from `brandAssets.ts` and select the `light` or `dark` set according to the active appearance. Use horizontal lockups in app headers and vertical lockups where a stacked mark is appropriate (for example, an onboarding or splash composition). Render using `resizeMode="contain"`; do not crop or recolor the artwork.

## Source preservation and app variants

The original uploaded PNGs are preserved unchanged under `source-originals/`. The app variants have transparent outer whitespace trimmed, a small transparent safety margin added, and their dimensions reduced for mobile use. They remain RGBA PNG files; no palette quantization or lossy compression was applied. Source and generated file hashes and dimensions are recorded in `asset-manifest.json`.

## Naming rules

Use `light` for the dark-text lockups intended for light surfaces, and `dark` for the white-text lockups intended for dark surfaces. Do not infer the theme from the wordmark orientation.
