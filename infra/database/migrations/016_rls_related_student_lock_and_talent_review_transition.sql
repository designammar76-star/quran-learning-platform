-- Keep cross-account student row locking inside a narrow verified-teacher helper.
-- The runtime role cannot obtain UPDATE policy access to other students merely to lock them.
CREATE OR REPLACE FUNCTION private.lock_related_student_account(
  p_student_id uuid
)
RETURNS TABLE (
  id uuid,
  role user_role,
  status account_status
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, private
AS $$
DECLARE
  actor_id uuid;
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_catalog.pg_roles AS login_role
    WHERE login_role.rolname = session_user
      AND login_role.rolsuper
  ) AND NOT pg_has_role(session_user, 'hifzroom_runtime', 'MEMBER') THEN
    RAISE EXCEPTION 'Only the restricted API runtime may lock a related student account.'
      USING ERRCODE = '42501';
  END IF;

  actor_id := private.current_actor_id();
  IF actor_id IS NULL
     OR NOT private.is_active_verified_teacher(actor_id)
     OR NOT private.has_active_teacher_student_relationship(p_student_id, actor_id) THEN
    RETURN;
  END IF;

  RETURN QUERY
    SELECT student.id, student.role, student.status
    FROM public.users AS student
    WHERE student.id = p_student_id
      AND student.role = 'student'
      AND student.status = 'active'
    FOR UPDATE;
END;
$$;

REVOKE ALL ON FUNCTION private.lock_related_student_account(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.lock_related_student_account(uuid)
  TO hifzroom_runtime;

-- Migration 004 deliberately clears assigned_teacher_id on the
-- assigned -> needs_resubmission transition. RLS WITH CHECK evaluates the
-- row after its BEFORE trigger, so permit that exact final state only when
-- USING has already verified the old row belonged to this assigned teacher.
DROP POLICY IF EXISTS talent_review_requests_update_lifecycle
  ON public.talent_review_requests;
CREATE POLICY talent_review_requests_update_lifecycle
  ON public.talent_review_requests
  FOR UPDATE TO hifzroom_runtime
  USING (
    student_id = private.current_actor_id()
    OR assigned_teacher_id = private.current_actor_id()
    OR private.is_admin()
  )
  WITH CHECK (
    private.is_admin()
    OR (
      student_id = private.current_actor_id()
      AND assigned_teacher_id IS NULL
      AND status IN ('submitted', 'withdrawn')
    )
    OR (
      private.lock_current_actor('teacher'::user_role, ARRAY['active']::account_status[], true, true) IS NOT NULL
      AND (
        -- WITH CHECK may inspect the proposed tuple before the BEFORE trigger
        -- clears the assignee; the table CHECK enforces the persisted final state.
        (assigned_teacher_id = private.current_actor_id()
          AND status IN ('needs_resubmission', 'technically_approved', 'technically_rejected'))
        OR (assigned_teacher_id IS NULL AND status = 'needs_resubmission')
      )
    )
  );
