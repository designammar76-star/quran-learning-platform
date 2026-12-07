#!/usr/bin/env bash
set -Eeuo pipefail

APK_PATH="${1:?Usage: verify-android-preview-apk.sh APK_PATH EXPECTED_APP_ID OUTPUT_DIR [BUILD_TOOLS_VERSION]}"
EXPECTED_APP_ID="${2:?Expected Android application ID is required}"
OUTPUT_DIR="${3:-artifacts}"
BUILD_TOOLS_VERSION="${4:-37.0.0}"

: "${ANDROID_HOME:?ANDROID_HOME must point to the Android SDK}"
AAPT="$ANDROID_HOME/build-tools/$BUILD_TOOLS_VERSION/aapt"
APKSIGNER="$ANDROID_HOME/build-tools/$BUILD_TOOLS_VERSION/apksigner"

[[ -s "$APK_PATH" ]] || { echo "APK file is missing or empty: $APK_PATH" >&2; exit 1; }
[[ -x "$AAPT" ]] || { echo "aapt was not found: $AAPT" >&2; exit 1; }
[[ -x "$APKSIGNER" ]] || { echo "apksigner was not found: $APKSIGNER" >&2; exit 1; }
command -v unzip >/dev/null || { echo "unzip is required." >&2; exit 1; }
command -v sha256sum >/dev/null || { echo "sha256sum is required." >&2; exit 1; }

mkdir -p "$OUTPUT_DIR"
unzip -t "$APK_PATH" > "$OUTPUT_DIR/apk-archive-check.txt"
"$AAPT" dump badging "$APK_PATH" > "$OUTPUT_DIR/apk-badging.txt"

ACTUAL_APP_ID="$(sed -n "s/^package: name='\([^']*\)'.*/\1/p" "$OUTPUT_DIR/apk-badging.txt" | head -n 1)"
VERSION_NAME="$(sed -n "s/^package:.*versionName='\([^']*\)'.*/\1/p" "$OUTPUT_DIR/apk-badging.txt" | head -n 1)"

[[ -n "$ACTUAL_APP_ID" ]] || { echo "Could not read the package name from the APK." >&2; exit 1; }
[[ "$ACTUAL_APP_ID" == "$EXPECTED_APP_ID" ]] || {
  echo "APK package mismatch. Expected $EXPECTED_APP_ID, got $ACTUAL_APP_ID." >&2
  exit 1
}

"$APKSIGNER" verify --verbose --print-certs "$APK_PATH" > "$OUTPUT_DIR/apk-signing.txt"
cp "$APK_PATH" "$OUTPUT_DIR/quran-learning-platform-android-preview.apk"
sha256sum "$OUTPUT_DIR/quran-learning-platform-android-preview.apk" > "$OUTPUT_DIR/SHA256SUMS.txt"

{
  printf 'application_id=%s\n' "$ACTUAL_APP_ID"
  printf 'version_name=%s\n' "${VERSION_NAME:-unknown}"
  printf 'android_variant=release\n'
  printf 'signature=debug-keystore-only\n'
  printf 'distribution=internal-preview-only\n'
} > "$OUTPUT_DIR/APK-METADATA.txt"

echo "APK package verified: $ACTUAL_APP_ID"
echo "APK version: ${VERSION_NAME:-unknown}"
echo "APK archive and debug signature verified."
