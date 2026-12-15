-- Query paths for future account review and safeguarding workflows.
-- Existing account and consent data is not modified by this migration.

CREATE INDEX IF NOT EXISTS users_role_status_created_idx
  ON users (role, status, created_at DESC);

CREATE INDEX IF NOT EXISTS teacher_profiles_verification_queue_idx
  ON teacher_profiles (verification_status, created_at ASC)
  WHERE verification_status IN ('submitted', 'under_review');

CREATE INDEX IF NOT EXISTS guardian_consents_pending_queue_idx
  ON guardian_consents (created_at ASC)
  WHERE consent_status = 'pending' AND revoked_at IS NULL;
