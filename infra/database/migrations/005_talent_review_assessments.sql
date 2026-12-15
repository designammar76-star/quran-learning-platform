-- Manual teacher assessment records. No audio/media storage is introduced.
CREATE TABLE IF NOT EXISTS talent_review_assessments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id UUID NOT NULL REFERENCES talent_review_requests(id) ON DELETE RESTRICT,
  teacher_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  request_version INTEGER NOT NULL CHECK (request_version > 0),
  accuracy_score SMALLINT NOT NULL CHECK (accuracy_score BETWEEN 0 AND 100),
  clarity_score SMALLINT NOT NULL CHECK (clarity_score BETWEEN 0 AND 100),
  performance_score SMALLINT NOT NULL CHECK (performance_score BETWEEN 0 AND 100),
  etiquette_score SMALLINT NOT NULL CHECK (etiquette_score BETWEEN 0 AND 100),
  makharij_gate VARCHAR(8) NOT NULL CHECK (makharij_gate IN ('pass', 'fail')),
  tajweed_gate VARCHAR(8) NOT NULL CHECK (tajweed_gate IN ('pass', 'fail')),
  feedback TEXT NOT NULL CHECK (char_length(btrim(feedback)) BETWEEN 1 AND 2000),
  decision VARCHAR(32) NOT NULL CHECK (
    decision IN ('technically_approved', 'needs_resubmission', 'technically_rejected')
  ),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT talent_review_assessment_one_per_version UNIQUE (request_id, request_version),
  CONSTRAINT talent_review_approval_requires_gates CHECK (
    decision <> 'technically_approved'
    OR (makharij_gate = 'pass' AND tajweed_gate = 'pass')
  )
);

CREATE INDEX IF NOT EXISTS talent_review_assessments_teacher_history_idx
  ON talent_review_assessments (teacher_id, created_at DESC);

CREATE OR REPLACE FUNCTION validate_talent_review_assessment()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM talent_review_requests tr
    JOIN users u ON u.id = NEW.teacher_id
    JOIN teacher_profiles tp ON tp.user_id = u.id
    WHERE tr.id = NEW.request_id
      AND tr.status = 'assigned'
      AND tr.assigned_teacher_id = NEW.teacher_id
      AND tr.version = NEW.request_version
      AND u.role = 'teacher'
      AND u.status = 'active'
      AND tp.verification_status = 'approved'
      AND tp.verified_at IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'Assessment teacher must be the active verified assignee of the current request version.'
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS talent_review_assessment_validate_trigger ON talent_review_assessments;
CREATE TRIGGER talent_review_assessment_validate_trigger
BEFORE INSERT ON talent_review_assessments
FOR EACH ROW EXECUTE FUNCTION validate_talent_review_assessment();

CREATE OR REPLACE FUNCTION prevent_talent_review_assessment_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'Talent review assessments are append-only.'
    USING ERRCODE = '55000';
END;
$$;

DROP TRIGGER IF EXISTS talent_review_assessment_immutable_trigger ON talent_review_assessments;
CREATE TRIGGER talent_review_assessment_immutable_trigger
BEFORE UPDATE OR DELETE ON talent_review_assessments
FOR EACH ROW EXECUTE FUNCTION prevent_talent_review_assessment_mutation();
