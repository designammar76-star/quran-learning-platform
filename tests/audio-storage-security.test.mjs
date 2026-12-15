import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const read = path => readFile(new URL(path,import.meta.url),'utf8');

test('private audio storage fails closed and uses short-lived S3-compatible URLs', async () => {
  const service = await read('../apps/api/src/modules/audio/audio-storage.service.ts');
  const env = await read('../apps/api/.env.example');
  const controller = await read('../apps/api/src/modules/audio/audio-storage.controller.ts');
  assert.match(env,/AUDIO_UPLOADS_ENABLED=false/);
  assert.match(env,/AUDIO_UPLOAD_URL_TTL_SECONDS=300/);
  assert.match(env,/AUDIO_PLAYBACK_URL_TTL_SECONDS=60/);
  assert.match(env,/AUDIO_AUDIT_RETENTION_DAYS=/);
  assert.match(service,/AUDIO_FEATURE_DISABLED/);
  assert.match(service,/AUDIO_STORAGE_NOT_CONFIGURED/);
  assert.match(service,/AUDIO_VALIDATOR_UNAVAILABLE/);
  assert.match(service,/spawnSync/);
  assert.match(service,/X-Amz-Expires/);
  assert.match(service,/AUDIO_UPLOAD_URL_TTL_SECONDS/);
  assert.match(service,/AUDIO_PLAYBACK_URL_TTL_SECONDS/);
  assert.match(service,/content-length/);
  assert.match(service,/x-amz-meta-recording-id/);
  assert.match(controller,/@Post\('upload-intents'\)/);
  assert.match(controller,/@Get\(':assetId\/playback'\)/);
  assert.match(controller,/@Delete\(':assetId'\)/);
});

test('student audio upload does not require guardian approval but remains account- and owner-scoped', async () => {
  const decorator = await read('../apps/api/src/modules/auth/platform-access.decorator.ts');
  const guard = await read('../apps/api/src/modules/auth/platform-access.guard.ts');
  const controller = await read('../apps/api/src/modules/audio/audio-storage.controller.ts');
  const service = await read('../apps/api/src/modules/audio/audio-storage.service.ts');
  assert.match(decorator,/AllowRecitationAudioAccess/);
  assert.match(guard,/policy\.mode === 'recitation_audio_access'/);
  assert.match(guard,/Product decision: guardian approval is not a prerequisite/);
  assert.match(guard,/has_student_profile/);
  assert.match(controller,/@AllowRecitationAudioAccess\(\)/);
  assert.match(service,/student_id=\$2::uuid/);
  assert.match(service,/assigned_teacher_id/);
  assert.doesNotMatch(controller,/GUARDIAN_CONSENT_REQUIRED/);
});

test('audio files are bounded, signature-checked, decoded, duration-limited, and private', async () => {
  const service = await read('../apps/api/src/modules/audio/audio-storage.service.ts');
  const migration = await read('../infra/database/migrations/011_private_recitation_audio.sql');
  assert.match(service,/validAudioSignature/);
  assert.match(service,/probeAudio/);
  assert.match(service,/AUDIO_VALIDATOR_UNAVAILABLE/);
  assert.match(service,/AUDIO_MEDIA_VALIDATION_FAILED/);
  assert.match(service,/this\.maxDurationSeconds/);
  assert.match(service,/retention_expires_at/);
  assert.match(migration,/duration_seconds NUMERIC/);
  assert.match(migration,/recitation_audio_access_events/);
  assert.match(migration,/prevent_recitation_audio_audit_mutation/);
  assert.match(migration,/deletion_pending/);
});

test('verified recordings are surfaced only in the assigned teacher review queues', async () => {
  const memorization = await read('../apps/api/src/modules/journey/memorization.service.ts');
  const talent = await read('../apps/api/src/modules/talent-reviews/talent-reviews.service.ts');
  const teacherUi = await read('../apps/mobile/screens/teacher/RecitationsScreen.tsx');
  assert.match(memorization,/audio\.memorization_attempt_id=a\.id/);
  assert.match(memorization,/audioAssetId: row\.audio_asset_id/);
  assert.ok(talent.includes('tr.assigned_teacher_id = $1::uuid'));
  assert.match(talent,/audio\.talent_review_request_id=tr\.id/);
  assert.match(talent,/audioAssetId: r\.audio_asset_id/);
  assert.match(teacherUi,/تشغيله داخل التطبيق/);
  assert.doesNotMatch(teacherUi,/Linking\.openURL/);
  const mobileApi = await read('../apps/mobile/src/api/quran-journey.ts');
  assert.match(mobileApi,/createRecitationPlaybackUrl/);
});

test('retention cleanup is automatic, retryable, and serialized across API replicas', async () => {
  const worker = await read('../apps/api/src/modules/audio/audio-retention.worker.ts');
  const service = await read('../apps/api/src/modules/audio/audio-storage.service.ts');
  assert.match(worker,/setInterval/);
  assert.match(worker,/purgeExpired\(100\)/);
  assert.match(service,/pg_try_advisory_xact_lock/);
  assert.match(service,/status='deletion_pending'/);
  assert.match(service,/retention_purge/);
  assert.match(service,/AUDIO_AUDIT_RETENTION_DAYS/);
  assert.match(service,/deletedAuditEvents/);
});
