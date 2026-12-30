export type NativeAuthKeychainOptions = Readonly<{ service: string }>;

export interface NativeAuthKeychain {
  getGenericPassword(options: NativeAuthKeychainOptions): Promise<false | { password: string }>;
  setGenericPassword(
    username: string,
    password: string,
    options: NativeAuthKeychainOptions,
  ): Promise<false | object>;
  resetGenericPassword(options: NativeAuthKeychainOptions): Promise<boolean>;
}

const serviceName = (key: string): string => 'com.hifzroom.auth.' + key;

/** Adapts the native Keychain API to Supabase Auth's asynchronous Storage contract. */
export function createNativeAuthStorage(keychain: NativeAuthKeychain) {
  return {
    async getItem(key: string): Promise<string | null> {
      const credential = await keychain.getGenericPassword({ service: serviceName(key) });
      return credential === false ? null : credential.password;
    },

    async setItem(key: string, value: string): Promise<void> {
      const saved = await keychain.setGenericPassword(
        'supabase-session',
        value,
        { service: serviceName(key) },
      );
      if (saved === false) throw new Error('SECURE_SESSION_STORAGE_FAILED');
    },

    async removeItem(key: string): Promise<void> {
      const removed = await keychain.resetGenericPassword({ service: serviceName(key) });
      if (!removed) throw new Error('SECURE_SESSION_STORAGE_FAILED');
    },
  };
}
