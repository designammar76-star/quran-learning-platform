-- Keep private pair membership creation atomic without granting broad
-- cross-user INSERT/UPDATE access to the runtime role. The helper validates
-- the verified actor and relationship before writing exactly the two pair members.

CREATE OR REPLACE FUNCTION private.ensure_private_conversation_members(
  p_conversation_id uuid,
  p_student_id uuid,
  p_teacher_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, private
AS $$
DECLARE
  actor_id uuid;
  conversation_student_id uuid;
  conversation_teacher_id uuid;
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_catalog.pg_roles AS login_role
    WHERE login_role.rolname = session_user
      AND login_role.rolsuper
  ) AND NOT pg_has_role(session_user, 'hifzroom_runtime', 'MEMBER') THEN
    RAISE EXCEPTION 'Only the restricted API runtime may manage private conversation membership.'
      USING ERRCODE = '42501';
  END IF;

  actor_id := private.current_actor_id();
  IF actor_id IS NULL
     OR actor_id NOT IN (p_student_id, p_teacher_id)
     OR p_student_id = p_teacher_id THEN
    RAISE EXCEPTION 'The authenticated actor is not a participant in this private conversation.'
      USING ERRCODE = '42501';
  END IF;

  SELECT c.student_id, c.teacher_id
    INTO conversation_student_id, conversation_teacher_id
  FROM public.conversations AS c
  WHERE c.id = p_conversation_id
    AND c.type = 'teacher_student_private'
  FOR UPDATE;

  IF NOT FOUND
     OR conversation_student_id IS DISTINCT FROM p_student_id
     OR conversation_teacher_id IS DISTINCT FROM p_teacher_id
     OR NOT private.has_active_teacher_student_relationship(p_student_id, p_teacher_id) THEN
    RAISE EXCEPTION 'The private conversation pair is no longer eligible.'
      USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.conversation_members (conversation_id, user_id)
  VALUES (p_conversation_id, p_student_id), (p_conversation_id, p_teacher_id)
  ON CONFLICT (conversation_id, user_id) DO UPDATE
    SET left_at = NULL,
        joined_at = CASE
          WHEN public.conversation_members.left_at IS NOT NULL THEN now()
          ELSE public.conversation_members.joined_at
        END;
END;
$$;

REVOKE ALL ON FUNCTION private.ensure_private_conversation_members(uuid, uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.ensure_private_conversation_members(uuid, uuid, uuid)
  TO hifzroom_runtime;
