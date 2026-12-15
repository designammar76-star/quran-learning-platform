# Hifzroom Android device QA checklist

This checklist is intentionally not marked complete by Metro bundling or source tests. It must be run on a physical Android device with a deployed API and real student/teacher accounts.

## Test setup
- Use one active student account with an active verified teacher relationship.
- Use the assigned teacher account on a second device/session.
- Record Android version, device model, app commit SHA, API deployment SHA, and test date.
- Keep audio uploads disabled until the private bucket, FFprobe, both retention periods, and deletion worker are configured.

## Student checks
- Sign in, background the app, resume it, and confirm the account/session is preserved.
- Open the Quran browser; search by Arabic surah name, open a surah, navigate verses/pages, return to the catalog, and verify Uthmani text remains unchanged.
- Open a classroom conversation; verify newest messages, send a message, background/resume, and confirm no duplicate sends.
- Load earlier messages repeatedly; verify chronological order, no duplicates, and that new incoming messages appear without resetting the older-history position.
- Open the memorization journey, start the available stage, submit a test attempt, and confirm the stage enters submitted state.
- Verify audio upload is not shown as enabled while the server feature flag is false.

## Teacher checks
- Sign in with the assigned verified teacher account.
- Confirm the memorization queue contains only assigned students and the expected attempt.
- If an audio asset is attached after secure storage deployment, request a playback URL and confirm it expires; verify another teacher cannot obtain one.
- Approve an attempt and confirm the server marks the stage completed and unlocks the next stage.
- Request a retry and confirm the student can restart the same stage and submit a new attempt.
- Open the classroom conversation, load earlier messages, send a reply, background/resume, and confirm ordering and no duplicate sends.

## Release gate
Do not enable APK release builds until this checklist is completed and the defects are recorded and fixed. Do not use preview-only or mock data as evidence of a real account/device test.
