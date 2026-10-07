export const defaultAndroidVersion = '1.0.1';
export const defaultAndroidApkUrl = '/downloads/CurrencyAI-v1.0.1.apk';
export function validateAndroidApkUrl(value) {
  if (/^\/downloads\/[A-Za-z0-9._-]+\.apk$/.test(value)) return value;
  try {
    const url = new URL(value);
    if (
      url.protocol === 'https:' &&
      !url.username &&
      !url.password &&
      url.pathname.endsWith('.apk')
    )
      return url.href;
  } catch {}
  throw new Error(
    'Android APK URL must be a local /downloads/*.apk path or a public HTTPS APK URL.',
  );
}

// Invalid overrides fall back to the bundled release; build validation checks its file.
export function resolveAndroidApkUrl(value) {
  try {
    return validateAndroidApkUrl(value || defaultAndroidApkUrl);
  } catch {
    return defaultAndroidApkUrl;
  }
}
