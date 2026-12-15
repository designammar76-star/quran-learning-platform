-- Private talent-review request metadata only.
-- No audio upload, media references, or public publication payloads are introduced.

CREATE TABLE IF NOT EXISTS talent_review_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  status VARCHAR(32) NOT NULL DEFAULT 'draft',
  assigned_teacher_id UUID REFERENCES users(id) ON DELETE RESTRICT,
  submitted_at TIMESTAMPTZ,
  assigned_at TIMESTAMPTZ,
  withdrawn_at TIMESTAMPTZ,
  version INTEGER NOT NULL DEFAULT 1 CHECK (version > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT talent_review_status_check CHECK (
    status IN (
      'draft', 'submitted', 'assigned', 'needs_resubmission',
      'technically_approved', 'technically_rejected',
      'publication_pending', 'published', 'withdrawn'
    )
  ),
  CONSTRAINT talent_review_assignment_required_check CHECK (
    status NOT IN (
      'assigned', 'technically_approved', 'technically_rejected',
      'publication_pending', 'published'
    ) OR assigned_teacher_id IS NOT NULL
  ),
  CONSTRAINT talent_review_unassigned_states_check CHECK (
    status NOT IN ('draft', 'submitted', 'needs_resubmission')
    OR assigned_teacher_id IS NULL
  ),
  CONSTRAINT talent_review_withdrawn_timestamp_check CHECK (
    (status = 'withdrawn' AND withdrawn_at IS NOT NULL)
    OR (status <> 'withdrawn' AND withdrawn_at IS NULL)
  )
);

CREATE INDEX IF NOT EXISTS talent_review_student_history_idx
  ON talent_review_requests (student_id, created_at DESC);

CREATE INDEX IF NOT EXISTS talent_review_teacher_queue_idx
  ON talent_review_requests (assigned_teacher_id, status, updated_at DESC)
  WHERE assigned_teacher_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS talent_review_unassigned_queue_idx
  ON talent_review_requests (submitted_at ASC)
  WHERE status = 'submitted' AND assigned_teacher_id IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS talent_review_one_open_request_per_student_idx
  ON talent_review_requests (student_id)
  WHERE status IN (
    'draft', 'submitted', 'assigned', 'needs_resubmission',
    'technically_approved', 'publication_pending'
  );

CREATE TABLE IF NOT EXISTS talent_review_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id UUID NOT NULL REFERENCES talent_review_requests(id) ON DELETE RESTRICT,
  actor_id UUID,
  event_type VARCHAR(40) NOT NULL,
  from_status VARCHAR(32),
  to_status VARCHAR(32) NOT NULL,
  from_teacher_id UUID,
  to_teacher_id UUID,
  reason TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT talent_review_event_type_check CHECK (
    event_type IN ('created', 'submitted', 'assigned', 'reassigned', 'status_changed', 'withdrawn')
  ),
  CONSTRAINT talent_review_event_metadata_object_check CHECK (
    jsonb_typeof(metadata) = 'object'
  )
);

CREATE INDEX IF NOT EXISTS talent_review_events_request_history_idx
  ON talent_review_events (request_id, created_at ASC);

CREATE OR REPLACE FUNCTION validate_talent_review_request()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  allowed_transition BOOLEAN := FALSE;
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.status NOT IN ('draft', 'submitted') OR NEW.assigned_teacher_id IS NOT NULL THEN
      RAISE EXCEPTION 'Talent review requests must start unassigned as draft or submitted.'
        USING ERRCODE = '23514';
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM users u
      JOIN student_profiles sp ON sp.user_id = u.id
      WHERE u.id = NEW.student_id AND u.role = 'student'
    ) THEN
      RAISE EXCEPTION 'Talent review request owner must be a student with a complete profile.'
        USING ERRCODE = '23514';
    END IF;

    IF NEW.status = 'submitted' THEN
      NEW.submitted_at := now();
    END IF;
    NEW.version := 1;
    NEW.updated_at := now();
    RETURN NEW;
  END IF;

  IF NEW.student_id <> OLD.student_id OR NEW.created_at <> OLD.created_at THEN
    RAISE EXCEPTION 'Talent review request ownership and creation time are immutable.'
      USING ERRCODE = '23514';
  END IF;

  IF NEW.status IS DISTINCT FROM OLD.status THEN
    allowed_transition :=
      (OLD.status = 'draft' AND NEW.status IN ('submitted', 'withdrawn'))
      OR (OLD.status = 'submitted' AND NEW.status IN ('assigned', 'withdrawn'))
      OR (OLD.status = 'assigned' AND NEW.status IN (
        'needs_resubmission', 'technically_approved', 'technically_rejected', 'withdrawn'
      ))
      OR (OLD.status = 'needs_resubmission' AND NEW.status IN ('submitted', 'withdrawn'))
      OR (OLD.status = 'technically_approved' AND NEW.status IN ('publication_pending', 'withdrawn'))
      OR (OLD.status = 'technically_rejected' AND NEW.status = 'withdrawn')
      OR (OLD.status = 'publication_pending' AND NEW.status IN ('published', 'withdrawn'))
      OR (OLD.status = 'published' AND NEW.status = 'withdrawn');

    IF NOT allowed_transition THEN
      RAISE EXCEPTION 'Invalid talent review status transition: % -> %.', OLD.status, NEW.status
        USING ERRCODE = '23514';
    END IF;
  END IF;

  IF NEW.status = 'submitted' AND OLD.status IN ('draft', 'needs_resubmission') THEN
    NEW.submitted_at := now();
    NEW.assigned_teacher_id := NULL;
    NEW.assigned_at := NULL;
  END IF;

  IF NEW.status = 'assigned' AND NEW.assigned_teacher_id IS NULL THEN
    RAISE EXCEPTION 'An assigned talent review request must have an assigned teacher.'
      USING ERRCODE = '23514';
  END IF;

  IF NEW.assigned_teacher_id IS NOT NULL
     AND NEW.assigned_teacher_id IS DISTINCT FROM OLD.assigned_teacher_id THEN
    IF NOT EXISTS (
      SELECT 1
      FROM users u
      JOIN teacher_profiles tp ON tp.user_id = u.id
      WHERE u.id = NEW.assigned_teacher_id
        AND u.role = 'teacher'
        AND u.status = 'active'
        AND tp.verification_status = 'approved'
        AND tp.verified_at IS NOT NULL
    ) THEN
      RAISE EXCEPTION 'Assigned reviewer must be an active, verified teacher.'
        USING ERRCODE = '23514';
    END IF;
    NEW.assigned_at := now();
  END IF;

  IF NEW.status = 'withdrawn' THEN
    NEW.withdrawn_at := COALESCE(NEW.withdrawn_at, now());
  ELSE
    NEW.withdrawn_at := NULL;
  END IF;

  NEW.version := OLD.version + 1;
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS talent_review_request_validate_trigger ON talent_review_requests;
CREATE TRIGGER talent_review_request_validate_trigger
BEFORE INSERT OR UPDATE ON talent_review_requests
FOR EACH ROW EXECUTE FUNCTION validate_talent_review_request();

CREATE OR REPLACE FUNCTION record_talent_review_event()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  actor_value TEXT;
  event_value VARCHAR(40);
BEGIN
  actor_value := NULLIF(current_setting('app.actor_id', TRUE), '');

  IF TG_OP = 'INSERT' THEN
    event_value := CASE WHEN NEW.status = 'submitted' THEN 'submitted' ELSE 'created' END;
    INSERT INTO talent_review_events (
      request_id, actor_id, event_type, from_status, to_status,
      from_teacher_id, to_teacher_id, metadata
    ) VALUES (
      NEW.id, NULLIF(actor_value, '')::uuid, event_value, NULL, NEW.status,
      NULL, NEW.assigned_teacher_id, jsonb_build_object('version', NEW.version)
    );
    RETURN NEW;
  END IF;

  IF NEW.status IS DISTINCT FROM OLD.status
     OR NEW.assigned_teacher_id IS DISTINCT FROM OLD.assigned_teacher_id THEN
    event_value := CASE
      WHEN NEW.status = 'withdrawn' THEN 'withdrawn'
      WHEN NEW.status = 'submitted' THEN 'submitted'
      WHEN NEW.status = 'assigned' AND OLD.assigned_teacher_id IS NULL THEN 'assigned'
      WHEN NEW.assigned_teacher_id IS DISTINCT FROM OLD.assigned_teacher_id THEN 'reassigned'
      ELSE 'status_changed'
    END;

    INSERT INTO talent_review_events (
      request_id, actor_id, event_type, from_status, to_status,
      from_teacher_id, to_teacher_id, metadata
    ) VALUES (
      NEW.id, NULLIF(actor_value, '')::uuid, event_value, OLD.status, NEW.status,
      OLD.assigned_teacher_id, NEW.assigned_teacher_id,
      jsonb_build_object('version', NEW.version)
    );
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS talent_review_request_event_trigger ON talent_review_requests;
CREATE TRIGGER talent_review_request_event_trigger
AFTER INSERT OR UPDATE ON talent_review_requests
FOR EACH ROW EXECUTE FUNCTION record_talent_review_event();

CREATE OR REPLACE FUNCTION prevent_talent_review_event_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'Talent review events are append-only.'
    USING ERRCODE = '55000';
END;
$$;

DROP TRIGGER IF EXISTS talent_review_events_immutable_trigger ON talent_review_events;
CREATE TRIGGER talent_review_events_immutable_trigger
BEFORE UPDATE OR DELETE ON talent_review_events
FOR EACH ROW EXECUTE FUNCTION prevent_talent_review_event_mutation();
