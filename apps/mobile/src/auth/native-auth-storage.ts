import * as Keychain from 'react-native-keychain';
import { createNativeAuthStorage } from './native-auth-storage-adapter';

/** Supabase Auth storage backed by Android Keystore / Apple Keychain. */
export const nativeAuthStorage = createNativeAuthStorage(Keychain);
