# Platform account lookup and Android preview preparation

Status: **IMPLEMENTED — automated verification pending**
Branch: feat/platform-account-linking
Base: feat/mobile-supabase-auth

## Objective
Add the first server-owned link between a verified Supabase Auth subject and the existing PostgreSQL platform account, while preparing a controlled Android development APK path.

## API and database changes
- Added PostgreSQL connection pooling using pg / node-postgres (MIT) and TypeScript declarations.
- Added a lazy database provider: the API can start without DATABASE_URL, but database-backed endpoints fail closed with an explicit 503 code.
- Added GET /api/v1/me, protected by the existing global Supabase guard. The controller reads only the verified subject attached by the guard.
- The lookup uses parameterized SQL against existing users.auth_provider/auth_subject columns and existing student, teacher, and guardian-consent tables. No client-supplied user ID or role participates.
- The response reports account readiness only. It does not grant access to classroom, messaging, Quran, or teacher/student feature APIs.
- Student readiness requires an active account, student profile, and verified non-revoked guardian consent. Teacher readiness requires an active account, teacher profile, approved verification status, and verified_at timestamp.
- Private teacher verification notes and guardian evidence references are never selected or returned.
- Missing mapping returns 404 ACCOUNT_NOT_LINKED; unavailable database returns a generic 503 without SQL or credential details.

## Provisioning boundary
This change does not create internal accounts and does not enable public self-registration. Existing platform rows must be provisioned through a controlled, reviewed administrative process. Do not create accounts by trusting Supabase user_metadata, a client role, or a client-supplied internal UUID. Guardian consent and teacher approval workflows remain unimplemented and must be completed before onboarding children or teachers.

## Mobile integration
- Added an API client that calls GET /api/v1/me with the current Supabase access token.
- The pending-account screen distinguishes unconfigured API, unlinked identity, API/database unavailable, and each account-readiness state.
- Added a manual recheck action. Student and teacher routes remain blocked regardless of a positive readiness result until server-side authorization for feature modules exists.
- Configure EXPO_PUBLIC_API_URL as the API origin only; the client appends /api/v1/me. Production requires HTTPS.

## Android build preparation
- Added expo-dev-client aligned with Expo SDK 58.
- Added eas.json profiles: development (internal development client), preview (internal APK), production (AAB default).
- Added a manual GitHub Actions workflow to request an Android build from EAS. It requires GitHub secret EXPO_TOKEN and expo.extra.eas.projectId in app configuration.
- Android package ID org.example.quranlearning is still temporary. Choose the permanent package ID before external or store release.
- No EAS build has been triggered and no APK exists yet.

## External components reviewed
- brianc/node-postgres / npm pg@8.23.1: connection pooling and parameterized PostgreSQL queries; MIT license.
- @types/pg@8.23.1: TypeScript declarations.
- Expo expo-dev-client@~58.0.22 and EAS Build: native development runtime and cloud Android artifact workflow.
- No ORM was added. The project already owns a canonical SQL schema; a thin PostgreSQL driver avoids introducing a second schema source of truth.

## Verification plan
- CI: lockfile generation, npm ci, source/security/typecheck, all tests, API build/smoke, Expo config and SDK compatibility.
- Unit tests cover subject parameterization, missing mapping, account states, guardian consent, teacher verification, and exclusion of private fields.
- Live PostgreSQL integration remains pending until a non-production database is provisioned and the canonical schema is applied.
- Device verification remains pending for SecureStore, deep links, development-client launch, and API connectivity.

## APK readiness checklist
1. Create/link an Expo EAS project and add its UUID to apps/mobile/app.json as expo.extra.eas.projectId.
2. Add GitHub repository secret EXPO_TOKEN for the same Expo account.
3. Set Expo EAS environment variables EXPO_PUBLIC_SUPABASE_URL, EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY, and EXPO_PUBLIC_API_URL for development/preview.
4. Provision a staging PostgreSQL database and set DATABASE_URL for the API deployment; apply the reviewed canonical schema.
5. Replace the temporary Android application ID before external distribution.
6. Run .github/workflows/android-preview.yml with profile development to produce an installable development APK.

## Release state
Source changes are implemented on the feature branch. CI and live environment checks must pass before this record can be marked VERIFIED. An APK must be recorded separately as built, signed, downloaded, installed, and runtime-tested; none of those artifact states is claimed here.
