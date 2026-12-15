-- Stable message idempotency and indexed cursor pagination.
ALTER TABLE messages ADD COLUMN IF NOT EXISTS idempotency_key UUID;
CREATE UNIQUE INDEX IF NOT EXISTS messages_sender_idempotency_idx
  ON messages (conversation_id, sender_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;
CREATE INDEX IF NOT EXISTS messages_conversation_cursor_idx
  ON messages (conversation_id, created_at ASC, id ASC)
  WHERE deleted_at IS NULL;
