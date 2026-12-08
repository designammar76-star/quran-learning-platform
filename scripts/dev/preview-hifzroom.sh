#!/usr/bin/env bash
set -Eeuo pipefail

EXPECTED_BRANCH="feature/hifzroom-home-screens-integration"
EXPECTED_ENTRY="expo-router/entry"
PREVIEW_PORT="8082"

fail() {
  printf '\n[HIFZROOM PREVIEW] ERROR: %s\n\n' "$1" >&2
  exit 1
}

ROOT="$(git rev-parse --show-toplevel 2>/dev/null)" || fail "Run this command inside the Quran-Learning-Platform Git repository."
cd "$ROOT"

command -v node >/dev/null 2>&1 || fail "Node.js is not installed."
command -v npm >/dev/null 2>&1 || fail "npm is not installed."

if [[ -n "$(git status --porcelain)" ]]; then
  git status --short
  fail "The working tree contains local changes. Commit or stash them before switching branches; the preview launcher will not overwrite local work."
fi

printf '[HIFZROOM PREVIEW] Fetching the approved UI integration branch...\n'
git fetch origin

CURRENT_BRANCH="$(git branch --show-current)"
if [[ "$CURRENT_BRANCH" != "$EXPECTED_BRANCH" ]]; then
  if git show-ref --verify --quiet "refs/heads/$EXPECTED_BRANCH"; then
    git switch "$EXPECTED_BRANCH"
  else
    git switch --track -c "$EXPECTED_BRANCH" "origin/$EXPECTED_BRANCH"
  fi
fi

git pull --ff-only origin "$EXPECTED_BRANCH"

ACTUAL_BRANCH="$(git branch --show-current)"
[[ "$ACTUAL_BRANCH" == "$EXPECTED_BRANCH" ]] || fail "Wrong branch: $ACTUAL_BRANCH. Expected $EXPECTED_BRANCH."

APP_MAIN="$(node -p "require('./apps/mobile/package.json').main || ''")"
[[ "$APP_MAIN" == "$EXPECTED_ENTRY" ]] || fail "Expo entry mismatch. Expected $EXPECTED_ENTRY, found $APP_MAIN."

ROOT_ENTRY="apps/mobile/app/index.tsx"
STUDENT_HOME="apps/mobile/app/(student)/index.tsx"
TEACHER_HOME="apps/mobile/app/(teacher)/index.tsx"
STUDENT_LAYOUT="apps/mobile/app/(student)/_layout.tsx"
TEACHER_LAYOUT="apps/mobile/app/(teacher)/_layout.tsx"
JOURNEY_ART="apps/mobile/assets/illustrations/student/home/student-journey-landscape.jpg"

[[ -s "$ROOT_ENTRY" ]] || fail "Hifzroom preview entry screen is missing."
[[ -s "$STUDENT_HOME" ]] || fail "Student home screen is missing."
[[ -s "$TEACHER_HOME" ]] || fail "Teacher home screen is missing."
[[ -s "$JOURNEY_ART" ]] || fail "Student journey artwork is missing."

grep -q "BrandLogo" "$ROOT_ENTRY" || fail "The Hifzroom brand logo is missing from the entry screen."
grep -q "STUDENT_HOME_PREVIEW" "$STUDENT_HOME" || fail "Student preview fixture is missing."
grep -q "TEACHER_HOME_PREVIEW" "$TEACHER_HOME" || fail "Teacher preview fixture is missing."
grep -q "headerShown: false" "$STUDENT_LAYOUT" || fail "Student tab header is not suppressed."
grep -q "headerShown: false" "$TEACHER_LAYOUT" || fail "Teacher tab header is not suppressed."

BUILD_ID="$(git rev-parse --short HEAD)"
export EXPO_PUBLIC_HIFZROOM_PREVIEW_ID="$BUILD_ID"

printf '\n'
printf '============================================================\n'
printf ' HIFZROOM EXPO PREVIEW SOURCE VERIFIED\n'
printf ' Branch : %s\n' "$ACTUAL_BRANCH"
printf ' Commit : %s\n' "$BUILD_ID"
printf ' App    : apps/mobile\n'
printf ' Entry  : %s\n' "$APP_MAIN"
printf ' Port   : %s\n' "$PREVIEW_PORT"
printf ' Screens: student + teacher\n'
printf '============================================================\n'
printf '\n'
printf 'Scan the NEW QR code from this Metro session.\n'
printf 'The app must show the UI PREVIEW build ID: %s\n\n' "$BUILD_ID"

exec npm --workspace apps/mobile run start -- --clear --port "$PREVIEW_PORT" --localhost
