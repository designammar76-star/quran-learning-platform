# Private recitation audio storage

## Provider decision

Hifzroom uses Supabase Auth for identity and a NestJS API plus PostgreSQL for platform authorization. Audio objects use a private S3-compatible bucket (Cloudflare R2 is the preferred deployment target; AWS S3 or MinIO can be used without changing the service contract).

This is preferable to Supabase signed-upload URLs for this child-facing use case because the application can set a five-minute upload URL and a one-minute playback URL. Supabase signed upload URLs currently have a two-hour lifetime and cannot be revoked individually. The API, not the mobile client, decides who receives an upload or playback URL.

## Required infrastructure

1. Create a dedicated bucket named for the deployment, for example `hifzroom-recitation-private`.
2. Keep public access and public bucket URLs disabled. Do not enable anonymous object reads.
3. Create an access key scoped to this bucket only, with object read/write/delete permissions; do not grant account administration or bucket listing unless operationally required.
4. Configure the API environment variables from `apps/api/.env.example`:
   - `AUDIO_STORAGE_ENDPOINT`
   - `AUDIO_STORAGE_REGION=auto` for Cloudflare R2 (use the provider region for AWS)
   - `AUDIO_STORAGE_BUCKET`
   - `AUDIO_STORAGE_ACCESS_KEY_ID`
   - `AUDIO_STORAGE_SECRET_ACCESS_KEY`
   - `AUDIO_RETENTION_DAYS` (recording-object/metadata retention; explicitly approved)\n   - `AUDIO_AUDIT_RETENTION_DAYS` (access-audit retention; explicitly approved separately)
   - `AUDIO_UPLOADS_ENABLED=true` only after the validation and deployment checklist below is complete.
5. Install FFmpeg/FFprobe in the API runtime and configure `AUDIO_FFPROBE_PATH` if the binary is not on PATH.
6. Keep all secrets in the deployment secret manager. Never place storage credentials in mobile configuration, repository files, or GitHub artifacts.

## API lifecycle and controls

- Student upload intent: the API validates active student identity, profile, purpose, stage/request ownership, teacher relationship where relevant, MIME allowlist, and declared byte size.
- The API signs a PUT URL for five minutes and binds the exact content length, content type, and opaque recording ID metadata.
- Completion: the API checks object size/type/metadata, file signature, then decodes the file through FFprobe. It requires exactly one audio stream, an allowed codec, and a duration between 0.5 seconds and the configured maximum (600 seconds by default).
- Playback: the API re-checks owner or assigned-teacher authorization and issues a private GET URL valid for 60 seconds. The mobile API wrapper is ready, but the teacher UI deliberately does not open signed URLs in an external browser; an in-app audio player must be integrated before playback is enabled in the client.
- Deletion: the database first records `deletion_pending`; the object is deleted; then the asset is marked deleted. Failed deletion remains retryable.
- Retention: each asset receives an expiry derived from the explicit `AUDIO_RETENTION_DAYS`. A six-hour worker interval is the default; PostgreSQL advisory transaction locking prevents concurrent cleanup across API replicas.
- Audit: upload intent, verification/rejection, playback URL issuance, owner deletion, and retention purge events are append-only.
- No public URLs are stored or returned. No guardian approval is requested for the audio-upload action. Existing student account activation/profile requirements remain in force.

## Safety gates before enabling

The feature must remain disabled until all of these are true:

- Private bucket and bucket-scoped credentials are deployed.
- FFmpeg/FFprobe is installed in the exact production API image and verified by a deployment smoke test.
- Retention duration and deletion obligations are approved for the jurisdictions in which children use the app.
- Storage backup/versioning and lifecycle settings do not retain deleted child audio beyond the approved policy.
- A real student/assigned-teacher test confirms owner isolation, teacher assignment checks, short URL expiry, deletion, and audit history.
- Operational alerts exist for repeated upload validation failures and retention cleanup failures.

The current source implements the API, signed URL logic, validation, audit trail, deletion retry, and scheduled retention worker. The repository does not contain cloud credentials and cannot provision the real R2/S3 bucket from CI. CI uses Adobe S3Mock to exercise the S3-compatible object lifecycle. Since S3Mock accepts pre-signed URLs without validating their signatures, the integration test independently recomputes and verifies the AWS SigV4 signatures for upload and playback URLs. A staging R2/S3 smoke test is still required to verify provider-specific behavior. Therefore `AUDIO_UPLOADS_ENABLED` intentionally remains `false`. Signature and FFprobe validation are not a malware scanner; do not claim antivirus scanning unless a separate scanner is deployed and wired into the completion gate.
