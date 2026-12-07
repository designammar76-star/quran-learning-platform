# Classroom access foundation

Status: **CI VERIFIED — GitHub Actions successful**
Branch: \`feat/classroom-access-foundation\`
Base: \`feat/platform-authorization-guard\`

## Scope

This vertical slice implements the classroom and teacher-student membership boundary against the existing PostgreSQL schema. It does not introduce a parallel classroom model.

Implemented API routes:

- \`POST /api/v1/classrooms\` — an approved teacher creates a group or individual classroom.
- \`GET /api/v1/classrooms\` — returns only classrooms owned by the teacher or actively joined by the student; uses bounded cursor pagination.
- \`GET /api/v1/classrooms/:classroomId\` — returns details only to the owner or an active student member.
- \`POST /api/v1/classrooms/:classroomId/join-requests\` — a ready student requests membership; repeated pending requests are idempotent.
- \`GET /api/v1/classrooms/:classroomId/join-requests\` — only the classroom owner can see eligible pending requests.
- \`POST /api/v1/classrooms/:classroomId/members/:userId/approve\` — the owner approves a pending student request and creates the corresponding active teacher-student relationship.
- \`DELETE /api/v1/classrooms/:classroomId/members/:userId\` — the owner removes a pending or active membership and ends the relationship for that classroom.

## Authorization and integrity rules

- The caller is resolved exclusively from the Supabase subject verified by the global authentication guard. A user ID, role, or owner ID from the request body is never trusted.
- The service rechecks active account state and role-specific readiness directly in PostgreSQL. Write operations lock the acting account row and classroom row where needed.
- Every classroom read includes an owner or active-membership predicate in the SQL statement. Non-owner access returns the same not-found response to avoid classroom enumeration.
- Students can request membership only while the classroom is active and their account, profile, and verified non-revoked guardian consent remain valid.
- Owners can approve only a pending membership in a classroom they own; the target must still be an active student with verified, non-revoked guardian consent.
- Group classrooms can accept multiple students. Individual classrooms permit only one pending or active student at a time; classroom-row locking serializes requests and approvals.
- Removing a membership revokes classroom access on the next query and ends the associated classroom-scoped teacher-student relationship.
- Creation, join request, approval, and removal are recorded in the existing audit log table.
- Database indexes support the owner, classroom membership, and active relationship access paths.

## Deliberate boundaries

- No guardian consent collection or legal verification process was invented. The service consumes only an already verified and non-revoked consent record.
- No teacher onboarding, document review, or approval process was introduced. Only an already approved teacher can manage classrooms.
- Membership approval is not a substitute for a child-safety policy or human teacher verification.
- Messaging, conversation membership, tasks, assessment attempts, file access, and object-level authorization for those features remain unimplemented.
- CI verification is recorded on code commit `85f0537fc0a0ce8633174ef38363036fd2d513c4`: [GitHub Actions run 47887909860](https://github.com/designammar76-star/quran-learning-platform/actions/runs/47887909860) succeeded; PostgreSQL 17 migrations, regression/integration tests (**65 passed, 0 failed, 0 skipped**), API/contracts build, and API smoke test all passed.
- Tests invoke the classroom domain service against ephemeral PostgreSQL. A real Supabase tenant, production/staging database, HTTP-level classroom E2E, and Android E2E have not been connected or tested.
