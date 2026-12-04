-- PostgreSQL foundation schema. Review and version migrations before production use.
CREATE EXTENSION IF NOT EXISTS pgcrypto;

DO $$ BEGIN
  CREATE TYPE user_role AS ENUM ('student', 'teacher', 'admin');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  CREATE TYPE account_status AS ENUM ('pending', 'active', 'suspended', 'closed');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  CREATE TYPE classroom_type AS ENUM ('group', 'individual');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  CREATE TYPE membership_status AS ENUM ('pending', 'active', 'rejected', 'removed');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  CREATE TYPE conversation_type AS ENUM ('classroom_group', 'teacher_student_private');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  CREATE TYPE journey_status AS ENUM ('locked', 'available', 'in_progress', 'submitted', 'needs_revision', 'passed_pending_approval', 'completed');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  role user_role NOT NULL,
  status account_status NOT NULL DEFAULT 'pending',
  display_name VARCHAR(120) NOT NULL,
  email_normalized VARCHAR(254),
  auth_provider VARCHAR(40),
  auth_subject VARCHAR(255),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT users_auth_subject_unique UNIQUE (auth_provider, auth_subject)
);
CREATE UNIQUE INDEX IF NOT EXISTS users_email_unique_idx ON users(email_normalized) WHERE email_normalized IS NOT NULL;

CREATE TABLE IF NOT EXISTS student_profiles (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  age_band VARCHAR(20) NOT NULL CHECK (age_band IN ('6-9','10-13','14-18')),
  theme_key VARCHAR(30) NOT NULL DEFAULT 'default',
  learning_preferences JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS teacher_profiles (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  verification_status VARCHAR(30) NOT NULL DEFAULT 'submitted',
  verified_at TIMESTAMPTZ,
  verification_notes_private TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT teacher_verification_status_check CHECK (verification_status IN ('draft','submitted','under_review','approved','rejected','suspended','revoked'))
);

CREATE TABLE IF NOT EXISTS guardian_consents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  policy_version VARCHAR(40) NOT NULL,
  consent_method VARCHAR(40) NOT NULL,
  consent_status VARCHAR(20) NOT NULL,
  evidence_reference TEXT,
  verified_by_user_id UUID REFERENCES users(id),
  verified_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT guardian_consent_status_check CHECK (consent_status IN ('pending','verified','rejected','revoked'))
);
CREATE INDEX IF NOT EXISTS guardian_consents_student_idx ON guardian_consents(student_id, created_at DESC);

CREATE TABLE IF NOT EXISTS classrooms (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_teacher_id UUID NOT NULL REFERENCES users(id),
  type classroom_type NOT NULL,
  title VARCHAR(120) NOT NULL,
  description VARCHAR(500),
  status VARCHAR(20) NOT NULL DEFAULT 'active',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT classroom_status_check CHECK (status IN ('active','paused','closed'))
);
CREATE INDEX IF NOT EXISTS classrooms_owner_idx ON classrooms(owner_teacher_id, status);

CREATE TABLE IF NOT EXISTS teacher_student_relationships (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  teacher_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  classroom_id UUID REFERENCES classrooms(id) ON DELETE SET NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'active',
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ended_at TIMESTAMPTZ,
  CONSTRAINT teacher_student_not_same_user CHECK (student_id <> teacher_id),
  CONSTRAINT teacher_student_status_check CHECK (status IN ('active','paused','ended'))
);
CREATE INDEX IF NOT EXISTS teacher_student_relationships_student_idx ON teacher_student_relationships(student_id, status);
CREATE INDEX IF NOT EXISTS teacher_student_relationships_teacher_idx ON teacher_student_relationships(teacher_id, status);


CREATE TABLE IF NOT EXISTS classroom_memberships (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  classroom_id UUID NOT NULL REFERENCES classrooms(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status membership_status NOT NULL DEFAULT 'pending',
  joined_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (classroom_id, user_id)
);
CREATE INDEX IF NOT EXISTS classroom_memberships_user_idx ON classroom_memberships(user_id, status);

CREATE TABLE IF NOT EXISTS conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  type conversation_type NOT NULL,
  classroom_id UUID REFERENCES classrooms(id) ON DELETE CASCADE,
  student_id UUID REFERENCES users(id),
  teacher_id UUID REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT conversation_context_check CHECK (
    (type = 'classroom_group' AND classroom_id IS NOT NULL AND student_id IS NULL AND teacher_id IS NULL)
    OR
    (type = 'teacher_student_private' AND classroom_id IS NULL AND student_id IS NOT NULL AND teacher_id IS NOT NULL AND student_id <> teacher_id)
  )
);
CREATE UNIQUE INDEX IF NOT EXISTS conversation_group_unique_idx ON conversations(classroom_id) WHERE type = 'classroom_group';
CREATE UNIQUE INDEX IF NOT EXISTS conversation_private_pair_unique_idx ON conversations(student_id, teacher_id) WHERE type = 'teacher_student_private';

CREATE TABLE IF NOT EXISTS conversation_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  joined_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  left_at TIMESTAMPTZ,
  UNIQUE (conversation_id, user_id)
);
CREATE INDEX IF NOT EXISTS conversation_members_user_idx ON conversation_members(user_id, conversation_id);

CREATE TABLE IF NOT EXISTS media_assets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id UUID NOT NULL REFERENCES users(id),
  object_key TEXT NOT NULL UNIQUE,
  mime_type VARCHAR(100) NOT NULL,
  byte_size BIGINT NOT NULL CHECK (byte_size > 0),
  duration_seconds INTEGER,
  scan_status VARCHAR(20) NOT NULL DEFAULT 'pending',
  retention_class VARCHAR(40) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ,
  CONSTRAINT media_duration_check CHECK (duration_seconds IS NULL OR duration_seconds BETWEEN 1 AND 900),
  CONSTRAINT media_scan_status_check CHECK (scan_status IN ('pending','clean','rejected','failed'))
);

CREATE TABLE IF NOT EXISTS messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  sender_id UUID NOT NULL REFERENCES users(id),
  body TEXT,
  media_asset_id UUID REFERENCES media_assets(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ,
  CONSTRAINT message_has_content CHECK (NULLIF(BTRIM(body), '') IS NOT NULL OR media_asset_id IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS messages_conversation_created_idx ON messages(conversation_id, created_at DESC);

CREATE TABLE IF NOT EXISTS quran_surahs (
  number SMALLINT PRIMARY KEY CHECK (number BETWEEN 1 AND 114),
  arabic_name VARCHAR(80) NOT NULL,
  verse_count SMALLINT NOT NULL CHECK (verse_count > 0),
  source_version VARCHAR(80) NOT NULL,
  verified_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS journey_stages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  stage_number SMALLINT NOT NULL UNIQUE CHECK (stage_number BETWEEN 1 AND 114),
  surah_number SMALLINT NOT NULL REFERENCES quran_surahs(number),
  is_active BOOLEAN NOT NULL DEFAULT true,
  UNIQUE (surah_number)
);

CREATE TABLE IF NOT EXISTS student_journey_progress (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  stage_id UUID NOT NULL REFERENCES journey_stages(id),
  status journey_status NOT NULL DEFAULT 'locked',
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  approved_by_teacher_id UUID REFERENCES users(id),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (student_id, stage_id)
);
CREATE INDEX IF NOT EXISTS journey_progress_student_idx ON student_journey_progress(student_id, status);

CREATE TABLE IF NOT EXISTS memorization_attempts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  progress_id UUID NOT NULL REFERENCES student_journey_progress(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES users(id),
  teacher_id UUID REFERENCES users(id),
  media_asset_id UUID REFERENCES media_assets(id),
  status VARCHAR(30) NOT NULL DEFAULT 'submitted',
  score JSONB,
  teacher_feedback TEXT,
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  reviewed_at TIMESTAMPTZ,
  CONSTRAINT attempt_status_check CHECK (status IN ('submitted','passed','needs_revision','rejected'))
);
CREATE INDEX IF NOT EXISTS memorization_attempts_progress_idx ON memorization_attempts(progress_id, submitted_at DESC);

CREATE TABLE IF NOT EXISTS tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  classroom_id UUID NOT NULL REFERENCES classrooms(id) ON DELETE CASCADE,
  created_by_teacher_id UUID NOT NULL REFERENCES users(id),
  title VARCHAR(160) NOT NULL,
  instructions TEXT NOT NULL,
  task_type VARCHAR(30) NOT NULL,
  due_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS task_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id UUID NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status VARCHAR(30) NOT NULL DEFAULT 'assigned',
  submitted_at TIMESTAMPTZ,
  reviewed_at TIMESTAMPTZ,
  UNIQUE (task_id, student_id)
);

CREATE TABLE IF NOT EXISTS moderation_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id UUID NOT NULL REFERENCES users(id),
  target_type VARCHAR(30) NOT NULL,
  target_id UUID NOT NULL,
  reason_code VARCHAR(40) NOT NULL,
  description TEXT,
  status VARCHAR(30) NOT NULL DEFAULT 'new',
  assigned_to UUID REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID REFERENCES users(id),
  action VARCHAR(100) NOT NULL,
  target_type VARCHAR(60) NOT NULL,
  target_id UUID,
  request_id VARCHAR(100),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS audit_logs_target_idx ON audit_logs(target_type, target_id, created_at DESC);
