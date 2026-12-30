import type { EmailOtpType } from '@supabase/supabase-js';

export const AUTH_CALLBACK_URL = 'hifzroom://auth/callback';

export type AuthCallbackCredential =
  | { kind: 'pkce'; code: string }
  | { kind: 'otp'; tokenHash: string; type: EmailOtpType };

const ALLOWED_OTP_TYPES = new Set<string>([
  'signup',
  'invite',
  'magiclink',
  'recovery',
  'email_change',
  'email',
]);

function isEmailOtpType(value: string): value is EmailOtpType {
  return ALLOWED_OTP_TYPES.has(value);
}

/** Parse only an exact Hifzroom auth callback with one unambiguous credential. */
export function parseAuthCallbackUrl(rawUrl: string): AuthCallbackCredential | null {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return null;
  }

  if (
    parsed.protocol !== 'hifzroom:' ||
    parsed.host !== 'auth' ||
    parsed.pathname !== '/callback' ||
    parsed.username !== '' ||
    parsed.password !== ''
  ) {
    return null;
  }

  const codes = parsed.searchParams.getAll('code');
  const tokenHashes = parsed.searchParams.getAll('token_hash');
  const types = parsed.searchParams.getAll('type');

  if (codes.length > 0) {
    if (codes.length !== 1 || tokenHashes.length !== 0 || !codes[0].trim()) return null;
    return { kind: 'pkce', code: codes[0] };
  }

  if (tokenHashes.length !== 1 || types.length !== 1 || !tokenHashes[0].trim()) return null;
  if (!isEmailOtpType(types[0])) return null;

  return { kind: 'otp', tokenHash: tokenHashes[0], type: types[0] };
}
