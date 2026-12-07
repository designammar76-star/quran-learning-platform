-- Index only the authorization and chronological message paths used by messaging.
-- No messages, conversations, or membership state are changed by this migration.

CREATE INDEX IF NOT EXISTS conversation_members_active_user_idx
  ON conversation_members (user_id, conversation_id)
  WHERE left_at IS NULL;

CREATE INDEX IF NOT EXISTS messages_conversation_created_id_idx
  ON messages (conversation_id, created_at DESC, id DESC)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS teacher_student_active_classroom_pair_idx
  ON teacher_student_relationships (student_id, teacher_id, classroom_id)
  WHERE status = 'active';
