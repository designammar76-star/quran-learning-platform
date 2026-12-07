# Platform authorization guard

Status: **CI VERIFIED — GitHub Actions successful**
Branch: `feat/platform-authorization-guard`
Base: `feat/account-onboarding-lifecycle`
Pull request: [#7](https://github.com/designammar76-star/quran-learning-platform/pull/7)

## Objective

Enforce an explicit, fail-closed platform access policy after Supabase authenticates the external identity. This closes the gap between the existing account-readiness calculation and actual feature-route authorization.

## Implemented

- Added `PlatformAccessGuard` as a second global guard after `SupabaseAuthGuard`.
- Public routes still require an explicit `@Public()` marker.
- Every other route must declare a policy. Missing policy returns `403 PLATFORM_ACCESS_POLICY_MISSING`.
- `@AllowSupabaseIdentity()` is restricted to identity/setup/readiness routes such as `POST /onboarding` and `GET /me`. It does not bypass Supabase authentication.
- `@RequirePlatformRoles(...roles)` declares the permitted internal platform roles.
- Role-protected routes require an internally linked, active account.
- Student routes require a student profile plus a verified guardian consent with a non-null verification timestamp and no revocation timestamp.
- Teacher routes require a teacher profile with `verification_status = approved` and non-null `verified_at`.
- Admin routes require an active internal admin account. No admin self-provisioning route was added.
- The guard reads PostgreSQL on every request. This favors immediate enforcement of account suspension, consent revocation, or teacher verification changes over a potentially stale authorization cache.
- `GET /me` readiness calculation uses the same verified-and-not-revoked consent predicate as the guard.
- Existing actual controllers were reviewed: health, onboarding, and current-account routes have explicit public/identity policies. Future feature endpoints must explicitly declare a role policy.

## Explicit non-goals

- No legal guardian identity-check or consent-capture workflow was invented; project policy documents still leave jurisdiction and verification method open.
- No teacher-document collection/review workflow was added. The current guard only checks the approved state.
- The guard provides coarse account/role readiness, not object-level authorization.
- Every feature must still check the subject's ownership, classroom membership, teacher-student relationship, conversation membership, or task/attempt relationship inside its own service/repository. A matching role alone never proves access to an object.

## Verification evidence

GitHub Actions run [47882772650](https://github.com/designammar76-star/quran-learning-platform/actions/runs/47882772650) completed successfully on head commit `83ba2036f67a4e422c39b472dfa4e6d22b90ed01`.

- Foundation validation and release-safety checks: passed.
- TypeScript checks: passed.
- PostgreSQL 17 ephemeral service and versioned migrations: passed.
- PostgreSQL integration coverage for student consent grant/revocation, teacher approval, and admin access: passed.
- Unit and integration test suite: **64 passed, 0 failed, 0 skipped**.
- API and shared contracts build: passed.
- API smoke test: passed.

This verification is for the branch/PR test environment. No real Supabase production tenant or staging database was connected by this batch.

## Operational constraints

- Do not enable public onboarding until policy, jurisdiction, and child-safeguarding decisions are approved.
- Do not expose any feature route without an explicit access decorator and object-level checks.
- Do not create privileged admin records through user-controlled onboarding.
- Keep this PR Draft until the stacked PR chain and its design/security boundaries are reviewed; do not merge without explicit approval.
