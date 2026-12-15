-- Server-authorized live memorization assessment lifecycle.
-- Audio remains disabled; this migration records attempts and teacher decisions only.
ALTER TABLE memorization_attempts
  ADD COLUMN IF NOT EXISTS attempt_version INTEGER NOT NULL DEFAULT 1 CHECK (attempt_version > 0),
  ADD COLUMN IF NOT EXISTS idempotency_key UUID,
  ADD COLUMN IF NOT EXISTS teacher_feedback TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS memorization_attempts_student_idempotency_idx
  ON memorization_attempts (student_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS memorization_attempts_teacher_queue_idx
  ON memorization_attempts (teacher_id, submitted_at ASC, id)
  WHERE status = 'submitted' AND teacher_id IS NOT NULL;

CREATE OR REPLACE FUNCTION validate_memorization_attempt()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE actor_value UUID;
BEGIN
  actor_value := NULLIF(current_setting('app.actor_id', TRUE), '')::uuid;
  IF TG_OP = 'INSERT' THEN
    IF NEW.status <> 'submitted' OR NEW.reviewed_at IS NOT NULL OR NEW.teacher_feedback IS NOT NULL THEN
      RAISE EXCEPTION 'A memorization attempt must start as submitted and unreviewed.' USING ERRCODE='23514';
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM student_journey_progress p
      WHERE p.id = NEW.progress_id AND p.student_id = NEW.student_id
        AND p.status = 'in_progress'
    ) THEN
      RAISE EXCEPTION 'The attempt must belong to the student''s active journey stage.' USING ERRCODE='23514';
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM users t JOIN teacher_profiles tp ON tp.user_id=t.id
      JOIN teacher_student_relationships rel ON rel.teacher_id=t.id
      WHERE t.id=NEW.teacher_id AND t.role='teacher' AND t.status='active'
        AND tp.verification_status='approved' AND tp.verified_at IS NOT NULL
        AND rel.student_id=NEW.student_id AND rel.status='active'
    ) THEN
      RAISE EXCEPTION 'The assigned reviewer must be an active verified teacher in an active student relationship.' USING ERRCODE='23514';
    END IF;
    NEW.attempt_version := 1;
    RETURN NEW;
  END IF;

  IF NEW.progress_id IS DISTINCT FROM OLD.progress_id
     OR NEW.student_id IS DISTINCT FROM OLD.student_id
     OR NEW.teacher_id IS DISTINCT FROM OLD.teacher_id
     OR NEW.submitted_at IS DISTINCT FROM OLD.submitted_at
     OR NEW.idempotency_key IS DISTINCT FROM OLD.idempotency_key THEN
    RAISE EXCEPTION 'Memorization attempt ownership and submission identity are immutable.' USING ERRCODE='23514';
  END IF;

  IF NEW.status IS DISTINCT FROM OLD.status THEN
    IF OLD.status <> 'submitted' OR NEW.status NOT IN ('passed','needs_revision','rejected') THEN
      RAISE EXCEPTION 'Invalid memorization attempt status transition.' USING ERRCODE='23514';
    END IF;
    IF actor_value IS DISTINCT FROM OLD.teacher_id OR NOT EXISTS (
      SELECT 1 FROM users t JOIN teacher_profiles tp ON tp.user_id=t.id
      JOIN teacher_student_relationships rel ON rel.teacher_id=t.id AND rel.student_id=OLD.student_id AND rel.status='active'
      WHERE t.id=actor_value AND t.role='teacher' AND t.status='active'
        AND tp.verification_status='approved' AND tp.verified_at IS NOT NULL
    ) THEN
      RAISE EXCEPTION 'Only the assigned active verified teacher may assess this attempt.' USING ERRCODE='42501';
    END IF;
    NEW.reviewed_at := now();
    NEW.attempt_version := OLD.attempt_version + 1;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS memorization_attempt_validate_trigger ON memorization_attempts;
CREATE TRIGGER memorization_attempt_validate_trigger
BEFORE INSERT OR UPDATE ON memorization_attempts
FOR EACH ROW EXECUTE FUNCTION validate_memorization_attempt();

CREATE OR REPLACE FUNCTION validate_teacher_approved_journey_completion()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE actor_value UUID;
BEGIN
  IF NEW.status = 'completed' AND OLD.status IS DISTINCT FROM 'completed' THEN
    actor_value := NULLIF(current_setting('app.actor_id', TRUE), '')::uuid;
    IF NEW.approved_by_teacher_id IS NULL OR actor_value IS DISTINCT FROM NEW.approved_by_teacher_id
       OR NOT EXISTS (
         SELECT 1 FROM users t JOIN teacher_profiles tp ON tp.user_id=t.id
         JOIN teacher_student_relationships rel ON rel.teacher_id=t.id AND rel.student_id=NEW.student_id AND rel.status='active'
         WHERE t.id=actor_value AND t.role='teacher' AND t.status='active'
           AND tp.verification_status='approved' AND tp.verified_at IS NOT NULL
       )
       OR NOT EXISTS (
         SELECT 1 FROM memorization_attempts a
         WHERE a.progress_id=NEW.id AND a.status='passed' AND a.teacher_id=actor_value
       ) THEN
      RAISE EXCEPTION 'Journey completion requires a passed attempt approved by the assigned verified teacher.' USING ERRCODE='42501';
    END IF;
    NEW.completed_at := COALESCE(NEW.completed_at, now());
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS student_journey_teacher_approval_trigger ON student_journey_progress;
CREATE TRIGGER student_journey_teacher_approval_trigger
BEFORE UPDATE ON student_journey_progress
FOR EACH ROW EXECUTE FUNCTION validate_teacher_approved_journey_completion();
