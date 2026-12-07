export interface CodeExchangeOutcome {
  error: unknown | null;
}

interface ExchangeEntry {
  promise: Promise<CodeExchangeOutcome>;
  settled: boolean;
}

/**
 * Deduplicates PKCE callback exchanges across effect replays/remounts.
 * Completed entries are retained in a small FIFO cache because authorization
 * codes are one-time credentials and must not be exchanged again.
 */
export function createCodeExchangeOnce(
  exchange: (code: string) => Promise<CodeExchangeOutcome>,
  maxEntries = 8,
): (code: string) => Promise<CodeExchangeOutcome> {
  if (!Number.isInteger(maxEntries) || maxEntries < 1) {
    throw new Error('The code exchange cache size must be a positive integer.');
  }

  const entries = new Map<string, ExchangeEntry>();

  function pruneCompletedEntries(): void {
    while (entries.size > maxEntries) {
      let removed = false;

      for (const [key, entry] of entries) {
        if (entry.settled) {
          entries.delete(key);
          removed = true;
          break;
        }
      }

      // Never evict an in-flight exchange; it must remain deduplicated.
      if (!removed) return;
    }
  }

  return (code: string): Promise<CodeExchangeOutcome> => {
    if (!code) {
      return Promise.resolve({
        error: new Error('An authorization code is required.'),
      });
    }

    const existing = entries.get(code);
    if (existing) return existing.promise;

    const entry = {
      promise: Promise.resolve({ error: null }) as Promise<CodeExchangeOutcome>,
      settled: false,
    };

    entry.promise = Promise.resolve()
      .then(() => exchange(code))
      .catch((error: unknown) => ({ error }));

    entries.set(code, entry);

    void entry.promise.then(() => {
      entry.settled = true;
      pruneCompletedEntries();
    });

    return entry.promise;
  };
}
