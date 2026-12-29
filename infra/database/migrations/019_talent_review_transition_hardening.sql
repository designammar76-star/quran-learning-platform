-- Enforce the privileged teacher transition as the only write path for assessments.
-- The runtime may still read assigned requests and append an assessment under RLS,
-- but it cannot update the request row directly as a teacher.
-- The definer function requires the matching immutable assessment before advancing state.

CREATE OR REPLACE FUNCTION private.transition_assigned_talent_review_request(
  p_request_id uuid,
  p_expected_version integer,
  p_next_status text
)
RETURNS TABLE (
  request_id uuid,
  request_status varchar(32),
  request_version integer,
  request_updated_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, private
AS $$
DECLARE
  actor_id uuid;
  request_row public.talent_review_requests%ROWTYPE;
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_catalog.pg_roles AS login_role
    WHERE login_role.rolname = session_user
      AND login_role.rolsuper
  ) AND NOT pg_has_role(session_user, 'hifzroom_runtime', 'MEMBER') THEN
    RAISE EXCEPTION 'Only the restricted API runtime may submit a teacher talent-review assessment.'
      USING ERRCODE = '42501';
  END IF;

  IF p_request_id IS NULL
     OR p_expected_version IS NULL
     OR p_expected_version < 1
     OR p_next_status IS NULL
     OR p_next_status NOT IN ('needs_resubmission', 'technically_approved', 'technically_rejected') THEN
    RAISE EXCEPTION 'The talent-review transition input is invalid.'
      USING ERRCODE = '22023';
  END IF;

  -- Match the service lock order: request first, then authenticated teacher/profile.
  SELECT target.*
    INTO request_row
  FROM public.talent_review_requests AS target
  WHERE target.id = p_request_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN;
  END IF;

  actor_id := private.lock_current_actor(
    'teacher'::user_role,
    ARRAY['active']::account_status[],
    true,
    true
  );

  IF actor_id IS NULL
     OR request_row.status <> 'assigned'
     OR request_row.assigned_teacher_id IS DISTINCT FROM actor_id
     OR request_row.version <> p_expected_version THEN
    RETURN;
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.talent_review_assessments AS assessment
    WHERE assessment.request_id = p_request_id
      AND assessment.teacher_id = actor_id
      AND assessment.request_version = p_expected_version
      AND assessment.decision = p_next_status
  ) THEN
    RETURN;
  END IF;

  RETURN QUERY
    UPDATE public.talent_review_requests AS target
    SET status = p_next_status
    WHERE target.id = p_request_id
      AND target.assigned_teacher_id = actor_id
      AND target.status = 'assigned'
      AND target.version = p_expected_version
    RETURNING target.id, target.status, target.version, target.updated_at;
END;
$$;

REVOKE ALL ON FUNCTION private.transition_assigned_talent_review_request(uuid, integer, text)
  FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.transition_assigned_talent_review_request(uuid, integer, text)
  TO hifzroom_runtime;

-- Direct teacher UPDATE is denied. Admin assignment/reassignment and student
-- resubmission remain available under their existing row-scoped branches.
-- Teacher assessment transitions are performed only by the function above.
DROP POLICY IF EXISTS talent_review_requests_update_lifecycle
  ON public.talent_review_requests;

CREATE POLICY talent_review_requests_update_lifecycle
  ON public.talent_review_requests
  FOR UPDATE TO hifzroom_runtime
  USING (
    student_id = private.current_actor_id()
    OR private.is_admin()
  )
  WITH CHECK (
    private.is_admin()
    OR (
      student_id = private.current_actor_id()
      AND assigned_teacher_id IS NULL
      AND status IN ('submitted', 'withdrawn')
    )
  );
