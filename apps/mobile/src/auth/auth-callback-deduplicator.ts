export type AuthCallbackOperation = () => Promise<void>;

export interface AuthCallbackDeduplicator {
  run(key: string, operation: AuthCallbackOperation): Promise<void>;
}

/**
 * Prevents one-time Supabase redirect credentials from being exchanged more
 * than once when the same deep link is delivered through multiple lifecycle
 * paths (for example, initial URL plus a URL event or an effect replay).
 *
 * Pending operations are shared. Successful credentials are retained in a
 * bounded in-memory cache; failed operations are removed so the user can retry.
 */
export function createAuthCallbackDeduplicator(
  maxCompletedCallbacks = 64,
): AuthCallbackDeduplicator {
  if (!Number.isSafeInteger(maxCompletedCallbacks) || maxCompletedCallbacks < 1) {
    throw new RangeError('maxCompletedCallbacks must be a positive safe integer.');
  }

  const inFlight = new Map<string, Promise<void>>();
  const completed = new Map<string, true>();

  return {
    run(rawKey, operation) {
      const key = rawKey.trim();
      if (!key) return Promise.reject(new Error('AUTH_CALLBACK_KEY_REQUIRED'));

      if (completed.has(key)) return Promise.resolve();

      const existing = inFlight.get(key);
      if (existing) return existing;

      const pending = Promise.resolve()
        .then(operation)
        .then(() => {
          completed.set(key, true);
          while (completed.size > maxCompletedCallbacks) {
            const oldestKey = completed.keys().next().value;
            if (oldestKey === undefined) break;
            completed.delete(oldestKey);
          }
        })
        .finally(() => {
          if (inFlight.get(key) === pending) inFlight.delete(key);
        });

      inFlight.set(key, pending);
      return pending;
    },
  };
}
