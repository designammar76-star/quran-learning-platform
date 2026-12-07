# Task assignment and assessment access foundation

Status: **CI VERIFIED — GitHub Actions successful**
Branch: `feat/task-assignment-access-foundation`
Base: `feat/messaging-access-foundation`

## Scope delivered

This vertical slice activates the existing `tasks`, `task_assignments`, and `memorization_attempts` data model. It does not create a parallel classroom, user, or journey model.

Task API routes:

- `POST /api/v1/classrooms/:classroomId/tasks` — approved classroom owner creates a task and assigns it to all eligible active members or an explicit subset.
- `GET /api/v1/tasks` — teacher sees their own classroom tasks; student sees only assigned tasks in currently active classrooms.
- `GET /api/v1/tasks/:taskId` — owner or assigned active student reads the task.
- `POST /api/v1/tasks/:taskId/submissions` — assigned student submits text.
- `GET /api/v1/tasks/:taskId/submissions` — eligible owner teacher reads submissions.
- `POST /api/v1/tasks/:taskId/submissions/:submissionId/review` — eligible owner teacher reviews a submitted attempt.

Assessment route:

- `GET /api/v1/assessments/progress/:progressId/attempts` — student reads their own attempts; teacher reads only while an active classroom-scoped teacher-student relationship and active student membership exist.

## Authorization and state rules

- Actor identity is resolved from the verified Supabase subject and internal PostgreSQL account. Request-supplied role, owner, reviewer, student, or status values are not trusted.
- Task creation requires an active classroom owned by the approved teacher. Assignments target only active students with a profile, active membership, and verified non-revoked guardian consent.
- Students can read and submit only their own assignments while the classroom and membership remain active and consent remains verified.
- Teacher submission reads and reviews require the exact classroom owner and a current classroom-scoped active relationship to the student.
- Task submissions are immutable history rows. A new attempt is accepted only for an assigned task or after the previous attempt was marked `needs_revision`; passed and rejected assignments are final.
- Review outcomes are server-controlled: `passed`, `needs_revision`, or `rejected`. Feedback is required for revision/rejection. Scores are not accepted because no approved scoring rubric is defined.
- Audit events record task creation, submission, and review metadata only. Submission text and teacher feedback are excluded from audit logs.
- Memorization-attempt reads re-check student ownership or the teacher's current active classroom relationship. Media object IDs and storage keys are never returned.

## Deliberate boundaries

- Task creation currently supports text-based `reading` and `review` task types only.
- No audio/video upload, signed URL, playback, download, media scanning, or retention behavior was added. Recording policy remains unresolved.
- Memorization attempts are read-only in this slice. Creating or reviewing a recitation attempt requires the recording policy and an approved educational scoring rubric.
- This change does not mark memorization stages completed, alter stage progression, or unlock the next stage. Those transitions require a separate journey-state implementation.
- Notifications, scheduling, rate limits, moderation workflow, HTTP E2E, real Supabase, production/staging database, and Android device verification remain outside this slice.

## Verification

GitHub Actions run [47896540382](https://github.com/designammar76-star/quran-learning-platform/actions/runs/47896540382) completed successfully on code commit `ed3c2853c0c8fdb7f711fa802df8536aa1e345ac`.

- Foundation validation, release-safety checks, and TypeScript: passed.
- PostgreSQL 17 migration sequence through `005_task_submission_history.sql`: passed.
- Regression and integration tests: **67 passed, 0 failed, 0 skipped**.
- API and shared contracts build: passed.
- API smoke test: passed.

The PostgreSQL integration test runs against an ephemeral CI database. This is not production/staging or real-Supabase verification; HTTP E2E and Android device testing remain outstanding.
