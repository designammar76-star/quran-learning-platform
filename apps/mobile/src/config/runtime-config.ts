export type MobileRuntimeConfig = {
  supabaseUrl: string;
  supabasePublishableKey: string;
  apiUrl: string;
  accountOnboardingEnabled: boolean;
  designPreviewEnabled: boolean;
};

/**
 * Public runtime settings are injected by scripts/mobile/bundle-android.mjs.
 * Never place database credentials, service_role keys, or signing secrets here.
 */
export const MOBILE_RUNTIME_CONFIG: Readonly<MobileRuntimeConfig> = Object.freeze({
  supabaseUrl: '',
  supabasePublishableKey: '',
  apiUrl: '',
  accountOnboardingEnabled: false,
  designPreviewEnabled: false,
});

export function hasSupabaseRuntimeConfig(): boolean {
  return Boolean(
    MOBILE_RUNTIME_CONFIG.supabaseUrl.trim() &&
    MOBILE_RUNTIME_CONFIG.supabasePublishableKey.trim(),
  );
}

export function hasPlatformApiRuntimeConfig(): boolean {
  return Boolean(MOBILE_RUNTIME_CONFIG.apiUrl.trim());
}
