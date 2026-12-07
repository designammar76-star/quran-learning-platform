# Platform authorization guard

Status: IMPLEMENTED — CI verification pending
Branch: feat/platform-authorization-guard
Base: feat/account-onboarding-lifecycle

## Objective

Enforce an explicit, fail-closed platform access policy after Supabase has authenticated the external identity. This closes the gap between the existing account-readiness calculation and actual feature-route authorization.

## Implemented

- Added PlatformAccessGuard as a second global guard after SupabaseAuthGuard.
- Public routes still require an explicit Public marker.
- Every other route must declare a policy. Missing policy returns 403 PLATFORM_ACCESS_POLICY_MISSING.
- AllowSupabaseIdentity is restricted to identity/setup/readiness routes such as POST /onboarding and GET /me. It does not bypass Supabase authentication.
- RequirePlatformRoles(...roles) declares the permitted internal platform roles.
- Role-protected routes require an internally linked, active account.
- Student routes require a student profile plus a verified guardian consent with a non-null verification timestamp and no revocation timestamp.
- Teacher routes require a teacher profile with verification_status = approved and non-null verified_at.
- Admin routes require an active internal admin account. No admin self-provisioning route was added.
- The guard reads PostgreSQL on every request. This favors immediate enforcement of account suspension, consent revocation, or teacher verification changes over a potentially stale authorization cache.
- GET /me readiness calculation now uses the same verified-and-not-revoked consent predicate as the guard.

## Explicit non-goals

- No legal guardian identity-check or consent-capture workflow was invented; the project policy documents still leave jurisdiction and verification method open.
- No teacher-document collection/review workflow was added. The current guard only checks the approved state.
- The guard provides coarse account/role readiness, not object-level authorization.
- Every feature must still check the subject's ownership, classroom membership, teacher-student relationship, conversation membership, or task/attempt relationship inside its own service/repository. A matching role alone never proves access to an object.

## Verification

- Unit tests cover public bypass, missing policy, identity-only policy, missing Supabase subject, unlinked account, role mismatch, pending/suspended/closed states, incomplete profile, missing consent, unverified teacher, valid student/teacher/admin, and database failure.
- PostgreSQL integration tests create isolated student/teacher/admin fixtures and verify consent grant/revocation and teacher approval against the real query.
- CI runs the existing baseline plus PostgreSQL migration/replay, all tests, build, and API smoke tests on the stacked PR.

## Operational constraints

- Do not enable public onboarding until the policy/country and child-safeguarding decisions are approved.
- Do not expose any feature route without an explicit access decorator and object-level checks.
- Do not create privileged admin records through user-controlled onboarding.
