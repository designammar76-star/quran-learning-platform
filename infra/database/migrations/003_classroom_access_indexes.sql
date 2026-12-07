-- Index the ownership and membership paths used by classroom authorization.
-- No existing rows or membership states are changed by this migration.

CREATE INDEX IF NOT EXISTS classrooms_owner_created_id_idx
  ON classrooms (owner_teacher_id, created_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS classroom_memberships_classroom_status_created_idx
  ON classroom_memberships (classroom_id, status, created_at ASC, id ASC);

CREATE INDEX IF NOT EXISTS classroom_memberships_user_status_created_idx
  ON classroom_memberships (user_id, status, created_at DESC, classroom_id);

CREATE INDEX IF NOT EXISTS teacher_student_relationships_active_classroom_pair_idx
  ON teacher_student_relationships (teacher_id, student_id, classroom_id)
  WHERE status = 'active';
