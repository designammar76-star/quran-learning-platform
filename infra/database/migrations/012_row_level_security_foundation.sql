-- Hifzroom RLS foundation.
-- Runtime requests must enter through DatabaseService's transaction-scoped role/claims bridge.
-- Migrations are applied by a privileged migration connection; the API must not use that connection in production.

-- SECURITY DEFINER policy helpers must be owned by a role that bypasses FORCE RLS.
-- The privileged migration role owns them; API and worker roles never receive BYPASSRLS.
DO $$
DECLARE
  migration_role_is_privileged boolean;
BEGIN
  SELECT rolsuper OR (rolbypassrls AND rolcreaterole)
    INTO migration_role_is_privileged
  FROM pg_roles
  WHERE rolname = current_user;
  IF NOT COALESCE(migration_role_is_privileged, false) THEN
    RAISE EXCEPTION 'Apply this migration using a dedicated migration role with SUPERUSER, or with both BYPASSRLS and CREATEROLE. The migration creates restricted roles and SECURITY DEFINER policy helpers.';
  END IF;
END $$;

-- Bounded retention scans are ordered by creation time and UUID.
CREATE INDEX IF NOT EXISTS recitation_audio_access_retention_idx
  ON public.recitation_audio_access_events(created_at ASC, id ASC);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    CREATE ROLE anon NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    CREATE ROLE authenticated NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'hifzroom_runtime') THEN
    CREATE ROLE hifzroom_runtime NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS NOINHERIT;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'hifzroom_api_login') THEN
    CREATE ROLE hifzroom_api_login NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS NOINHERIT;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'hifzroom_worker') THEN
    CREATE ROLE hifzroom_worker NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS NOINHERIT;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'hifzroom_worker_login') THEN
    CREATE ROLE hifzroom_worker_login NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS NOINHERIT;
  END IF;
END $$;


-- The API and worker login roles are placeholders until a password is provisioned out of band.
-- They can SET ROLE into exactly one restricted role and cannot inherit its privileges implicitly.
ALTER ROLE hifzroom_runtime NOLOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
ALTER ROLE hifzroom_api_login NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
ALTER ROLE hifzroom_worker_login NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
ALTER ROLE hifzroom_worker NOLOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
GRANT hifzroom_runtime TO hifzroom_api_login;
GRANT hifzroom_worker TO hifzroom_worker_login;

DO $$
DECLARE
  role_row RECORD;
BEGIN
  FOR role_row IN
    SELECT rolname, rolsuper, rolcreatedb, rolcreaterole, rolreplication, rolbypassrls, rolinherit
    FROM pg_roles
    WHERE rolname IN ('hifzroom_runtime', 'hifzroom_api_login', 'hifzroom_worker_login', 'hifzroom_worker')
  LOOP
    IF role_row.rolsuper OR role_row.rolcreatedb OR role_row.rolcreaterole
       OR role_row.rolreplication OR role_row.rolbypassrls OR role_row.rolinherit THEN
      RAISE EXCEPTION 'Unsafe attributes detected for role %.', role_row.rolname;
    END IF;
  END LOOP;
END $$;

REVOKE CREATE ON SCHEMA public FROM PUBLIC, anon, authenticated, hifzroom_runtime, hifzroom_worker;
GRANT USAGE ON SCHEMA public TO hifzroom_runtime, hifzroom_worker;

CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC;
GRANT USAGE ON SCHEMA private TO hifzroom_runtime;

CREATE OR REPLACE FUNCTION private.current_subject()
RETURNS uuid
LANGUAGE sql
STABLE
PARALLEL SAFE
SET search_path = pg_catalog
AS $$
  SELECT NULLIF(
    NULLIF(current_setting('request.jwt.claims', TRUE), '')::jsonb ->> 'sub',
    ''
  )::uuid
$$;

CREATE OR REPLACE FUNCTION private.current_actor_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, private
AS $$
  SELECT u.id
  FROM public.users AS u
  WHERE u.auth_provider = 'supabase'
    AND u.auth_subject = private.current_subject()::text
  LIMIT 1
$$;

CREATE OR REPLACE FUNCTION private.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, private
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.users AS u
    WHERE u.id = private.current_actor_id()
      AND u.role = 'admin'
      AND u.status = 'active'
  )
$$;

CREATE OR REPLACE FUNCTION private.is_active_verified_teacher(p_teacher_id uuid DEFAULT NULL)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, private
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.users AS u
    JOIN public.teacher_profiles AS tp ON tp.user_id = u.id
    WHERE u.id = COALESCE(p_teacher_id, private.current_actor_id())
      AND u.role = 'teacher'
      AND u.status = 'active'
      AND tp.verification_status = 'approved'
      AND tp.verified_at IS NOT NULL
  )
$$;

CREATE OR REPLACE FUNCTION private.has_active_teacher_student_relationship(
  p_student_id uuid,
  p_teacher_id uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, private
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.teacher_student_relationships AS rel
    JOIN public.users AS student ON student.id = rel.student_id
    WHERE rel.student_id = p_student_id
      AND rel.teacher_id = p_teacher_id
      AND rel.status = 'active'
      AND student.role = 'student'
      AND student.status = 'active'
      AND private.is_active_verified_teacher(p_teacher_id)
  )
$$;

CREATE OR REPLACE FUNCTION private.is_teacher_of(p_student_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, private
AS $$
  SELECT private.has_active_teacher_student_relationship(
    p_student_id,
    private.current_actor_id()
  )
$$;

CREATE OR REPLACE FUNCTION private.can_manage_classroom(p_classroom_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, private
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.classrooms AS c
    WHERE c.id = p_classroom_id
      AND c.owner_teacher_id = private.current_actor_id()
      AND c.status = 'active'
      AND private.is_active_verified_teacher(c.owner_teacher_id)
  )
$$;

CREATE OR REPLACE FUNCTION private.shares_active_classroom(p_other_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, private
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.classroom_memberships AS mine
    JOIN public.classroom_memberships AS other
      ON other.classroom_id = mine.classroom_id
    JOIN public.classrooms AS c ON c.id = mine.classroom_id
    WHERE mine.user_id = private.current_actor_id()
      AND mine.status = 'active'
      AND other.user_id = p_other_user_id
      AND other.status = 'active'
      AND c.status = 'active'
      AND private.is_active_verified_teacher(c.owner_teacher_id)
      AND private.has_active_teacher_student_relationship(mine.user_id, c.owner_teacher_id)
  )
$$;

CREATE OR REPLACE FUNCTION private.is_assigned_talent_reviewer(p_student_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, private
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.talent_review_requests AS tr
    WHERE tr.student_id = p_student_id
      AND tr.assigned_teacher_id = private.current_actor_id()
      AND tr.status IN ('assigned', 'needs_resubmission')
      AND private.is_active_verified_teacher(tr.assigned_teacher_id)
  )
$$;

CREATE OR REPLACE FUNCTION private.has_verified_guardian_consent(p_student_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, private
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.guardian_consents AS gc
    WHERE gc.student_id = p_student_id
      AND gc.consent_status = 'verified'
      AND gc.verified_at IS NOT NULL
      AND gc.revoked_at IS NULL
  )
$$;

CREATE OR REPLACE FUNCTION private.is_active_classroom_member(p_classroom_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, private
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.classroom_memberships AS cm
    JOIN public.classrooms AS c ON c.id = cm.classroom_id
    WHERE cm.classroom_id = p_classroom_id
      AND cm.user_id = private.current_actor_id()
      AND cm.status = 'active'
      AND c.status = 'active'
      AND private.has_active_teacher_student_relationship(cm.user_id, c.owner_teacher_id)
  )
$$;

CREATE OR REPLACE FUNCTION private.can_access_conversation(p_conversation_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, private
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.conversations AS c
    JOIN public.conversation_members AS cm ON cm.conversation_id = c.id
    WHERE c.id = p_conversation_id
      AND cm.user_id = private.current_actor_id()
      AND cm.left_at IS NULL
      AND (
        (
          c.type = 'classroom_group'
          AND (
            private.can_manage_classroom(c.classroom_id)
            OR private.is_active_classroom_member(c.classroom_id)
          )
        )
        OR (
          c.type = 'teacher_student_private'
          AND private.has_active_teacher_student_relationship(c.student_id, c.teacher_id)
          AND private.current_actor_id() IN (c.student_id, c.teacher_id)
        )
      )
  )
$$;

CREATE OR REPLACE FUNCTION private.can_access_talent_request(p_request_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, private
AS $$
  SELECT private.is_admin() OR EXISTS (
    SELECT 1
    FROM public.talent_review_requests AS tr
    WHERE tr.id = p_request_id
      AND (
        tr.student_id = private.current_actor_id()
        OR tr.assigned_teacher_id = private.current_actor_id()
      )
  )
$$;

CREATE OR REPLACE FUNCTION private.can_access_audio(p_asset_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, private
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.recitation_audio_assets AS asset
    WHERE asset.id = p_asset_id
      AND asset.status = 'ready'
      AND asset.retention_expires_at > now()
      AND (
        asset.student_id = private.current_actor_id()
        OR (
          asset.assigned_teacher_id = private.current_actor_id()
          AND (
            (
              asset.purpose = 'memorization'
              AND private.has_active_teacher_student_relationship(asset.student_id, private.current_actor_id())
            )
            OR (
              asset.purpose = 'talent_review'
              AND EXISTS (
                SELECT 1 FROM public.talent_review_requests tr
                WHERE tr.id = asset.talent_review_request_id
                  AND tr.assigned_teacher_id = private.current_actor_id()
                  AND tr.status IN ('assigned', 'needs_resubmission')
                  AND private.is_active_verified_teacher(tr.assigned_teacher_id)
              )
            )
          )
        )
      )
  )
$$;

CREATE OR REPLACE FUNCTION private.can_access_task(p_task_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, private
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.tasks AS task
    WHERE task.id = p_task_id
      AND (
        (task.created_by_teacher_id = private.current_actor_id()
          AND private.can_manage_classroom(task.classroom_id))
        OR EXISTS (
          SELECT 1
          FROM public.task_assignments AS assignment
          WHERE assignment.task_id = task.id
            AND assignment.student_id = private.current_actor_id()
            AND private.is_active_classroom_member(task.classroom_id)
        )
      )
  )
$$;

CREATE OR REPLACE FUNCTION private.can_manage_task(p_task_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, private
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.tasks AS task
    WHERE task.id = p_task_id
      AND task.created_by_teacher_id = private.current_actor_id()
      AND private.can_manage_classroom(task.classroom_id)
  )
$$;

CREATE OR REPLACE FUNCTION private.can_manage_conversation_member(
  p_conversation_id uuid,
  p_member_user_id uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, private
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.conversations AS c
    WHERE c.id = p_conversation_id
      AND (
        (c.type = 'classroom_group'
          AND private.can_manage_classroom(c.classroom_id)
          AND (p_member_user_id = private.current_actor_id()
            OR private.has_active_teacher_student_relationship(p_member_user_id, private.current_actor_id())))
        OR
        (c.type = 'teacher_student_private'
          AND private.current_actor_id() IN (c.student_id, c.teacher_id)
          AND p_member_user_id IN (c.student_id, c.teacher_id)
          AND private.has_active_teacher_student_relationship(c.student_id, c.teacher_id))
      )
  )
$$;

REVOKE ALL ON ALL FUNCTIONS IN SCHEMA private FROM PUBLIC;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA private TO hifzroom_runtime;

-- Retention deletion is exposed as one narrow SECURITY DEFINER operation.
-- The worker has no table DELETE privilege; only this function can purge expired events.
CREATE OR REPLACE FUNCTION private.purge_recitation_audio_access_events(
  p_retention_days integer,
  p_batch_size integer
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, private
AS $$
DECLARE
  deleted_count integer := 0;
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_catalog.pg_roles AS login_role
    WHERE login_role.rolname = session_user
      AND login_role.rolsuper
  ) AND NOT pg_has_role(session_user, 'hifzroom_worker', 'MEMBER') THEN
    RAISE EXCEPTION 'Only the restricted audio retention worker may purge expired access events.'
      USING ERRCODE = '42501';
  END IF;

  IF p_retention_days IS NULL OR p_retention_days < 1 OR p_retention_days > 3650 THEN
    RAISE EXCEPTION 'Audio audit retention must be between 1 and 3650 days.'
      USING ERRCODE = '22023';
  END IF;

  IF p_batch_size IS NULL OR p_batch_size < 1 OR p_batch_size > 500 THEN
    RAISE EXCEPTION 'Audio audit purge batch size must be between 1 and 500.'
      USING ERRCODE = '22023';
  END IF;

  PERFORM set_config('app.audio_audit_retention_purge', 'true', true);

  WITH expired AS (
    SELECT event.id
    FROM public.recitation_audio_access_events AS event
    WHERE event.created_at <= now() - make_interval(days => p_retention_days)
    ORDER BY event.created_at ASC, event.id ASC
    LIMIT p_batch_size
  )
  DELETE FROM public.recitation_audio_access_events AS event
  USING expired
  WHERE event.id = expired.id;

  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  RETURN deleted_count;
END;
$$;

GRANT USAGE ON SCHEMA private TO hifzroom_worker;
REVOKE ALL ON FUNCTION private.purge_recitation_audio_access_events(integer, integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION private.purge_recitation_audio_access_events(integer, integer) FROM hifzroom_runtime;
GRANT EXECUTE ON FUNCTION private.purge_recitation_audio_access_events(integer, integer) TO hifzroom_worker;

-- Replace raw app.actor_id attribution with the Supabase subject carried by the
-- verified request context and mapped to the internal platform user.
CREATE OR REPLACE FUNCTION public.record_talent_review_event()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, private
AS $$
DECLARE
  actor_value uuid;
  event_value varchar(40);
BEGIN
  actor_value := private.current_actor_id();

  IF TG_OP = 'INSERT' THEN
    event_value := CASE WHEN NEW.status = 'submitted' THEN 'submitted' ELSE 'created' END;
    INSERT INTO public.talent_review_events (
      request_id, actor_id, event_type, from_status, to_status,
      from_teacher_id, to_teacher_id, metadata
    ) VALUES (
      NEW.id, actor_value, event_value, NULL, NEW.status,
      NULL, NEW.assigned_teacher_id, jsonb_build_object('version', NEW.version)
    );
    RETURN NEW;
  END IF;

  IF NEW.status IS DISTINCT FROM OLD.status
     OR NEW.assigned_teacher_id IS DISTINCT FROM OLD.assigned_teacher_id THEN
    event_value := CASE
      WHEN NEW.status = 'withdrawn' THEN 'withdrawn'
      WHEN NEW.status = 'submitted' THEN 'submitted'
      WHEN NEW.status = 'needs_resubmission' THEN 'status_changed'
      WHEN NEW.status = 'assigned' AND OLD.assigned_teacher_id IS NULL THEN 'assigned'
      WHEN NEW.assigned_teacher_id IS DISTINCT FROM OLD.assigned_teacher_id THEN 'reassigned'
      ELSE 'status_changed'
    END;

    INSERT INTO public.talent_review_events (
      request_id, actor_id, event_type, from_status, to_status,
      from_teacher_id, to_teacher_id, metadata
    ) VALUES (
      NEW.id, actor_value, event_value, OLD.status, NEW.status,
      OLD.assigned_teacher_id, NEW.assigned_teacher_id,
      jsonb_build_object('version', NEW.version)
    );
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.validate_memorization_attempt()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  actor_value uuid;
BEGIN
  actor_value := private.current_actor_id();

  IF TG_OP = 'INSERT' THEN
    IF NEW.status <> 'submitted' OR NEW.reviewed_at IS NOT NULL OR NEW.teacher_feedback IS NOT NULL THEN
      RAISE EXCEPTION 'A memorization attempt must start as submitted and unreviewed.' USING ERRCODE = '23514';
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM public.student_journey_progress p
      WHERE p.id = NEW.progress_id
        AND p.student_id = NEW.student_id
        AND p.status = 'in_progress'
    ) THEN
      RAISE EXCEPTION 'The attempt must belong to the student''s active journey stage.' USING ERRCODE = '23514';
    END IF;
    IF NOT private.has_active_teacher_student_relationship(NEW.student_id, NEW.teacher_id) THEN
      RAISE EXCEPTION 'The assigned reviewer must be an active verified teacher in an active student relationship.' USING ERRCODE = '23514';
    END IF;
    IF actor_value IS DISTINCT FROM NEW.student_id THEN
      RAISE EXCEPTION 'Only the owning student may submit this attempt.' USING ERRCODE = '42501';
    END IF;
    NEW.attempt_version := 1;
    RETURN NEW;
  END IF;

  IF NEW.progress_id IS DISTINCT FROM OLD.progress_id
     OR NEW.student_id IS DISTINCT FROM OLD.student_id
     OR NEW.teacher_id IS DISTINCT FROM OLD.teacher_id
     OR NEW.submitted_at IS DISTINCT FROM OLD.submitted_at
     OR NEW.idempotency_key IS DISTINCT FROM OLD.idempotency_key THEN
    RAISE EXCEPTION 'Memorization attempt ownership and submission identity are immutable.' USING ERRCODE = '23514';
  END IF;

  IF NEW.status IS DISTINCT FROM OLD.status THEN
    IF OLD.status <> 'submitted' OR NEW.status NOT IN ('passed', 'needs_revision', 'rejected') THEN
      RAISE EXCEPTION 'Invalid memorization attempt status transition.' USING ERRCODE = '23514';
    END IF;
    IF actor_value IS DISTINCT FROM OLD.teacher_id
       OR NOT private.has_active_teacher_student_relationship(OLD.student_id, actor_value) THEN
      RAISE EXCEPTION 'Only the assigned active verified teacher may assess this attempt.' USING ERRCODE = '42501';
    END IF;
    NEW.reviewed_at := now();
    NEW.attempt_version := OLD.attempt_version + 1;
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.validate_teacher_approved_journey_completion()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  actor_value uuid;
BEGIN
  IF NEW.status = 'completed' AND OLD.status IS DISTINCT FROM 'completed' THEN
    actor_value := private.current_actor_id();
    IF NEW.approved_by_teacher_id IS NULL
       OR actor_value IS DISTINCT FROM NEW.approved_by_teacher_id
       OR NOT private.has_active_teacher_student_relationship(NEW.student_id, actor_value)
       OR NOT EXISTS (
         SELECT 1
         FROM public.memorization_attempts AS a
         WHERE a.progress_id = NEW.id
           AND a.status = 'passed'
           AND a.teacher_id = actor_value
       ) THEN
      RAISE EXCEPTION 'Journey completion requires a passed attempt approved by the assigned verified teacher.' USING ERRCODE = '42501';
    END IF;
    NEW.completed_at := COALESCE(NEW.completed_at, now());
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.validate_recitation_audio_asset()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  actor_value uuid;
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.student_id IS DISTINCT FROM private.current_actor_id()
       OR NEW.status <> 'upload_pending' THEN
      RAISE EXCEPTION 'Only the owning student may create a pending recitation asset.' USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  IF NEW.student_id IS DISTINCT FROM OLD.student_id
     OR NEW.assigned_teacher_id IS DISTINCT FROM OLD.assigned_teacher_id
     OR NEW.purpose IS DISTINCT FROM OLD.purpose
     OR NEW.object_key IS DISTINCT FROM OLD.object_key
     OR NEW.mime_type IS DISTINCT FROM OLD.mime_type
     OR NEW.size_bytes IS DISTINCT FROM OLD.size_bytes
     OR NEW.progress_id IS DISTINCT FROM OLD.progress_id
     OR NEW.talent_review_request_id IS DISTINCT FROM OLD.talent_review_request_id
     OR NEW.upload_expires_at IS DISTINCT FROM OLD.upload_expires_at
     OR NEW.retention_expires_at IS DISTINCT FROM OLD.retention_expires_at
     OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'Recitation asset ownership and storage identity are immutable.' USING ERRCODE = '23514';
  END IF;

  IF current_user = 'hifzroom_worker' THEN
    IF NEW.status IS DISTINCT FROM OLD.status
       AND NOT (
         OLD.status IN ('ready', 'rejected', 'upload_pending', 'deletion_pending')
         AND NEW.status = 'deleted'
       ) THEN
      RAISE EXCEPTION 'The retention worker may only mark eligible audio assets deleted.' USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  actor_value := private.current_actor_id();
  IF actor_value IS DISTINCT FROM OLD.student_id THEN
    RAISE EXCEPTION 'Only the owning student may update a recitation asset.' USING ERRCODE = '42501';
  END IF;

  IF NEW.status IS DISTINCT FROM OLD.status
     AND NOT (
       (OLD.status = 'upload_pending' AND NEW.status IN ('ready', 'rejected', 'deletion_pending'))
       OR (OLD.status IN ('ready', 'rejected') AND NEW.status = 'deletion_pending')
     ) THEN
    RAISE EXCEPTION 'Invalid student recitation asset status transition.' USING ERRCODE = '23514';
  END IF;

  IF NEW.memorization_attempt_id IS DISTINCT FROM OLD.memorization_attempt_id THEN
    IF NEW.status <> 'ready'
       OR NEW.memorization_attempt_id IS NULL
       OR NOT EXISTS (
         SELECT 1
         FROM public.memorization_attempts AS attempt
         WHERE attempt.id = NEW.memorization_attempt_id
           AND attempt.student_id = NEW.student_id
           AND attempt.progress_id = NEW.progress_id
           AND attempt.teacher_id = NEW.assigned_teacher_id
           AND attempt.status = 'submitted'
       ) THEN
      RAISE EXCEPTION 'A recitation asset can only attach to its matching submitted memorization attempt.' USING ERRCODE = '42501';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS recitation_audio_asset_validate_trigger ON public.recitation_audio_assets;
CREATE TRIGGER recitation_audio_asset_validate_trigger
BEFORE INSERT OR UPDATE ON public.recitation_audio_assets
FOR EACH ROW EXECUTE FUNCTION public.validate_recitation_audio_asset();

CREATE OR REPLACE FUNCTION public.prevent_recitation_audio_audit_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'DELETE'
     AND current_setting('app.audio_audit_retention_purge', TRUE) = 'true'
     AND EXISTS (
       SELECT 1
       FROM pg_catalog.pg_roles AS role_flags
       WHERE role_flags.rolname = current_user
         AND (role_flags.rolsuper OR role_flags.rolbypassrls)
     ) THEN
    RETURN OLD;
  END IF;
  RAISE EXCEPTION 'Recitation audio access events are append-only outside the restricted retention function.' USING ERRCODE = '42501';
END;
$$;

-- Protect every application table. Tables without an explicit policy remain default-deny.
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.users FORCE ROW LEVEL SECURITY;
ALTER TABLE public.student_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_profiles FORCE ROW LEVEL SECURITY;
ALTER TABLE public.teacher_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.teacher_profiles FORCE ROW LEVEL SECURITY;
ALTER TABLE public.guardian_consents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.guardian_consents FORCE ROW LEVEL SECURITY;
ALTER TABLE public.classrooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.classrooms FORCE ROW LEVEL SECURITY;
ALTER TABLE public.teacher_student_relationships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.teacher_student_relationships FORCE ROW LEVEL SECURITY;
ALTER TABLE public.classroom_memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.classroom_memberships FORCE ROW LEVEL SECURITY;
ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversations FORCE ROW LEVEL SECURITY;
ALTER TABLE public.conversation_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversation_members FORCE ROW LEVEL SECURITY;
ALTER TABLE public.media_assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.media_assets FORCE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages FORCE ROW LEVEL SECURITY;
ALTER TABLE public.quran_surahs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quran_surahs FORCE ROW LEVEL SECURITY;
ALTER TABLE public.journey_stages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.journey_stages FORCE ROW LEVEL SECURITY;
ALTER TABLE public.student_journey_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_journey_progress FORCE ROW LEVEL SECURITY;
ALTER TABLE public.memorization_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.memorization_attempts FORCE ROW LEVEL SECURITY;
ALTER TABLE public.tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tasks FORCE ROW LEVEL SECURITY;
ALTER TABLE public.task_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.task_assignments FORCE ROW LEVEL SECURITY;
ALTER TABLE public.moderation_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.moderation_reports FORCE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs FORCE ROW LEVEL SECURITY;
ALTER TABLE public.talent_review_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.talent_review_requests FORCE ROW LEVEL SECURITY;
ALTER TABLE public.talent_review_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.talent_review_events FORCE ROW LEVEL SECURITY;
ALTER TABLE public.talent_review_assessments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.talent_review_assessments FORCE ROW LEVEL SECURITY;
ALTER TABLE public.recitation_audio_assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.recitation_audio_assets FORCE ROW LEVEL SECURITY;
ALTER TABLE public.recitation_audio_access_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.recitation_audio_access_events FORCE ROW LEVEL SECURITY;

-- Remove direct Data API grants on tables that are not yet exposed as product features.
REVOKE ALL ON public.media_assets, public.moderation_reports FROM anon, authenticated;
REVOKE ALL ON public.users, public.student_profiles, public.teacher_profiles, public.guardian_consents,
  public.classrooms, public.teacher_student_relationships, public.classroom_memberships,
  public.conversations, public.conversation_members, public.messages, public.quran_surahs,
  public.journey_stages, public.student_journey_progress, public.memorization_attempts,
  public.tasks, public.task_assignments, public.audit_logs, public.talent_review_requests,
  public.talent_review_events, public.talent_review_assessments,
  public.recitation_audio_assets, public.recitation_audio_access_events
FROM anon, authenticated;

-- Runtime grants are deliberately separated from row policies.
GRANT USAGE ON SCHEMA public TO hifzroom_runtime;
REVOKE SELECT, INSERT ON public.users FROM hifzroom_runtime;
GRANT SELECT (id, role, status, display_name, created_at, updated_at)
  ON public.users TO hifzroom_runtime;
GRANT INSERT (role, status, display_name, auth_provider, auth_subject)
  ON public.users TO hifzroom_runtime;
GRANT UPDATE (status, updated_at) ON public.users TO hifzroom_runtime;
REVOKE SELECT, INSERT ON public.student_profiles FROM hifzroom_runtime;
GRANT SELECT (user_id, age_band, theme_key, created_at)
  ON public.student_profiles TO hifzroom_runtime;
GRANT INSERT (user_id, age_band)
  ON public.student_profiles TO hifzroom_runtime;
REVOKE SELECT, INSERT ON public.teacher_profiles FROM hifzroom_runtime;
GRANT SELECT (user_id, verification_status, verified_at, created_at)
  ON public.teacher_profiles TO hifzroom_runtime;
GRANT INSERT (user_id, verification_status)
  ON public.teacher_profiles TO hifzroom_runtime;
GRANT UPDATE (verification_status, verified_at, verification_notes_private) ON public.teacher_profiles TO hifzroom_runtime;
GRANT SELECT, INSERT ON public.guardian_consents TO hifzroom_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.classrooms TO hifzroom_runtime;
GRANT SELECT ON public.teacher_student_relationships TO hifzroom_runtime;
GRANT UPDATE (classroom_id) ON public.teacher_student_relationships TO hifzroom_runtime;
GRANT SELECT, INSERT ON public.classroom_memberships TO hifzroom_runtime;
GRANT UPDATE (status, joined_at) ON public.classroom_memberships TO hifzroom_runtime;
GRANT SELECT, INSERT ON public.conversations TO hifzroom_runtime;
GRANT SELECT, INSERT ON public.conversation_members TO hifzroom_runtime;
GRANT UPDATE (left_at, joined_at) ON public.conversation_members TO hifzroom_runtime;
GRANT SELECT, INSERT ON public.messages TO hifzroom_runtime;
GRANT SELECT ON public.quran_surahs, public.journey_stages TO hifzroom_runtime;
GRANT SELECT, INSERT ON public.student_journey_progress TO hifzroom_runtime;
GRANT UPDATE (status, started_at, completed_at, approved_by_teacher_id, updated_at) ON public.student_journey_progress TO hifzroom_runtime;
GRANT SELECT, INSERT ON public.memorization_attempts TO hifzroom_runtime;
GRANT UPDATE (status, score, teacher_feedback, reviewed_at, attempt_version) ON public.memorization_attempts TO hifzroom_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.tasks TO hifzroom_runtime;
GRANT SELECT, INSERT, UPDATE ON public.task_assignments TO hifzroom_runtime;
GRANT INSERT ON public.audit_logs TO hifzroom_runtime;
GRANT SELECT, INSERT ON public.talent_review_requests TO hifzroom_runtime;
GRANT UPDATE (status, assigned_teacher_id) ON public.talent_review_requests TO hifzroom_runtime;
GRANT SELECT ON public.talent_review_events TO hifzroom_runtime;
GRANT SELECT, INSERT ON public.talent_review_assessments TO hifzroom_runtime;
GRANT SELECT, INSERT ON public.recitation_audio_assets TO hifzroom_runtime;
GRANT UPDATE (status, uploaded_at, verified_at, duration_seconds, updated_at, memorization_attempt_id)
  ON public.recitation_audio_assets TO hifzroom_runtime;
GRANT INSERT ON public.recitation_audio_access_events TO hifzroom_runtime;

-- Worker access is constrained to audio metadata and its audit stream only.
GRANT USAGE ON SCHEMA public TO hifzroom_worker;
GRANT SELECT ON public.recitation_audio_assets TO hifzroom_worker;
GRANT UPDATE (status, deleted_at, updated_at) ON public.recitation_audio_assets TO hifzroom_worker;
GRANT DELETE ON public.recitation_audio_assets TO hifzroom_worker;
GRANT SELECT, INSERT ON public.recitation_audio_access_events TO hifzroom_worker;
REVOKE DELETE ON public.recitation_audio_access_events FROM hifzroom_worker;

-- users
CREATE POLICY users_select_self_or_admin ON public.users
  FOR SELECT TO hifzroom_runtime
  USING (
    id = private.current_actor_id()
    OR private.is_admin()
    OR private.is_teacher_of(id)
    OR private.has_active_teacher_student_relationship(private.current_actor_id(), id)
    OR private.is_assigned_talent_reviewer(id)
    OR private.shares_active_classroom(id)
  );
CREATE POLICY users_insert_own_onboarding ON public.users
  FOR INSERT TO hifzroom_runtime
  WITH CHECK (
    auth_provider = 'supabase'
    AND auth_subject = private.current_subject()::text
    AND role IN ('student', 'teacher')
    AND status = 'pending'
  );
CREATE POLICY users_update_admin_only ON public.users
  FOR UPDATE TO hifzroom_runtime
  USING (private.is_admin())
  WITH CHECK (private.is_admin());

-- student_profiles
CREATE POLICY student_profiles_select_scope ON public.student_profiles
  FOR SELECT TO hifzroom_runtime
  USING (
    user_id = private.current_actor_id()
    OR private.is_teacher_of(user_id)
    OR private.is_assigned_talent_reviewer(user_id)
    OR private.is_admin()
  );
CREATE POLICY student_profiles_insert_self ON public.student_profiles
  FOR INSERT TO hifzroom_runtime
  WITH CHECK (
    user_id = private.current_actor_id()
    AND EXISTS (SELECT 1 FROM public.users u WHERE u.id = user_id AND u.role = 'student')
  );

-- teacher_profiles
CREATE POLICY teacher_profiles_select_self_or_admin ON public.teacher_profiles
  FOR SELECT TO hifzroom_runtime
  USING (user_id = private.current_actor_id() OR private.is_admin());
CREATE POLICY teacher_profiles_insert_self ON public.teacher_profiles
  FOR INSERT TO hifzroom_runtime
  WITH CHECK (
    user_id = private.current_actor_id()
    AND EXISTS (SELECT 1 FROM public.users u WHERE u.id = user_id AND u.role = 'teacher')
  );
CREATE POLICY teacher_profiles_update_admin ON public.teacher_profiles
  FOR UPDATE TO hifzroom_runtime
  USING (private.is_admin())
  WITH CHECK (private.is_admin());

-- guardian_consents
CREATE POLICY guardian_consents_admin_only ON public.guardian_consents
  FOR ALL TO hifzroom_runtime
  USING (private.is_admin())
  WITH CHECK (private.is_admin());

-- classrooms
CREATE POLICY classrooms_select_related ON public.classrooms
  FOR SELECT TO hifzroom_runtime
  USING (
    owner_teacher_id = private.current_actor_id()
    OR private.is_active_classroom_member(id)
    OR private.has_active_teacher_student_relationship(private.current_actor_id(), owner_teacher_id)
    OR private.is_admin()
  );
CREATE POLICY classrooms_insert_verified_owner ON public.classrooms
  FOR INSERT TO hifzroom_runtime
  WITH CHECK (
    owner_teacher_id = private.current_actor_id()
    AND private.is_active_verified_teacher(owner_teacher_id)
  );
CREATE POLICY classrooms_update_owner_or_admin ON public.classrooms
  FOR UPDATE TO hifzroom_runtime
  USING (private.can_manage_classroom(id) OR private.is_admin())
  WITH CHECK (owner_teacher_id = private.current_actor_id() OR private.is_admin());
CREATE POLICY classrooms_delete_owner_or_admin ON public.classrooms
  FOR DELETE TO hifzroom_runtime
  USING (private.can_manage_classroom(id) OR private.is_admin());

-- teacher_student_relationships
CREATE POLICY teacher_student_relationships_select_parties ON public.teacher_student_relationships
  FOR SELECT TO hifzroom_runtime
  USING (
    student_id = private.current_actor_id()
    OR teacher_id = private.current_actor_id()
    OR private.is_admin()
  );
CREATE POLICY teacher_student_relationships_update_teacher_classroom ON public.teacher_student_relationships
  FOR UPDATE TO hifzroom_runtime
  USING (teacher_id = private.current_actor_id() OR private.is_admin())
  WITH CHECK (
    (teacher_id = private.current_actor_id()
      AND (classroom_id IS NULL OR private.can_manage_classroom(classroom_id)))
    OR private.is_admin()
  );

-- classroom_memberships
CREATE POLICY classroom_memberships_select_scope ON public.classroom_memberships
  FOR SELECT TO hifzroom_runtime
  USING (
    user_id = private.current_actor_id()
    OR private.can_manage_classroom(classroom_id)
    OR private.is_active_classroom_member(classroom_id)
    OR private.is_admin()
  );
CREATE POLICY classroom_memberships_insert_scope ON public.classroom_memberships
  FOR INSERT TO hifzroom_runtime
  WITH CHECK (
    (
      user_id = private.current_actor_id()
      AND status = 'pending'
      AND EXISTS (
        SELECT 1 FROM public.classrooms c
        WHERE c.id = classroom_id
          AND c.status = 'active'
          AND private.has_active_teacher_student_relationship(user_id, c.owner_teacher_id)
      )
    )
    OR (
      private.can_manage_classroom(classroom_id)
      AND (
        user_id = private.current_actor_id()
        OR private.has_active_teacher_student_relationship(user_id, private.current_actor_id())
      )
    )
    OR private.is_admin()
  );
CREATE POLICY classroom_memberships_update_owner ON public.classroom_memberships
  FOR UPDATE TO hifzroom_runtime
  USING (private.can_manage_classroom(classroom_id) OR private.is_admin())
  WITH CHECK (private.can_manage_classroom(classroom_id) OR private.is_admin());

-- conversations
CREATE POLICY conversations_select_scope ON public.conversations
  FOR SELECT TO hifzroom_runtime
  USING (
    private.can_access_conversation(id)
    OR (type = 'classroom_group' AND private.can_manage_classroom(classroom_id))
    OR (
      type = 'teacher_student_private'
      AND private.current_actor_id() IN (student_id, teacher_id)
      AND private.has_active_teacher_student_relationship(student_id, teacher_id)
    )
    OR private.is_admin()
  );
CREATE POLICY conversations_insert_scope ON public.conversations
  FOR INSERT TO hifzroom_runtime
  WITH CHECK (
    (
      type = 'classroom_group'
      AND private.can_manage_classroom(classroom_id)
      AND student_id IS NULL AND teacher_id IS NULL
    )
    OR (
      type = 'teacher_student_private'
      AND classroom_id IS NULL
      AND private.current_actor_id() IN (student_id, teacher_id)
      AND private.has_active_teacher_student_relationship(student_id, teacher_id)
    )
  );

-- conversation_members
CREATE POLICY conversation_members_select_scope ON public.conversation_members
  FOR SELECT TO hifzroom_runtime
  USING (
    user_id = private.current_actor_id()
    OR EXISTS (
      SELECT 1 FROM public.conversations c
      WHERE c.id = conversation_id
        AND c.type = 'classroom_group'
        AND private.can_manage_classroom(c.classroom_id)
    )
    OR private.can_access_conversation(conversation_id)
  );
CREATE POLICY conversation_members_insert_scope ON public.conversation_members
  FOR INSERT TO hifzroom_runtime
  WITH CHECK (private.can_manage_conversation_member(conversation_id, user_id));
CREATE POLICY conversation_members_update_manager ON public.conversation_members
  FOR UPDATE TO hifzroom_runtime
  USING (private.can_manage_conversation_member(conversation_id, user_id))
  WITH CHECK (private.can_manage_conversation_member(conversation_id, user_id));

-- messages
CREATE POLICY messages_select_members ON public.messages
  FOR SELECT TO hifzroom_runtime
  USING (private.can_access_conversation(conversation_id));
CREATE POLICY messages_insert_member_sender ON public.messages
  FOR INSERT TO hifzroom_runtime
  WITH CHECK (
    sender_id = private.current_actor_id()
    AND private.can_access_conversation(conversation_id)
  );

-- public Quran reference data is authenticated-read only.
CREATE POLICY quran_surahs_read_authenticated ON public.quran_surahs
  FOR SELECT TO hifzroom_runtime USING (true);
CREATE POLICY journey_stages_read_authenticated ON public.journey_stages
  FOR SELECT TO hifzroom_runtime USING (true);

-- student journey
CREATE POLICY journey_progress_select_owner_or_teacher ON public.student_journey_progress
  FOR SELECT TO hifzroom_runtime
  USING (
    student_id = private.current_actor_id()
    OR private.is_teacher_of(student_id)
  );
CREATE POLICY journey_progress_insert_initial ON public.student_journey_progress
  FOR INSERT TO hifzroom_runtime
  WITH CHECK (
    student_id = private.current_actor_id()
    AND approved_by_teacher_id IS NULL
    AND completed_at IS NULL
    AND EXISTS (
      SELECT 1
      FROM public.journey_stages AS stage
      WHERE stage.id = stage_id
        AND stage.is_active
        AND (
          (stage.stage_number = 1 AND status = 'available')
          OR (stage.stage_number > 1 AND status = 'locked')
        )
    )
  );
CREATE POLICY journey_progress_update_student ON public.student_journey_progress
  FOR UPDATE TO hifzroom_runtime
  USING (student_id = private.current_actor_id())
  WITH CHECK (
    student_id = private.current_actor_id()
    AND status IN ('locked', 'available', 'in_progress', 'submitted', 'needs_revision')
    AND approved_by_teacher_id IS NULL
    AND completed_at IS NULL
  );
CREATE POLICY journey_progress_update_teacher ON public.student_journey_progress
  FOR UPDATE TO hifzroom_runtime
  USING (private.is_teacher_of(student_id))
  WITH CHECK (
    private.is_teacher_of(student_id)
    AND (
      (status = 'completed' AND approved_by_teacher_id = private.current_actor_id())
      OR (status = 'needs_revision' AND approved_by_teacher_id IS NULL AND completed_at IS NULL)
    )
  );

-- memorization attempts
CREATE POLICY memorization_attempts_select_owner_assignee ON public.memorization_attempts
  FOR SELECT TO hifzroom_runtime
  USING (
    student_id = private.current_actor_id()
    OR (
      teacher_id = private.current_actor_id()
      AND private.has_active_teacher_student_relationship(student_id, teacher_id)
    )
  );
CREATE POLICY memorization_attempts_insert_student ON public.memorization_attempts
  FOR INSERT TO hifzroom_runtime
  WITH CHECK (
    student_id = private.current_actor_id()
    AND status = 'submitted'
    AND teacher_id IS NOT NULL
    AND private.has_active_teacher_student_relationship(student_id, teacher_id)
    AND EXISTS (
      SELECT 1 FROM public.student_journey_progress p
      WHERE p.id = progress_id AND p.student_id = student_id AND p.status = 'in_progress'
    )
  );
CREATE POLICY memorization_attempts_update_assigned_teacher ON public.memorization_attempts
  FOR UPDATE TO hifzroom_runtime
  USING (
    teacher_id = private.current_actor_id()
    AND status = 'submitted'
    AND private.has_active_teacher_student_relationship(student_id, teacher_id)
  )
  WITH CHECK (
    teacher_id = private.current_actor_id()
    AND status IN ('passed', 'needs_revision', 'rejected')
    AND private.has_active_teacher_student_relationship(student_id, teacher_id)
  );

-- tasks and assignments: constrained in preparation for their API module.
CREATE POLICY tasks_select_scope ON public.tasks
  FOR SELECT TO hifzroom_runtime
  USING (private.can_access_task(id));
CREATE POLICY tasks_insert_teacher ON public.tasks
  FOR INSERT TO hifzroom_runtime
  WITH CHECK (
    created_by_teacher_id = private.current_actor_id()
    AND private.can_manage_classroom(classroom_id)
  );
CREATE POLICY tasks_update_teacher ON public.tasks
  FOR UPDATE TO hifzroom_runtime
  USING (private.can_manage_task(id))
  WITH CHECK (created_by_teacher_id = private.current_actor_id() AND private.can_manage_classroom(classroom_id));
CREATE POLICY tasks_delete_teacher ON public.tasks
  FOR DELETE TO hifzroom_runtime
  USING (created_by_teacher_id = private.current_actor_id() AND private.can_manage_classroom(classroom_id));

CREATE POLICY task_assignments_select_scope ON public.task_assignments
  FOR SELECT TO hifzroom_runtime
  USING (student_id = private.current_actor_id() OR private.can_manage_task(task_id));
CREATE POLICY task_assignments_insert_teacher ON public.task_assignments
  FOR INSERT TO hifzroom_runtime
  WITH CHECK (
    private.can_manage_task(task_id)
    AND private.has_active_teacher_student_relationship(student_id, private.current_actor_id())
  );
CREATE POLICY task_assignments_update_teacher ON public.task_assignments
  FOR UPDATE TO hifzroom_runtime
  USING (private.can_manage_task(task_id))
  WITH CHECK (private.can_manage_task(task_id));

-- Private moderation records remain inaccessible until a dedicated workflow is implemented.
-- audit_logs are append-only from the authenticated request context.
CREATE POLICY audit_logs_insert_actor_only ON public.audit_logs
  FOR INSERT TO hifzroom_runtime
  WITH CHECK (actor_id = private.current_actor_id());

-- talent review
CREATE POLICY talent_review_requests_select_scope ON public.talent_review_requests
  FOR SELECT TO hifzroom_runtime
  USING (
    student_id = private.current_actor_id()
    OR assigned_teacher_id = private.current_actor_id()
    OR private.is_admin()
  );
CREATE POLICY talent_review_requests_insert_student ON public.talent_review_requests
  FOR INSERT TO hifzroom_runtime
  WITH CHECK (
    student_id = private.current_actor_id()
    AND status IN ('draft', 'submitted')
    AND assigned_teacher_id IS NULL
  );
CREATE POLICY talent_review_requests_update_lifecycle ON public.talent_review_requests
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
      private.is_active_verified_teacher()
      AND (
        (
          assigned_teacher_id = private.current_actor_id()
          AND status IN ('technically_approved', 'technically_rejected')
        )
        OR (
          assigned_teacher_id IS NULL
          AND status = 'needs_resubmission'
        )
      )
    )
  );

-- Trigger-only event writes; no direct INSERT/UPDATE/DELETE grant exists for runtime.
CREATE POLICY talent_review_events_select_admin ON public.talent_review_events
  FOR SELECT TO hifzroom_runtime
  USING (private.is_admin());

CREATE POLICY talent_review_assessments_select_scope ON public.talent_review_assessments
  FOR SELECT TO hifzroom_runtime
  USING (
    private.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.talent_review_requests tr
      WHERE tr.id = request_id
        AND (tr.student_id = private.current_actor_id() OR tr.assigned_teacher_id = private.current_actor_id())
    )
  );
CREATE POLICY talent_review_assessments_insert_assigned_teacher ON public.talent_review_assessments
  FOR INSERT TO hifzroom_runtime
  WITH CHECK (
    teacher_id = private.current_actor_id()
    AND private.is_active_verified_teacher(teacher_id)
    AND EXISTS (
      SELECT 1 FROM public.talent_review_requests tr
      WHERE tr.id = request_id
        AND tr.status = 'assigned'
        AND tr.assigned_teacher_id = teacher_id
        AND tr.version = request_version
    )
  );

-- Private recitation audio: students own uploads; a verified assigned teacher may play them.
CREATE POLICY recitation_audio_assets_select_scope ON public.recitation_audio_assets
  FOR SELECT TO hifzroom_runtime
  USING (private.can_access_audio(id) OR student_id = private.current_actor_id());
CREATE POLICY recitation_audio_assets_insert_student ON public.recitation_audio_assets
  FOR INSERT TO hifzroom_runtime
  WITH CHECK (
    student_id = private.current_actor_id()
    AND status = 'upload_pending'
    AND (
      (
        purpose = 'memorization'
        AND progress_id IS NOT NULL
        AND talent_review_request_id IS NULL
        AND EXISTS (
          SELECT 1 FROM public.student_journey_progress p
          WHERE p.id = progress_id
            AND p.student_id = student_id
            AND p.status = 'in_progress'
        )
        AND private.has_active_teacher_student_relationship(student_id, assigned_teacher_id)
      )
      OR (
        purpose = 'talent_review'
        AND progress_id IS NULL
        AND talent_review_request_id IS NOT NULL
        AND EXISTS (
          SELECT 1 FROM public.talent_review_requests tr
          WHERE tr.id = talent_review_request_id
            AND tr.student_id = student_id
            AND tr.status IN ('draft', 'submitted', 'needs_resubmission', 'assigned')
            AND (assigned_teacher_id IS NULL OR assigned_teacher_id = tr.assigned_teacher_id)
        )
      )
    )
  );
CREATE POLICY recitation_audio_assets_update_owner ON public.recitation_audio_assets
  FOR UPDATE TO hifzroom_runtime
  USING (
    student_id = private.current_actor_id()
    AND status IN ('upload_pending', 'ready', 'rejected', 'deletion_pending')
  )
  WITH CHECK (
    student_id = private.current_actor_id()
    AND status IN ('ready', 'rejected', 'deletion_pending')
  );

-- Worker can inspect and expire audio metadata, but has no access to users, rooms or messages.
CREATE POLICY recitation_audio_assets_worker_select ON public.recitation_audio_assets
  FOR SELECT TO hifzroom_worker USING (true);
CREATE POLICY recitation_audio_assets_worker_update ON public.recitation_audio_assets
  FOR UPDATE TO hifzroom_worker USING (status IN ('ready', 'rejected', 'upload_pending', 'deletion_pending'))
  WITH CHECK (status = 'deleted');
CREATE POLICY recitation_audio_assets_worker_delete ON public.recitation_audio_assets
  FOR DELETE TO hifzroom_worker USING (status = 'deleted' AND retention_expires_at <= now());
CREATE POLICY recitation_audio_events_insert_actor ON public.recitation_audio_access_events
  FOR INSERT TO hifzroom_runtime
  WITH CHECK (
    actor_user_id = private.current_actor_id()
    AND event_type IN (
      'upload_intent_created', 'upload_verified', 'upload_rejected',
      'playback_url_issued', 'deletion_requested'
    )
    AND EXISTS (
      SELECT 1 FROM public.recitation_audio_assets AS asset
      WHERE asset.id = asset_id
        AND (
          asset.student_id = private.current_actor_id()
          OR private.can_access_audio(asset.id)
        )
    )
  );
CREATE POLICY recitation_audio_events_worker_select ON public.recitation_audio_access_events
  FOR SELECT TO hifzroom_worker USING (true);
CREATE POLICY recitation_audio_events_worker_insert ON public.recitation_audio_access_events
  FOR INSERT TO hifzroom_worker
  WITH CHECK (
    (
      event_type = 'retention_purge'
      AND actor_user_id IS NULL
      AND EXISTS (
        SELECT 1 FROM public.recitation_audio_assets asset
        WHERE asset.id = asset_id AND asset.status = 'deleted'
      )
    )
    OR (
      event_type = 'deleted_by_owner'
      AND EXISTS (
        SELECT 1 FROM public.recitation_audio_assets asset
        WHERE asset.id = asset_id
          AND asset.student_id = actor_user_id
          AND asset.status = 'deleted'
      )
    )
  );
DROP POLICY IF EXISTS recitation_audio_events_worker_delete ON public.recitation_audio_access_events;

-- No runtime access to legacy generic media assets or moderation reports.
REVOKE ALL ON public.media_assets, public.moderation_reports FROM hifzroom_runtime;
REVOKE INSERT, UPDATE, DELETE ON public.talent_review_events FROM hifzroom_runtime;
REVOKE UPDATE, DELETE ON public.audit_logs FROM hifzroom_runtime;
REVOKE UPDATE, DELETE ON public.talent_review_assessments FROM hifzroom_runtime;
REVOKE UPDATE, DELETE ON public.recitation_audio_access_events FROM hifzroom_runtime;

-- Keep the audit trigger restricted to the dedicated worker database role.
COMMENT ON ROLE hifzroom_api_login IS 'Provision LOGIN/password out of band; may SET ROLE hifzroom_runtime only.';
COMMENT ON ROLE hifzroom_worker_login IS 'Provision LOGIN/password out of band; may SET ROLE hifzroom_worker only.';
