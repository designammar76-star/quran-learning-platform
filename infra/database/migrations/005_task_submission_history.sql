-- Preserve each text-based task submission as an immutable attempt.
-- Audio/media submission and access remain disabled until the recording policy is approved.

CREATE TABLE IF NOT EXISTS task_submissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  assignment_id UUID NOT NULL REFERENCES task_assignments(id) ON DELETE CASCADE,
  attempt_number INTEGER NOT NULL CHECK (attempt_number > 0),
  submission_text TEXT NOT NULL
    CHECK (char_length(btrim(submission_text)) BETWEEN 1 AND 4000),
  status VARCHAR(30) NOT NULL DEFAULT 'submitted'
    CHECK (status IN ('submitted', 'passed', 'needs_revision', 'rejected')),
  teacher_feedback TEXT
    CHECK (teacher_feedback IS NULL OR char_length(teacher_feedback) <= 2000),
  reviewed_by_teacher_id UUID REFERENCES users(id),
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  reviewed_at TIMESTAMPTZ,
  CONSTRAINT task_submission_attempt_unique UNIQUE (assignment_id, attempt_number),
  CONSTRAINT task_submission_review_state_check CHECK (
    (status = 'submitted' AND reviewed_by_teacher_id IS NULL AND reviewed_at IS NULL)
    OR
    (status <> 'submitted' AND reviewed_by_teacher_id IS NOT NULL AND reviewed_at IS NOT NULL)
  )
);

CREATE INDEX IF NOT EXISTS tasks_classroom_created_idx
  ON tasks (classroom_id, created_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS task_assignments_student_status_idx
  ON task_assignments (student_id, status, task_id);

CREATE INDEX IF NOT EXISTS task_submissions_assignment_submitted_idx
  ON task_submissions (assignment_id, submitted_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS memorization_attempts_student_progress_submitted_idx
  ON memorization_attempts (student_id, progress_id, submitted_at DESC, id DESC);
