# Account onboarding and database migrations

Status: **IMPLEMENTED — CI verification pending**
Branch: \`feat/account-onboarding-lifecycle\`
Base: \`feat/platform-account-linking\`

## Objective

Add a controlled first server-side account-provisioning step and a repeatable PostgreSQL migration runner without changing the existing Supabase identity boundary or enabling public onboarding by default.

## Implemented

- Added a PostgreSQL migration runner at \`apps/api/scripts/migrate.mjs\`.
- The runner applies the existing canonical \`infra/database/001_initial_schema.sql\` first, then ordered SQL files from \`infra/database/migrations/\`.
- Each migration is tracked in \`schema_migrations\` with a SHA-256 checksum and timestamp.
- A PostgreSQL advisory lock serializes concurrent migration runners.
- Every migration and its ledger insert are committed in one transaction. Re-running an unchanged migration skips it; changing an already-applied migration checksum stops execution.
- Added \`npm run db:migrate\`; no new runtime dependency or ORM was added.
- Added account provisioning at authenticated \`POST /api/v1/onboarding\`.
- The global Supabase guard supplies the only accepted identity subject. Client-supplied IDs, provider subjects, email addresses, and privileged roles are not accepted.
- Only the student and teacher onboarding intents are accepted. Admin creation remains an administrative operation outside this endpoint.
- Student accounts require an age band; teacher profiles start at \`draft\`.
- All newly provisioned internal users start as \`pending\`.
- Repeated requests for the same identity and role are idempotent. A request to change the role of an already-linked identity returns \`409 ACCOUNT_ROLE_CONFLICT\`.
- Account, profile, and audit-log inserts share one database transaction.
- No guardian consent is created or inferred. No teacher is submitted, verified, approved, or activated automatically.
- \`ACCOUNT_ONBOARDING_ENABLED\` defaults to \`false\`; production/public onboarding remains closed pending country, consent, safeguarding, and teacher-verification decisions.

## Data and compatibility

- The existing initial schema remains the baseline source; it was not copied into a competing schema file.
- The first migration adds indexes only and does not rewrite existing user data.
- The migration runner can adopt a database that already has the idempotent baseline schema by applying the baseline file and recording its checksum. This must first be tested against a non-production copy of any existing database.
- Applied migration files are immutable. Future schema changes must use a new numbered migration.
- The journey-stage seed still depends on an approved Quran-surah metadata source and is intentionally not run by the schema migration command.

## Verification plan

- Unit tests cover the onboarding feature flag, pending-only account creation, student/teacher profile separation, idempotent retries, role-change rejection, and required/forbidden age-band input.
- PostgreSQL integration tests run only when \`RUN_DATABASE_INTEGRATION_TESTS=true\` and the target database name contains \`test\`.
- CI provisions an ephemeral PostgreSQL service, runs migrations twice, and tests a real transaction and stored records.
- Live Supabase tokens, an actual staging database, guardian verification, teacher review, and feature-level RBAC remain outside this batch.

## Acceptance boundaries

This batch creates an internal pending record for an already-authenticated Supabase identity. It does not implement Supabase self-registration, parent identity verification, legal consent, teacher document review, activation, or student/teacher feature access. Those remain separate required work.
