import Constants from 'expo-constants';

const IS_DEVELOPMENT = typeof __DEV__ === 'undefined' || __DEV__;
const DEFAULT_API_URL = IS_DEVELOPMENT ? 'http://127.0.0.1:5000' : 'https://currencyai-5lac.onrender.com';

function normalizeUrl(value: string | undefined) {
  const candidate = value?.trim().replace(/\/+$/, '');
  if (!candidate || candidate.includes('YOUR_PC_LAN_IP')) return DEFAULT_API_URL;
  if (!/^https?:\/\//i.test(candidate)) {
    if (IS_DEVELOPMENT)
      console.warn('[CurrencyAI Config] Ignoring invalid API URL. Expected an http(s) URL.');
    return DEFAULT_API_URL;
  }
  if (!IS_DEVELOPMENT && !/^https:\/\//i.test(candidate)) return DEFAULT_API_URL;
  return candidate;
}

// EXPO_PUBLIC_* is inlined by Metro. Expo extra is retained as a compatibility fallback
// for update/build manifests, but every API caller imports this single resolved value.
export const API_BASE_URL = normalizeUrl(
  process.env.EXPO_PUBLIC_API_BASE_URL ??
    (Constants.expoConfig?.extra?.apiBaseUrl as string | undefined),
);

export const RECOGNITION_MODE =
  process.env.EXPO_PUBLIC_RECOGNITION_MODE ??
  (Constants.expoConfig?.extra?.recognitionMode as string | undefined) ??
  'on-device';
