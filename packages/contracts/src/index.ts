export type UserRole = 'student' | 'teacher' | 'admin';
export type AccountStatus = 'pending' | 'active' | 'suspended' | 'closed';
export type ClassroomType = 'group' | 'individual';
export type MembershipStatus = 'pending' | 'active' | 'rejected' | 'removed';
export type ConversationType = 'classroom_group' | 'teacher_student_private';
export type JourneyStageStatus =
  | 'locked'
  | 'available'
  | 'in_progress'
  | 'submitted'
  | 'needs_revision'
  | 'passed_pending_approval'
  | 'completed';

export interface AuthenticatedUser {
  id: string;
  role: UserRole;
}

export interface ApiError {
  code: string;
  message: string;
  requestId: string;
  details?: Record<string, unknown>;
}

export type TalentReviewStatus =
  | 'draft'
  | 'submitted'
  | 'assigned'
  | 'needs_resubmission'
  | 'technically_approved'
  | 'technically_rejected'
  | 'publication_pending'
  | 'published'
  | 'withdrawn';

export type TalentReviewGateResult = 'pass' | 'fail';

export type TalentReviewDecision =
  | 'technically_approved'
  | 'needs_resubmission'
  | 'technically_rejected';

export interface TalentReviewScores {
  accuracy: number;
  clarity: number;
  performance: number;
  etiquette: number;
}

export interface TalentReviewGates {
  makharij: TalentReviewGateResult;
  tajweed: TalentReviewGateResult;
}

/**
 * Shared API boundary for a teacher's manual assessment.
 * This contract intentionally contains no audio URL, storage key, or guardian-approval field.
 */
export interface TalentReviewAssessment {
  scores: TalentReviewScores;
  gates: TalentReviewGates;
  feedback: string;
  decision: TalentReviewDecision;
}

export interface TalentReviewSummary {
  id: string;
  status: TalentReviewStatus;
  submittedAt: string;
  updatedAt: string;
}

