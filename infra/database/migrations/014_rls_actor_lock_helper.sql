CREATE OR REPLACE FUNCTION private.lock_current_actor(
  p_expected_role user_role,
  p_allowed_statuses account_status[],
  p_require_profile boolean DEFAULT false,
  p_require_verified_teacher boolean DEFAULT false
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, private
AS $$
DECLARE
  actor_id uuid;
  profile_id uuid;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_roles AS login_role
    WHERE login_role.rolname = session_user AND login_role.rolsuper
  ) AND NOT pg_has_role(session_user, 'hifzroom_runtime', 'MEMBER') THEN
    RAISE EXCEPTION 'Only the restricted API runtime may lock an authenticated platform actor.'
      USING ERRCODE = '42501';
  END IF;

  actor_id := private.current_actor_id();
  IF actor_id IS NULL THEN RETURN NULL; END IF;

  SELECT u.id INTO actor_id
  FROM public.users AS u
  WHERE u.id = actor_id
    AND u.role = p_expected_role
    AND u.status = ANY(p_allowed_statuses)
  FOR SHARE;

  IF NOT FOUND THEN RETURN NULL; END IF;

  IF p_require_profile AND p_expected_role = 'student' THEN
    SELECT sp.user_id INTO profile_id
    FROM public.student_profiles AS sp
    WHERE sp.user_id = actor_id
    FOR SHARE;
    IF NOT FOUND THEN RETURN NULL; END IF;
  ELSIF p_require_profile AND p_expected_role = 'teacher' THEN
    SELECT tp.user_id INTO profile_id
    FROM public.teacher_profiles AS tp
    WHERE tp.user_id = actor_id
      AND (NOT p_require_verified_teacher
        OR (tp.verification_status = 'approved' AND tp.verified_at IS NOT NULL))
    FOR SHARE;
    IF NOT FOUND THEN RETURN NULL; END IF;
  ELSIF p_require_verified_teacher THEN
    RAISE EXCEPTION 'Verified-teacher locking requires the teacher profile check.'
      USING ERRCODE = '22023';
  END IF;

  RETURN actor_id;
END;
$$;

REVOKE ALL ON FUNCTION private.lock_current_actor(user_role, account_status[], boolean, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.lock_current_actor(user_role, account_status[], boolean, boolean)
  TO hifzroom_runtime;
