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
