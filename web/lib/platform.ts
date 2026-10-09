export function isAndroidBrowser(userAgent: string | null | undefined) {
  return typeof userAgent === 'string' && /android/i.test(userAgent);
}
