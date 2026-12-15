-- Private audio metadata only. Actual objects live in a private S3-compatible bucket.
-- No guardian approval is required to create an upload intent.
CREATE TABLE IF NOT EXISTS recitation_audio_assets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  assigned_teacher_id UUID REFERENCES users(id) ON DELETE RESTRICT,
  purpose VARCHAR(24) NOT NULL CHECK (purpose IN ('memorization','talent_review')),
  object_key TEXT NOT NULL UNIQUE,
  mime_type VARCHAR(32) NOT NULL CHECK (mime_type IN ('audio/mpeg','audio/mp4','audio/wav','audio/webm','audio/aac')),
  size_bytes BIGINT NOT NULL CHECK (size_bytes BETWEEN 1024 AND 26214400),
  duration_seconds NUMERIC(8,2),
  status VARCHAR(24) NOT NULL DEFAULT 'upload_pending' CHECK (status IN ('upload_pending','ready','rejected','deletion_pending','deleted')),
  progress_id UUID REFERENCES student_journey_progress(id) ON DELETE RESTRICT,
  memorization_attempt_id UUID REFERENCES memorization_attempts(id) ON DELETE RESTRICT,
  talent_review_request_id UUID REFERENCES talent_review_requests(id) ON DELETE RESTRICT,
  upload_expires_at TIMESTAMPTZ NOT NULL,
  retention_expires_at TIMESTAMPTZ NOT NULL,
  uploaded_at TIMESTAMPTZ,
  verified_at TIMESTAMPTZ,
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT recitation_audio_context_check CHECK (
    (purpose='memorization' AND progress_id IS NOT NULL AND talent_review_request_id IS NULL)
    OR (purpose='talent_review' AND talent_review_request_id IS NOT NULL AND progress_id IS NULL)
  ),
  CONSTRAINT recitation_audio_duration_check CHECK (duration_seconds IS NULL OR duration_seconds BETWEEN 0.5 AND 1800),
  CONSTRAINT recitation_audio_state_check CHECK (
    (status='ready' AND uploaded_at IS NOT NULL AND verified_at IS NOT NULL AND duration_seconds IS NOT NULL AND deleted_at IS NULL)
    OR (status='deleted' AND deleted_at IS NOT NULL)
    OR (status IN ('upload_pending','rejected','deletion_pending') AND deleted_at IS NULL)
  )
);
CREATE INDEX IF NOT EXISTS recitation_audio_student_history_idx
  ON recitation_audio_assets(student_id,created_at DESC);
CREATE INDEX IF NOT EXISTS recitation_audio_retention_idx
  ON recitation_audio_assets(retention_expires_at ASC)
  WHERE status IN ('ready','rejected','upload_pending','deletion_pending');
CREATE INDEX IF NOT EXISTS recitation_audio_teacher_access_idx
  ON recitation_audio_assets(assigned_teacher_id,student_id,status)
  WHERE status='ready';

CREATE TABLE IF NOT EXISTS recitation_audio_access_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  asset_id UUID NOT NULL REFERENCES recitation_audio_assets(id) ON DELETE RESTRICT,
  actor_user_id UUID,
  event_type VARCHAR(40) NOT NULL CHECK (event_type IN (
    'upload_intent_created','upload_verified','upload_rejected',
    'playback_url_issued','deletion_requested','deleted_by_owner','retention_purge'
  )),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(metadata)='object'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS recitation_audio_access_history_idx
  ON recitation_audio_access_events(asset_id,created_at ASC);
CREATE INDEX IF NOT EXISTS recitation_audio_access_actor_idx
  ON recitation_audio_access_events(actor_user_id,created_at DESC);

CREATE OR REPLACE FUNCTION prevent_recitation_audio_audit_mutation()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP='DELETE' AND current_setting('app.audio_audit_retention_purge',TRUE)='true' THEN RETURN OLD; END IF;
  RAISE EXCEPTION 'Recitation audio access events are immutable outside the retention worker.' USING ERRCODE='42501';
END;
$$;
DROP TRIGGER IF EXISTS recitation_audio_audit_immutable_trigger ON recitation_audio_access_events;
CREATE TRIGGER recitation_audio_audit_immutable_trigger
BEFORE UPDATE OR DELETE ON recitation_audio_access_events
FOR EACH ROW EXECUTE FUNCTION prevent_recitation_audio_audit_mutation();
