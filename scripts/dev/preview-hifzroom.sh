#!/usr/bin/env bash
set -Eeuo pipefail

EXPECTED_BRANCH="feature/hifzroom-home-screens-integration"
EXPECTED_REMOTE_HTTPS="https://github.com/designammar76-star/quran-learning-platform"
EXPECTED_REMOTE_SSH="git@github.com:designammar76-star/quran-learning-platform.git"
EXPECTED_REMOTE_SSH_NO_SUFFIX="git@github.com:designammar76-star/quran-learning-platform"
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
command -v git >/dev/null 2>&1 || fail "Git is not installed."

REMOTE_URL="$(git remote get-url origin 2>/dev/null)" || fail "The repository has no origin remote."
case "$REMOTE_URL" in
  "$EXPECTED_REMOTE_HTTPS"|"$EXPECTED_REMOTE_HTTPS.git"|"$EXPECTED_REMOTE_SSH"|"$EXPECTED_REMOTE_SSH_NO_SUFFIX")
    ;;
  *)
    fail "Wrong Git remote: $REMOTE_URL. Expected designammar76-star/quran-learning-platform."
    ;;
esac

if [[ -n "$(git status --porcelain)" ]]; then
  git status --short
  fail "The working tree contains local changes. Commit or stash them first; this launcher never overwrites local work."
fi

printf '[HIFZROOM PREVIEW] Fetching the approved UI integration branch...\n'
git fetch --prune origin "+refs/heads/$EXPECTED_BRANCH:refs/remotes/origin/$EXPECTED_BRANCH"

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

LOCAL_SHA="$(git rev-parse HEAD)"
REMOTE_SHA="$(git rev-parse "origin/$EXPECTED_BRANCH")"
[[ "$LOCAL_SHA" == "$REMOTE_SHA" ]] || fail "Local commit does not exactly match origin/$EXPECTED_BRANCH. Refusing to preview a stale or locally-ahead commit."

if [[ -n "$(git status --porcelain)" ]]; then
  git status --short
  fail "The working tree became dirty while updating. Inspect local changes before previewing."
fi

APP_MAIN="$(node -p "require('./apps/mobile/package.json').main || ''")"
[[ "$APP_MAIN" == "$EXPECTED_ENTRY" ]] || fail "Expo entry mismatch. Expected $EXPECTED_ENTRY, found $APP_MAIN."

[[ -d "node_modules" ]] || fail "Dependencies are not installed. Run npm ci from the repository root once."
[[ -d "apps/mobile/node_modules" || -d "node_modules/expo" ]] || fail "Expo dependencies are missing. Run npm ci from the repository root."

ROOT_ENTRY="apps/mobile/app/index.tsx"
STUDENT_HOME="apps/mobile/app/(student)/index.tsx"
TEACHER_HOME="apps/mobile/app/(teacher)/index.tsx"
STUDENT_LAYOUT="apps/mobile/app/(student)/_layout.tsx"
TEACHER_LAYOUT="apps/mobile/app/(teacher)/_layout.tsx"
JOURNEY_ART="apps/mobile/assets/illustrations/student/home/student-journey-landscape.jpg"

[[ -s "$ROOT_ENTRY" ]] || fail "Hifzroom preview entry screen is missing."
[[ -s "$STUDENT_HOME" ]] || fail "Student home screen is missing."
[[ -s "$TEACHER_HOME" ]] || fail "Teacher home screen is missing."
[[ -s "$STUDENT_LAYOUT" ]] || fail "Student navigation layout is missing."
[[ -s "$TEACHER_LAYOUT" ]] || fail "Teacher navigation layout is missing."
[[ -s "$JOURNEY_ART" ]] || fail "Student journey artwork is missing."

grep -q "expo-router/entry" apps/mobile/package.json || fail "Expo Router is not the configured application entry."
grep -q "BrandLogo" "$ROOT_ENTRY" || fail "The Hifzroom logo is missing from the entry screen."
grep -q "PreviewBuildStamp" "$ROOT_ENTRY" || fail "The root preview source stamp is missing."
grep -q "STUDENT_HOME_PREVIEW" "$STUDENT_HOME" || fail "Student preview fixtures are missing."
grep -q "TEACHER_HOME_PREVIEW" "$TEACHER_HOME" || fail "Teacher preview fixtures are missing."
grep -q "PreviewBuildStamp" "$STUDENT_HOME" || fail "Student preview source stamp is missing."
grep -q "PreviewBuildStamp" "$TEACHER_HOME" || fail "Teacher preview source stamp is missing."
grep -q "headerShown: false" "$STUDENT_LAYOUT" || fail "Student tab header is not suppressed."
grep -q "headerShown: false" "$TEACHER_LAYOUT" || fail "Teacher tab header is not suppressed."

if grep -Eq "خطوة صغيرة كل يوم تصنع إنجازاً كبيراً|مهامي القادمة|لا توجد مهام تجريبية مرتبطة بحساب" "$STUDENT_HOME"; then
  fail "Legacy placeholder student UI detected. Refusing to launch the wrong screen."
fi

BUILD_ID="$(git rev-parse --short HEAD)"
export EXPO_PUBLIC_HIFZROOM_PREVIEW_ID="$BUILD_ID"

printf '\n'
printf '============================================================\n'
printf ' HIFZROOM EXPO PREVIEW SOURCE VERIFIED\n'
printf ' Remote : %s\n' "$REMOTE_URL"
printf ' Branch : %s\n' "$ACTUAL_BRANCH"
printf ' Commit : %s\n' "$BUILD_ID"
printf ' App    : apps/mobile\n'
printf ' Entry  : %s\n' "$APP_MAIN"
printf ' Port   : %s\n' "$PREVIEW_PORT"
printf ' Screens: student + teacher\n'
printf '============================================================\n'
printf '\n'
printf 'Close the previous Expo Go project and scan THIS new QR code.\n'
printf 'The screen must show UI PREVIEW · %s.\n' "$BUILD_ID"
printf 'If the stamp is missing or different, you are not viewing this source.\n\n'

exec npm --workspace apps/mobile run start -- --clear --port "$PREVIEW_PORT" --localhost
