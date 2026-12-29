-- Narrow SECURITY DEFINER helpers for operations that must cross the
-- user's own-row boundary during first-time onboarding and journey seeding.
-- The API runtime receives EXECUTE only; direct INSERT grants remain revoked.

CREATE OR REPLACE FUNCTION private.create_platform_account(
  p_verified_subject uuid,
  p_role user_role,
  p_display_name text,
  p_age_band text
)
RETURNS TABLE (
  account_id uuid,
  account_role user_role,
  account_status account_status,
  was_created boolean
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, private
AS $$
DECLARE
  claim_subject uuid;
  account_row public.users%ROWTYPE;
  caller_is_superuser boolean := false;
BEGIN
  SELECT role_row.rolsuper
    INTO caller_is_superuser
  FROM pg_catalog.pg_roles AS role_row
  WHERE role_row.rolname = session_user;

  IF NOT COALESCE(caller_is_superuser, false)
     AND NOT pg_has_role(session_user, 'hifzroom_runtime', 'MEMBER') THEN
    RAISE EXCEPTION 'Only the restricted API runtime may create a platform account.'
      USING ERRCODE = '42501';
  END IF;

  claim_subject := private.current_subject();
  IF claim_subject IS NULL OR claim_subject IS DISTINCT FROM p_verified_subject THEN
    RAISE EXCEPTION 'The verified Supabase subject does not match the transaction identity.'
      USING ERRCODE = '42501';
  END IF;

  IF p_role IS NULL OR p_role NOT IN ('student', 'teacher') THEN
    RAISE EXCEPTION 'Only student and teacher onboarding is supported.'
      USING ERRCODE = '22023';
  END IF;

  IF p_display_name IS NULL
     OR length(btrim(p_display_name)) < 2
     OR length(p_display_name) > 120
     OR p_display_name <> btrim(p_display_name)
     OR p_display_name ~ '[[:cntrl:]]' THEN
    RAISE EXCEPTION 'Display name must contain 2 to 120 printable characters.'
      USING ERRCODE = '22023';
  END IF;

  IF p_role = 'student'
     AND p_age_band NOT IN ('6-9', '10-13', '14-18') THEN
    RAISE EXCEPTION 'A supported student age band is required.'
      USING ERRCODE = '22023';
  END IF;

  IF p_role = 'teacher' AND p_age_band IS NOT NULL THEN
    RAISE EXCEPTION 'Age band is collected only for student profiles.'
      USING ERRCODE = '22023';
  END IF;

  -- Serialize first-time account creation for this verified external identity.
  PERFORM pg_advisory_xact_lock(hashtextextended(claim_subject::text, 20261229));

  SELECT existing.*
    INTO account_row
  FROM public.users AS existing
  WHERE existing.auth_provider = 'supabase'
    AND existing.auth_subject = claim_subject::text
  FOR UPDATE;

  IF FOUND THEN
    RETURN QUERY
      SELECT account_row.id, account_row.role, account_row.status, false;
    RETURN;
  END IF;

  INSERT INTO public.users (
    role, status, display_name, auth_provider, auth_subject
  )
  VALUES (
    p_role, 'pending', p_display_name, 'supabase', claim_subject::text
  )
  ON CONFLICT (auth_provider, auth_subject) DO NOTHING
  RETURNING * INTO account_row;

  IF NOT FOUND THEN
    SELECT existing.*
      INTO account_row
    FROM public.users AS existing
    WHERE existing.auth_provider = 'supabase'
      AND existing.auth_subject = claim_subject::text
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Account provisioning could not be completed.'
        USING ERRCODE = '40001';
    END IF;

    RETURN QUERY
      SELECT account_row.id, account_row.role, account_row.status, false;
    RETURN;
  END IF;

  IF account_row.role = 'student' THEN
    INSERT INTO public.student_profiles (user_id, age_band)
    VALUES (account_row.id, p_age_band);
  ELSE
    INSERT INTO public.teacher_profiles (user_id, verification_status)
    VALUES (account_row.id, 'draft');
  END IF;

  INSERT INTO public.audit_logs (actor_id, action, target_type, target_id, metadata)
  VALUES (
    account_row.id,
    'account.onboarding.created',
    'user',
    account_row.id,
    jsonb_build_object('role', account_row.role::text)
  );

  RETURN QUERY
    SELECT account_row.id, account_row.role, account_row.status, true;
END;
$$;

REVOKE ALL ON FUNCTION private.create_platform_account(uuid, user_role, text, text) FROM PUBLIC;
REVOKE INSERT (role, status, display_name, auth_provider, auth_subject)
  ON public.users FROM hifzroom_runtime;
REVOKE INSERT (user_id, age_band)
  ON public.student_profiles FROM hifzroom_runtime;
REVOKE INSERT (user_id, verification_status)
  ON public.teacher_profiles FROM hifzroom_runtime;
GRANT EXECUTE ON FUNCTION private.create_platform_account(uuid, user_role, text, text)
  TO hifzroom_runtime;

CREATE OR REPLACE FUNCTION private.is_initial_journey_progress(
  p_stage_id uuid,
  p_status journey_status
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, private
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.journey_stages AS stage
    WHERE stage.id = p_stage_id
      AND stage.is_active
      AND (
        (stage.stage_number = 1 AND p_status = 'available')
        OR (stage.stage_number > 1 AND p_status = 'locked')
      )
  )
$$;

REVOKE ALL ON FUNCTION private.is_initial_journey_progress(uuid, journey_status) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.is_initial_journey_progress(uuid, journey_status)
  TO hifzroom_runtime;

DROP POLICY IF EXISTS journey_progress_insert_initial
  ON public.student_journey_progress;
CREATE POLICY journey_progress_insert_initial
  ON public.student_journey_progress
  FOR INSERT TO hifzroom_runtime
  WITH CHECK (
    student_id = private.current_actor_id()
    AND approved_by_teacher_id IS NULL
    AND completed_at IS NULL
    AND private.is_initial_journey_progress(stage_id, status)
  );
