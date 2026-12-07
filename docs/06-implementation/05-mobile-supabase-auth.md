# Mobile Supabase Auth integration

Status: **IMPLEMENTED — automated CI VERIFIED; live-provider and device verification pending**  
Branch: `feat/mobile-supabase-auth`

## Scope delivered

- Official `@supabase/supabase-js` client integration in the Expo SDK 58 mobile workspace.
- Native session persistence through Expo SecureStore.
- A bounded chunk adapter for large Supabase session values. Each encrypted SecureStore value is capped at 1,400 UTF-8 bytes; a manifest is switched only after all chunks are written.
- PKCE auth flow and the app callback `quranlearning://auth/callback`.
- Session initialization, foreground/background token refresh, and local sign-out.
- Email/password sign-in, password reset email, callback exchange, and password update.
- Route gating that prevents the preview student/teacher areas from being presented as authorized user experiences.

## Dependency decisions

| Package | Version | Purpose |
|---|---:|---|
| `@supabase/supabase-js` | `2.120.0` | Official Supabase Auth client |
| `expo-secure-store` | `~58.0.3` | Native encrypted key-value storage aligned with Expo SDK 58 |
| `react-native-url-polyfill` | `4.0.0` | URL/URLSearchParams support for the React Native client |
| `react-native` | `0.88.1` | Version required by the Expo SDK 58 compatibility check |
| `typescript` | `~6.0.3` | Version required by the Expo SDK 58 compatibility check |

AsyncStorage and a custom AES-CTR encryption layer were intentionally not added. The selected adapter stores the session in OS-backed SecureStore and handles native per-item size limits by writing several bounded values under a single manifest.

## Security boundaries

- The mobile app only receives the Supabase project URL and Publishable key through `EXPO_PUBLIC_*` configuration.
- Never place a Supabase Secret API key or `service_role` key in the app, build variables exposed to JavaScript, or source control.
- Supabase identity is not an application role. No user metadata, role selection, or client payload is used to unlock student/teacher routes.
- The existing student and teacher screens remain preview surfaces. Until the internal profile mapping and server-side RBAC/ABAC endpoint exist, a signed-in user is kept on the account-linking pending screen.
- Open self-registration is deliberately not exposed. Student enrollment needs the guardian-consent workflow; teacher enrollment needs verification and approval. Those server workflows do not exist yet.
- Password-reset success copy is account-enumeration resistant and does not reveal whether an email exists.
- Auth error details and access/refresh tokens are not written to logs.

## Required external configuration

1. Add `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` to the mobile build environment.
2. Add `quranlearning://auth/callback` to Supabase Auth > URL Configuration > Additional Redirect URLs.
3. Configure the Supabase email reset template to retain the redirect destination and PKCE query code.
4. Configure email delivery and password policy in Supabase before real-user testing.

No Supabase project credentials have been supplied or committed in this change.

## Automated verification

**GitHub Actions run 47805978667 completed successfully** on 2026-12-07.

- `npm install --package-lock-only --ignore-scripts --no-audit --no-fund`: passed and generated the workspace lockfile.
- `npm ci --no-audit --no-fund`: passed with the generated lockfile.
- `npm run check`: passed, including foundation validation, release-safety checks, and API/mobile/contracts typechecks.
- `npm test`: passed — 26 tests, 0 failures. This includes 5 SecureStore adapter tests and 11 Supabase API guard tests.
- `npm run build`: passed for the NestJS API and shared contracts.
- `npm run smoke:api`: passed.
- Expo public configuration and `expo install --check`: passed.

The run started from source commit `a4e80d7f5dfb2bc46c4ea07d381ebb8e94c60dee`. After every check passed, the generated `package-lock.json` was committed as `dc79b01d76fc46f2900d8b1cf516afa840fbf7da`.

## Verification still required

- Native Android/iOS testing for SecureStore persistence, process restart, foreground/background token refresh, and deep-link recovery.
- Live Supabase tests with real confirmation/recovery messages and a real short-lived session.
- API integration tests using live Supabase-issued access tokens and protected routes.
- End-to-end confirmation that callback URLs and email templates match the Supabase project configuration.

CI cannot prove device keychain/keystore behavior or live provider configuration.

## Remaining platform work

- Create/approve internal user profile records tied to the Supabase subject.
- Add a protected API endpoint returning platform account state and server-derived role.
- Implement guardian consent and teacher verification workflows before enabling account creation.
- Add server-side RBAC/ABAC, relationship checks, and integration tests before exposing student/teacher navigation.
