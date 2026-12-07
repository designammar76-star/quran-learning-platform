# Android internal preview APK build

## Objective
Produce an installable Android artifact for internal visual review without Expo EAS, Expo account credentials, or production signing keys.

## Build design
- GitHub-hosted Ubuntu 24.04 with JDK 17 and Android SDK 37 / Build Tools 37.0.0.
- Expo Prebuild generates the Android project; generated native files remain ignored and are not committed.
- Gradle builds the release variant so JavaScript is embedded.
- The APK uses the default debug signing configuration. It is internal-only and is not production-signed.
- No Supabase or API environment values are embedded. The app should show its unconfigured sign-in state.
- Verify package ID, archive integrity, signature, SHA-256, and provenance; retain the artifact for seven days.

## Limitations
- Android application ID org.example.quranlearning is temporary and not approved for external release.
- Supabase and platform API remain intentionally unconfigured, so live login and protected student/teacher routes are not tested.
- No AuthGate bypass or mock identity is introduced.
- CI does not install or runtime-test the APK on a physical device.
- Existing EAS workflow is blocked: no apps/mobile/eas.json, no expo.extra.eas.projectId in app.json, and repository secret EXPO_TOKEN is required. No fabricated values are added.

## Verification state
IMPLEMENTED — CI VERIFICATION PENDING. A successful Gradle build proves an APK was built and its package/signature were checked; it does not prove installation or runtime correctness on a physical device.

## Device acceptance
Use `docs/06-implementation/17-android-device-acceptance-checklist.md` to keep APK integrity, unconfigured first launch, connected Staging journeys, and visual/accessibility review as separate acceptance gates. The current no-credential APK can only satisfy the first-launch gate; protected student/teacher journeys require an isolated Staging backend and a newly built Staging APK.
