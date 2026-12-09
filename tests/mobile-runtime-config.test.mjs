import assert from 'node:assert/strict';
import test from 'node:test';
import { renderRuntimeConfig, validateRuntimeEnvironment } from '../scripts/mobile/bundle-android.mjs';

test('source-only bundle can run with all service values empty', () => {
  assert.deepEqual(
    validateRuntimeEnvironment({ NODE_ENV: 'test' }),
    { supabaseUrl: '', supabasePublishableKey: '', apiUrl: '' },
  );
});

test('mobile runtime requires the three public service settings together', () => {
  assert.throws(
    () => validateRuntimeEnvironment({ HIFZROOM_SUPABASE_URL: 'https://project.supabase.co' }),
    /all three HIFZROOM runtime settings together/,
  );
  assert.deepEqual(
    validateRuntimeEnvironment({
      NODE_ENV: 'production',
      HIFZROOM_SUPABASE_URL: 'https://project.supabase.co',
      HIFZROOM_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_public_test_key_123456789',
      HIFZROOM_API_URL: 'https://api.example.com',
    }),
    {
      supabaseUrl: 'https://project.supabase.co',
      supabasePublishableKey: 'sb_publishable_public_test_key_123456789',
      apiUrl: 'https://api.example.com',
    },
  );
});

test('mobile bundle rejects server-only secrets and insecure remote URLs', () => {
  assert.throws(
    () => validateRuntimeEnvironment({
      HIFZROOM_SUPABASE_URL: 'https://project.supabase.co',
      HIFZROOM_SUPABASE_PUBLISHABLE_KEY: 'sb_secret_do_not_ship',
      HIFZROOM_API_URL: 'https://api.example.com',
    }),
    /Only a Supabase publishable key/,
  );
  assert.throws(
    () => validateRuntimeEnvironment({
      NODE_ENV: 'production',
      HIFZROOM_SUPABASE_URL: 'http://project.supabase.co',
      HIFZROOM_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_public_test_key_123456789',
      HIFZROOM_API_URL: 'https://api.example.com',
    }),
    /must use HTTPS/,
  );
  assert.throws(
    () => validateRuntimeEnvironment({
      NODE_ENV: 'production',
      HIFZROOM_SUPABASE_URL: 'https://project.supabase.co',
      HIFZROOM_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_public_test_key_123456789',
      HIFZROOM_API_URL: 'http://10.0.2.2:4000',
    }),
    /must use HTTPS/,
  );
});

test('generated mobile runtime config contains only the public allowlisted fields', () => {
  const source = renderRuntimeConfig({
    supabaseUrl: 'https://project.supabase.co',
    supabasePublishableKey: 'sb_publishable_public_test_key_123456789',
    apiUrl: 'https://api.example.com',
  });
  assert.match(source, /supabaseUrl/);
  assert.match(source, /supabasePublishableKey/);
  assert.match(source, /apiUrl/);
  assert.doesNotMatch(source, /service_role|DATABASE_URL|PRIVATE_KEY/);
});
