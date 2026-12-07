export interface SecureStorageBackend {
  getItemAsync(key: string): Promise<string | null>;
  setItemAsync(key: string, value: string): Promise<void>;
  deleteItemAsync(key: string): Promise<void>;
}

interface SessionManifest {
  version: 1;
  generation: string;
  chunks: number;
}

const STORAGE_PREFIX = 'quran-auth-session-v1';
const MANIFEST_VERSION = 1 as const;
const MAX_CHUNK_BYTES = 1400;
const MAX_CHUNKS = 64;

let generationSequence = 0;

function utf8BytesForCodePoint(codePoint: number): number {
  if (codePoint <= 0x7f) return 1;
  if (codePoint <= 0x7ff) return 2;
  if (codePoint <= 0xffff) return 3;
  return 4;
}

function splitUtf8(value: string): string[] {
  if (value.length === 0) return [''];

  const chunks: string[] = [];
  let current = '';
  let currentBytes = 0;

  for (const character of value) {
    const codePoint = character.codePointAt(0);
    if (codePoint === undefined) {
      throw new Error('Unable to encode secure session storage value.');
    }

    const characterBytes = utf8BytesForCodePoint(codePoint);
    if (currentBytes + characterBytes > MAX_CHUNK_BYTES && current.length > 0) {
      chunks.push(current);
      current = '';
      currentBytes = 0;
    }

    current += character;
    currentBytes += characterBytes;
  }

  if (current.length > 0) chunks.push(current);

  if (chunks.length > MAX_CHUNKS) {
    throw new Error('The authentication session exceeds the secure storage capacity.');
  }

  return chunks;
}

function createBaseKey(key: string): string {
  if (!key || key.length > 180) {
    throw new Error('The authentication storage key is invalid.');
  }

  return STORAGE_PREFIX + '.' + encodeURIComponent(key);
}

function parseManifest(value: string | null): SessionManifest | null {
  if (!value) return null;

  try {
    const parsed = JSON.parse(value) as Partial<SessionManifest>;
    if (
      parsed.version !== MANIFEST_VERSION ||
      typeof parsed.generation !== 'string' ||
      !/^[a-z0-9-]{3,48}$/.test(parsed.generation) ||
      !Number.isInteger(parsed.chunks) ||
      (parsed.chunks ?? 0) < 1 ||
      (parsed.chunks ?? MAX_CHUNKS + 1) > MAX_CHUNKS
    ) {
      return null;
    }

    return {
      version: MANIFEST_VERSION,
      generation: parsed.generation,
      chunks: parsed.chunks as number,
    };
  } catch {
    return null;
  }
}

function chunkKey(baseKey: string, generation: string, index: number): string {
  return baseKey + '.chunk.' + generation + '.' + index.toString(36);
}

async function removeGeneration(
  backend: SecureStorageBackend,
  baseKey: string,
  manifest: SessionManifest | null,
): Promise<void> {
  if (!manifest) return;

  await Promise.all(
    Array.from({ length: manifest.chunks }, (_, index) =>
      backend.deleteItemAsync(chunkKey(baseKey, manifest.generation, index)).catch(() => undefined),
    ),
  );
}

/**
 * Supabase Auth stores the complete session under one storage key. SecureStore
 * encrypts each value with the platform keystore/keychain, but large values can
 * be rejected by native storage. This adapter keeps each encrypted value below
 * a conservative UTF-8 byte limit and switches generations through one manifest.
 */
export function createSecureSessionStorage(backend: SecureStorageBackend) {
  return {
    async getItem(key: string): Promise<string | null> {
      const baseKey = createBaseKey(key);
      const manifest = parseManifest(await backend.getItemAsync(baseKey + '.manifest'));
      if (!manifest) return null;

      const chunks: string[] = [];
      for (let index = 0; index < manifest.chunks; index += 1) {
        const part = await backend.getItemAsync(
          chunkKey(baseKey, manifest.generation, index),
        );
        if (part === null) return null;
        chunks.push(part);
      }

      return chunks.join('');
    },

    async setItem(key: string, value: string): Promise<void> {
      const baseKey = createBaseKey(key);
      const manifestKey = baseKey + '.manifest';
      const previousManifest = parseManifest(await backend.getItemAsync(manifestKey));
      const chunks = splitUtf8(value);

      generationSequence += 1;
      const generation =
        Date.now().toString(36) + '-' + generationSequence.toString(36) +
        '-' + Math.random().toString(36).slice(2, 8);

      const nextManifest: SessionManifest = {
        version: MANIFEST_VERSION,
        generation,
        chunks: chunks.length,
      };

      let writtenChunks = 0;
      try {
        for (let index = 0; index < chunks.length; index += 1) {
          await backend.setItemAsync(chunkKey(baseKey, generation, index), chunks[index]);
          writtenChunks += 1;
        }

        // The manifest is the commit point. Until this succeeds, readers keep
        // seeing the previous complete generation.
        await backend.setItemAsync(manifestKey, JSON.stringify(nextManifest));
      } catch (error) {
        await Promise.all(
          Array.from({ length: writtenChunks }, (_, index) =>
            backend.deleteItemAsync(chunkKey(baseKey, generation, index)).catch(() => undefined),
          ),
        );
        throw error;
      }

      if (
        previousManifest &&
        previousManifest.generation !== nextManifest.generation
      ) {
        await removeGeneration(backend, baseKey, previousManifest);
      }
    },

    async removeItem(key: string): Promise<void> {
      const baseKey = createBaseKey(key);
      const manifestKey = baseKey + '.manifest';
      const previousManifest = parseManifest(await backend.getItemAsync(manifestKey));

      // Remove the pointer first: a partial cleanup must never resurrect a session.
      await backend.deleteItemAsync(manifestKey);
      await removeGeneration(backend, baseKey, previousManifest);
    },
  };
}
