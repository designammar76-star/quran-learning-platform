export type AppNavigationMode = 'auth' | 'setup' | 'pending' | 'unavailable' | 'student' | 'teacher' | 'admin' | 'talentReview';

export type AccountFlowState =
  | 'checking'
  | 'signed_out'
  | 'not_linked'
  | 'linked'
  | 'unconfigured'
  | 'unavailable';

export type NavigationAccount = {
  role: string;
  accountStatus: string;
  accountReadiness: string;
};

export function resolveAppNavigationMode(input: {
  hasSession: boolean;
  accountFlowState: AccountFlowState;
  account: NavigationAccount | null;
}): AppNavigationMode {
  const { hasSession, accountFlowState, account } = input;

  if (!hasSession) return 'auth';
  if (accountFlowState === 'not_linked') return 'setup';
  if (accountFlowState !== 'linked') return 'unavailable';

  if (
    account?.role === 'student' &&
    (account.accountStatus === 'pending' || account.accountStatus === 'active') &&
    account.accountReadiness === 'guardian_consent_required'
  ) {
    return 'talentReview';
  }

  if (
    account?.accountStatus === 'active' &&
    account.accountReadiness === 'ready_for_role_authorization' &&
    account.role === 'student'
  ) {
    return 'student';
  }

  if (
    account?.accountStatus === 'active' &&
    account.accountReadiness === 'ready_for_role_authorization' &&
    account.role === 'teacher'
  ) {
    return 'teacher';
  }

  if (
    account?.accountStatus === 'active' &&
    account.accountReadiness === 'ready_for_role_authorization' &&
    account.role === 'admin'
  ) {
    return 'admin';
  }

  return 'pending';
}
