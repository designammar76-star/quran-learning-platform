# Hifzroom brand asset import

## Purpose
This branch contains an automated import path for the four approved Hifzroom logo PNGs. The connected GitHub file-edit action can create text files but does not upload local binary file bytes, so the binary package is supplied once through the repository's normal web upload interface.

## One-time upload
1. Open the branch `feature/hifzroom-brand-logo-assets` in the repository.
2. Open the `incoming/` folder.
3. Choose **Add file → Upload files**.
4. Upload the supplied `hifzroom-brand-assets-import.zip` without renaming it.
5. Commit the upload directly to `feature/hifzroom-brand-logo-assets`.

The `Import Hifzroom brand assets` GitHub Actions workflow validates the archive paths and required files, extracts the package into `apps/mobile/assets/brand/`, removes the incoming ZIP, and commits the organized assets back to this branch.

## Final layout
- `light/hifzroom-logo-horizontal.png`: light theme, horizontal lockup.
- `light/hifzroom-logo-vertical.png`: light theme, stacked lockup.
- `dark/hifzroom-logo-horizontal.png`: dark theme, horizontal lockup.
- `dark/hifzroom-logo-vertical.png`: dark theme, stacked lockup.
- `source-originals/`: exact original PNGs, preserved unchanged.
- `brandAssets.ts`: static Metro-compatible asset map.
- `asset-manifest.json`: source and derivative dimensions, sizes, hashes, and theme mapping.

## Processing
The app variants are transparent RGBA PNGs. Transparent outer whitespace was trimmed, a 3% transparent safety margin was added, and the images were resampled with Lanczos (1100 px maximum horizontal dimension, 720 px maximum vertical dimension). No palette quantization or lossy compression was applied. Original source files remain preserved byte-for-byte in `source-originals/`.
