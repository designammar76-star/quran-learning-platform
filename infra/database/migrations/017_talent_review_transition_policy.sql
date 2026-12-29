-- Keep the assigned-teacher transition explicit at the RLS boundary.
-- TalentReviewsService locks the authenticated teacher and verified profile before
-- issuing this update. The policy re-checks current active/verified status without
-- taking a second row lock from inside the WITH CHECK expression.
--
-- Migration 004 clears assigned_teacher_id on needs_resubmission. Permit both the
-- pre-trigger and post-trigger tuple shapes; the table CHECK constraint enforces
-- that the persisted needs_resubmission row is unassigned.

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
      private.is_active_verified_teacher(private.current_actor_id())
      AND (
        (
          assigned_teacher_id = private.current_actor_id()
          AND status IN ('needs_resubmission', 'technically_approved', 'technically_rejected')
        )
        OR (
          assigned_teacher_id IS NULL
          AND status = 'needs_resubmission'
        )
      )
    )
  );
