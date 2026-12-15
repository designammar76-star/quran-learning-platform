-- Query-path indexes for room membership and chronological conversation history.
-- The underlying classroom, membership, conversation and message tables are
-- already present in the immutable foundation schema.
CREATE INDEX IF NOT EXISTS classroom_memberships_room_status_idx
  ON classroom_memberships (classroom_id, status, user_id);

CREATE INDEX IF NOT EXISTS conversation_members_active_user_idx
  ON conversation_members (user_id, conversation_id)
  WHERE left_at IS NULL;

CREATE INDEX IF NOT EXISTS messages_conversation_timeline_idx
  ON messages (conversation_id, created_at DESC, id DESC)
  WHERE deleted_at IS NULL;
