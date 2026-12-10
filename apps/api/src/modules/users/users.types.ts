export type PlatformRole = 'student' | 'teacher' | 'admin';
export type AccountReadiness =
  | 'pending_account' | 'suspended' | 'closed' | 'profile_incomplete'
  | 'guardian_consent_required' | 'teacher_verification_pending'
  | 'ready_for_role_authorization' | 'unsupported_role';

export interface CurrentPlatformAccount {
  id: string;
  role: PlatformRole;
  accountStatus: 'pending' | 'active' | 'suspended' | 'closed';
  displayName: string;
  accountReadiness: AccountReadiness;
  profile: { ageBand?: '6-9' | '10-13' | '14-18'; themeKey?: string };
}
