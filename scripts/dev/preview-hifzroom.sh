#!/usr/bin/env bash
set -Eeuo pipefail
EXPECTED_BRANCH="architecture/no-expo-react-native-cli"
PORT="8082"
fail() { printf '\n[HIFZROOM NATIVE PREVIEW] ERROR: %s\n\n' "$1" >&2; exit 1; }
ROOT="$(git rev-parse --show-toplevel 2>/dev/null)" || fail "Run inside the project Git repository."
cd "$ROOT"
for bin in node npm git; do command -v "$bin" >/dev/null 2>&1 || fail "$bin is not installed."; done
REMOTE="$(git remote get-url origin 2>/dev/null)" || fail "origin remote is missing."
case "$REMOTE" in
  "https://github.com/designammar76-star/quran-learning-platform"|"https://github.com/designammar76-star/quran-learning-platform.git"|"git@github.com:designammar76-star/quran-learning-platform.git") ;;
  *) fail "Unexpected Git remote: $REMOTE" ;;
esac
[[ -z "$(git status --porcelain)" ]] || { git status --short; fail "Review and preserve local changes first."; }
BRANCH="$(git branch --show-current)"
[[ "$BRANCH" == "$EXPECTED_BRANCH" ]] || fail "Switch explicitly to $EXPECTED_BRANCH after reviewing local changes."
git fetch origin "$EXPECTED_BRANCH"
LOCAL="$(git rev-parse HEAD)"
REMOTE_SHA="$(git rev-parse "origin/$EXPECTED_BRANCH")"
[[ "$LOCAL" == "$REMOTE_SHA" ]] || fail "Local code differs from the remote branch; pull --ff-only after inspecting status."
[[ -s apps/mobile/App.tsx && -s apps/mobile/index.js && -s apps/mobile/android/settings.gradle ]] || fail "Native app files are missing; run the native Android workflow first."
node - <<'NODE'
const fs = require('node:fs');
const pkg = JSON.parse(fs.readFileSync('apps/mobile/package.json', 'utf8'));
if (pkg.main !== 'index.js' || pkg.scripts.start !== 'react-native start') throw new Error('Invalid native CLI manifest.');
if (Object.keys(pkg.dependencies).some((name) => /^expo($|-)/i.test(name))) throw new Error('Expo dependency found.');
NODE
[[ -x node_modules/.bin/react-native ]] || fail "Install dependencies first with npm ci."
printf '\nHIFZROOM NATIVE PREVIEW\nBranch: %s\nCommit: %s\nMetro port: %s\n\n' "$BRANCH" "$(git rev-parse --short HEAD)" "$PORT"
printf 'No Expo Go or QR code is involved. For USB testing: adb reverse tcp:%s tcp:%s\n\n' "$PORT" "$PORT"
exec npm --workspace apps/mobile run start -- --reset-cache --port "$PORT"
