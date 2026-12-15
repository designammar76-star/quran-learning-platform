-- Distinguish a review decision that returns work to the student from a reviewer reassignment.
-- Migration 003 is immutable after deployment; replace only the event trigger function.

CREATE OR REPLACE FUNCTION record_talent_review_event()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  actor_value TEXT;
  event_value VARCHAR(40);
BEGIN
  actor_value := NULLIF(current_setting('app.actor_id', TRUE), '');

  IF TG_OP = 'INSERT' THEN
    event_value := CASE WHEN NEW.status = 'submitted' THEN 'submitted' ELSE 'created' END;
    INSERT INTO talent_review_events (
      request_id, actor_id, event_type, from_status, to_status,
      from_teacher_id, to_teacher_id, metadata
    ) VALUES (
      NEW.id, NULLIF(actor_value, '')::uuid, event_value, NULL, NEW.status,
      NULL, NEW.assigned_teacher_id, jsonb_build_object('version', NEW.version)
    );
    RETURN NEW;
  END IF;

  IF NEW.status IS DISTINCT FROM OLD.status
     OR NEW.assigned_teacher_id IS DISTINCT FROM OLD.assigned_teacher_id THEN
    event_value := CASE
      WHEN NEW.status = 'withdrawn' THEN 'withdrawn'
      WHEN NEW.status = 'submitted' THEN 'submitted'
      -- Migration 004 clears the previous teacher when the student must resubmit.
      -- That is a lifecycle status change, not a transfer to another reviewer.
      WHEN NEW.status = 'needs_resubmission' THEN 'status_changed'
      WHEN NEW.status = 'assigned' AND OLD.assigned_teacher_id IS NULL THEN 'assigned'
      WHEN NEW.assigned_teacher_id IS DISTINCT FROM OLD.assigned_teacher_id THEN 'reassigned'
      ELSE 'status_changed'
    END;

    INSERT INTO talent_review_events (
      request_id, actor_id, event_type, from_status, to_status,
      from_teacher_id, to_teacher_id, metadata
    ) VALUES (
      NEW.id, NULLIF(actor_value, '')::uuid, event_value, OLD.status, NEW.status,
      OLD.assigned_teacher_id, NEW.assigned_teacher_id,
      jsonb_build_object('version', NEW.version)
    );
  END IF;
  RETURN NEW;
END;
$$;
