-- Repair assignment invariant for assigned -> needs_resubmission; keep migration 003 immutable.
CREATE OR REPLACE FUNCTION validate_talent_review_request()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE allowed_transition BOOLEAN := FALSE;
BEGIN
 IF TG_OP = 'INSERT' THEN
  IF NEW.status NOT IN ('draft','submitted') OR NEW.assigned_teacher_id IS NOT NULL THEN RAISE EXCEPTION 'Talent review requests must start unassigned as draft or submitted.' USING ERRCODE='23514'; END IF;
  IF NOT EXISTS (SELECT 1 FROM users u JOIN student_profiles sp ON sp.user_id=u.id WHERE u.id=NEW.student_id AND u.role='student') THEN RAISE EXCEPTION 'Talent review request owner must be a student with a complete profile.' USING ERRCODE='23514'; END IF;
  IF NEW.status='submitted' THEN NEW.submitted_at:=now(); END IF;
  NEW.version:=1; NEW.updated_at:=now(); RETURN NEW;
 END IF;
 IF NEW.student_id<>OLD.student_id OR NEW.created_at<>OLD.created_at THEN RAISE EXCEPTION 'Talent review request ownership and creation time are immutable.' USING ERRCODE='23514'; END IF;
 IF NEW.status IS DISTINCT FROM OLD.status THEN
  allowed_transition:=(OLD.status='draft' AND NEW.status IN ('submitted','withdrawn'))
   OR (OLD.status='submitted' AND NEW.status IN ('assigned','withdrawn'))
   OR (OLD.status='assigned' AND NEW.status IN ('needs_resubmission','technically_approved','technically_rejected','withdrawn'))
   OR (OLD.status='needs_resubmission' AND NEW.status IN ('submitted','withdrawn'))
   OR (OLD.status='technically_approved' AND NEW.status IN ('publication_pending','withdrawn'))
   OR (OLD.status='technically_rejected' AND NEW.status='withdrawn')
   OR (OLD.status='publication_pending' AND NEW.status IN ('published','withdrawn'))
   OR (OLD.status='published' AND NEW.status='withdrawn');
  IF NOT allowed_transition THEN RAISE EXCEPTION 'Invalid talent review status transition: % -> %.',OLD.status,NEW.status USING ERRCODE='23514'; END IF;
 END IF;
 IF NEW.status='submitted' AND OLD.status IN ('draft','needs_resubmission') THEN
  NEW.submitted_at:=now(); NEW.assigned_teacher_id:=NULL; NEW.assigned_at:=NULL;
 ELSIF NEW.status='needs_resubmission' AND OLD.status='assigned' THEN
  NEW.assigned_teacher_id:=NULL; NEW.assigned_at:=NULL;
 END IF;
 IF NEW.status='assigned' AND NEW.assigned_teacher_id IS NULL THEN RAISE EXCEPTION 'An assigned talent review request must have an assigned teacher.' USING ERRCODE='23514'; END IF;
 IF NEW.assigned_teacher_id IS NOT NULL AND NEW.assigned_teacher_id IS DISTINCT FROM OLD.assigned_teacher_id THEN
  IF NOT EXISTS (SELECT 1 FROM users u JOIN teacher_profiles tp ON tp.user_id=u.id WHERE u.id=NEW.assigned_teacher_id AND u.role='teacher' AND u.status='active' AND tp.verification_status='approved' AND tp.verified_at IS NOT NULL) THEN RAISE EXCEPTION 'Assigned reviewer must be an active, verified teacher.' USING ERRCODE='23514'; END IF;
  NEW.assigned_at:=now();
 END IF;
 IF NEW.status='withdrawn' THEN NEW.withdrawn_at:=COALESCE(NEW.withdrawn_at,now()); ELSE NEW.withdrawn_at:=NULL; END IF;
 NEW.version:=OLD.version+1; NEW.updated_at:=now(); RETURN NEW;
END;
$$;
