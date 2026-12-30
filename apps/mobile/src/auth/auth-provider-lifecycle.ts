export interface AuthProviderLifecycleGuard {
  captureAuthEventRevision(): number;
  markAuthEvent(): void;
  isActive(): boolean;
  isInitialSessionCurrent(capturedRevision: number): boolean;
  dispose(): void;
}

/**
 * Coordinates AuthProvider's asynchronous startup work with auth events and
 * React effect teardown. A newer auth event supersedes an older getSession
 * snapshot, and disposed effects can no longer apply asynchronous results.
 */
export function createAuthProviderLifecycleGuard(): AuthProviderLifecycleGuard {
  let active = true;
  let authEventRevision = 0;

  return {
    captureAuthEventRevision: () => authEventRevision,
    markAuthEvent: () => {
      if (active) authEventRevision += 1;
    },
    isActive: () => active,
    isInitialSessionCurrent: (capturedRevision) =>
      active && capturedRevision === authEventRevision,
    dispose: () => {
      active = false;
    },
  };
}
