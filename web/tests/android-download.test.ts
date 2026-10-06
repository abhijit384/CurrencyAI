import { describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { validateAndroidApkUrl } from '../lib/androidReleaseConfig.mjs';
describe('Android public download configuration', () => {
  it.each([
    '/downloads/CurrencyAI-v1.0.1.apk',
    'https://releases.example.org/CurrencyAI-v1.0.1.apk',
  ])('supports the configured real release location %s', (url) =>
    expect(validateAndroidApkUrl(url)).toBe(url),
  );
  it.each([
    'javascript:alert(1)',
    'file:///D:/private.apk',
    'http://external.example.org/app.apk',
    '//external.example.org/app.apk',
    '/downloads/../../private.apk',
    'https://releases.example.org/page',
  ])('rejects unsafe download location %s', (url) =>
    expect(() => validateAndroidApkUrl(url)).toThrow(),
  );
  it('build validation fails for a physically missing local APK', () => {
    const directory = mkdtempSync(join(tmpdir(), 'currencyai-web-download-'));
    try {
      const result = spawnSync(
        process.execPath,
        [fileURLToPath(new URL('../scripts/validate-android-download.mjs', import.meta.url))],
        {
          cwd: directory,
          encoding: 'utf8',
          env: {
            ...process.env,
            NODE_ENV: 'test',
            NEXT_PUBLIC_ANDROID_APK_URL: '/downloads/missing.apk',
            NEXT_PUBLIC_ANDROID_VERSION: '1.0.1',
          },
        },
      );
      expect(result.status).not.toBe(0);
      expect(result.stderr).toContain('Android APK is missing');
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });
});
