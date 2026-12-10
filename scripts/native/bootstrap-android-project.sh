#!/usr/bin/env bash
set -Eeuo pipefail
ROOT="$(git rev-parse --show-toplevel)"
cd "$ROOT"
ANDROID_DIR="$ROOT/apps/mobile/android"
RN_VERSION="0.88.2"
CLI_VERSION="20.2.0"

if [[ ! -f "$ANDROID_DIR/settings.gradle" || ! -f "$ANDROID_DIR/app/build.gradle" ]]; then
  [[ ! -e "$ANDROID_DIR" ]] || { echo "Native Android directory is incomplete." >&2; exit 1; }
  TMP_DIR="$(mktemp -d)"
  trap 'rm -rf "$TMP_DIR"' EXIT
  npx --yes "@react-native-community/cli@$CLI_VERSION" init Hifzroom \
    --version "$RN_VERSION" --directory "$TMP_DIR/template" \
    --package-name "com.hifzroom.app" --pm npm --skip-install --skip-git-init
  test -f "$TMP_DIR/template/android/settings.gradle"
  mkdir -p "$ANDROID_DIR"
  cp -R "$TMP_DIR/template/android/." "$ANDROID_DIR/"
fi

node "$ROOT/scripts/native/configure-android-project.mjs"
command -v keytool >/dev/null 2>&1 || { echo "JDK keytool is required." >&2; exit 1; }
mkdir -p "$HOME/.android"
if [[ ! -s "$HOME/.android/debug.keystore" ]]; then
  keytool -genkeypair -v -keystore "$HOME/.android/debug.keystore" \
    -storepass android -keypass android -alias androiddebugkey \
    -keyalg RSA -keysize 2048 -validity 10000 \
    -dname "CN=Android Debug,O=Hifzroom,C=US"
fi
echo "Native Android project is ready."
