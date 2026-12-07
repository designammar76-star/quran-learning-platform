# Messaging access foundation

Status: **IMPLEMENTED IN PR; CI verification pending**
Branch: \`feat/messaging-access-foundation\`
Base: \`feat/classroom-access-foundation\`

## Scope

This vertical slice uses the existing \`conversations\`, \`conversation_members\`, and \`messages\` tables. It does not introduce a new messaging data model.

Implemented API routes:

- \`GET /api/v1/conversations\` — lists the caller's currently accessible conversations.
- \`POST /api/v1/conversations/classrooms/:classroomId/open\` — idempotently creates or opens the class group conversation for its owner or an active student member.
- \`POST /api/v1/conversations/private/:userId/open\` — idempotently creates or opens a private conversation between an eligible student and their actively related teacher.
- \`GET /api/v1/conversations/:conversationId/messages\` — cursor-paginated message history.
- \`POST /api/v1/conversations/:conversationId/messages\` — sends plain text up to 4,000 characters.

## Authorization and safety rules

- The caller identity is resolved only from the verified Supabase subject and the internal PostgreSQL account.
- The service rechecks active account readiness, student consent, and teacher approval.
- A conversation membership row with \`left_at IS NULL\` is necessary but not sufficient.
- Group conversation access additionally requires an active classroom and either classroom ownership or active classroom membership.
- Private conversation access additionally requires the exact active teacher-student relationship, active classroom, current student membership, active student account, verified non-revoked guardian consent, and approved teacher profile.
- Student-to-student private conversations cannot be created or accessed.
- Message reads and writes apply the current source relationship predicate in PostgreSQL rather than trusting a conversation ID.
- Revoked consent, ended relationship, removed classroom membership, paused/closed classroom, or inactive account prevents subsequent access.
- Text is never written to audit logs. Conversation creation is audited without message content.
- Existing audio messages are represented as \`audio_unavailable\`; the response omits media asset IDs and storage keys.

## Deliberate boundaries

- This PR implements text messaging only.
- No audio upload endpoint, signed media URL, download, playback, or media storage integration was added.
- No message editing/deletion, read receipts, unread counts, WebSocket delivery, rate limiting, or moderation workflow was added.
- Recording purposes, access rules, scan process, retention periods, download rules, and deletion behavior remain open in project policy documents. The implementation does not invent retention periods or expose storage objects.
- The integration test calls the domain service against ephemeral PostgreSQL. HTTP-level API E2E, real Supabase, staging/production database, and Android device testing remain outstanding.
