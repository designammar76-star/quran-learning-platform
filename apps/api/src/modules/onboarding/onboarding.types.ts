export type OnboardingRole = 'student' | 'teacher';
export type StudentAgeBand = '6-9' | '10-13' | '14-18';

export interface CreatePlatformAccountInput {
  role: OnboardingRole;
  displayName: string;
  ageBand?: StudentAgeBand;
}

export interface OnboardingAccountResult {
  id: string;
  role: OnboardingRole;
  accountStatus: 'pending' | 'active' | 'suspended' | 'closed';
  created: boolean;
}
