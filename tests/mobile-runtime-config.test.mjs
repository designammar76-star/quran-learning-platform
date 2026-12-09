import assert from 'node:assert/strict';
import test from 'node:test';
import { renderRuntimeConfig, validateRuntimeEnvironment } from '../scripts/mobile/bundle-android.mjs';

test('source-only bundle defaults to no signup and no design fixture routes', () => {
  assert.deepEqual(
    validateRuntimeEnvironment({ NODE_ENV: 'test' }),
    {
      supabaseUrl: '',
      supabasePublishableKey: '',
      apiUrl: '',
      accountOnboardingEnabled: false,
      designPreviewEnabled: false,
    },
  );
});

test('mobile runtime requires all public service settings together', () => {
  assert.throws(
    () => validateRuntimeEnvironment({ HIFZROOM_SUPABASE_URL: 'https://project.supabase.co' }),
    /all three HIFZROOM runtime settings together/,
  );
  assert.deepEqual(
    validateRuntimeEnvironment({
      NODE_ENV: 'test',
      HIFZROOM_SUPABASE_URL: 'https://project.supabase.co',
      HIFZROOM_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_public_test_key_123456789',
      HIFZROOM_API_URL: 'https://api.example.com',
    }),
    {
      supabaseUrl: 'https://project.supabase.co',
      supabasePublishableKey: 'sb_publishable_public_test_key_123456789',
      apiUrl: 'https://api.example.com',
      accountOnboardingEnabled: false,
      designPreviewEnabled: false,
    },
  );
});

test('account onboarding cannot be enabled without deployed identity and API configuration', () => {
  assert.throws(
    () => validateRuntimeEnvironment({
      NODE_ENV: 'test',
      HIFZROOM_ACCOUNT_ONBOARDING_ENABLED: 'true',
    }),
    /cannot be enabled without Supabase and platform API settings/,
  );
  const enabled = validateRuntimeEnvironment({
    NODE_ENV: 'test',
    HIFZROOM_SUPABASE_URL: 'https://project.supabase.co',
    HIFZROOM_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_public_test_key_123456789',
    HIFZROOM_API_URL: 'https://api.example.com',
    HIFZROOM_ACCOUNT_ONBOARDING_ENABLED: 'true',
  });
  assert.equal(enabled.accountOnboardingEnabled, true);
});

test('design preview requires an explicit boolean and is forbidden in production', () => {
  assert.equal(
    validateRuntimeEnvironment({
      NODE_ENV: 'test',
      HIFZROOM_DESIGN_PREVIEW: 'true',
    }).designPreviewEnabled,
    true,
  );
  assert.throws(
    () => validateRuntimeEnvironment({ HIFZROOM_DESIGN_PREVIEW: 'enabled' }),
    /must be exactly true or false/,
  );
  assert.throws(
    () => validateRuntimeEnvironment({
      NODE_ENV: 'production',
      HIFZROOM_SUPABASE_URL: 'https://project.supabase.co',
      HIFZROOM_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_public_test_key_123456789',
      HIFZROOM_API_URL: 'https://api.example.com',
      HIFZROOM_DESIGN_PREVIEW: 'true',
    }),
    /forbidden in production builds/,
  );
});

test('production bundle requires real service origins', () => {
  assert.throws(
    () => validateRuntimeEnvironment({ NODE_ENV: 'production' }),
    /Production Android bundles require all three HIFZROOM service settings/,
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
    accountOnboardingEnabled: false,
    designPreviewEnabled: false,
  });
  for (const field of ['supabaseUrl', 'supabasePublishableKey', 'apiUrl', 'accountOnboardingEnabled', 'designPreviewEnabled']) {
    assert.match(source, new RegExp(field));
  }
  assert.doesNotMatch(source, /service_role|DATABASE_URL|PRIVATE_KEY/);
});
