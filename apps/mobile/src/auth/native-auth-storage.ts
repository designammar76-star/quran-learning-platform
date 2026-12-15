import * as Keychain from 'react-native-keychain';

const serviceName = (key: string): string => 'com.hifzroom.auth.' + key;

/** Supabase Auth storage backed by Android Keystore / Apple Keychain. */
export const nativeAuthStorage = {
  async getItem(key: string): Promise<string | null> {
    const credential = await Keychain.getGenericPassword({ service: serviceName(key) });
    return credential === false ? null : credential.password;
  },

  async setItem(key: string, value: string): Promise<void> {
    const saved = await Keychain.setGenericPassword(
      'supabase-session',
      value,
      { service: serviceName(key) },
    );
    if (saved === false) throw new Error('SECURE_SESSION_STORAGE_FAILED');
  },

  async removeItem(key: string): Promise<void> {
    await Keychain.resetGenericPassword({ service: serviceName(key) });
  },
};
