import { describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { validateAndroidApkUrl, resolveAndroidApkUrl } from '../lib/androidReleaseConfig.mjs';
describe('Android public download configuration', () => {
  const external = 'https://github.com/abhijit384/CurrencyAI-Releases/releases/latest/download/CurrencyAI-v1.0.1.apk';
  it.each([
    [external, false, true, external],
    ['', true, true, '/downloads/CurrencyAI-v1.0.1.apk'],
    ['http://invalid.example/app.apk', true, true, '/downloads/CurrencyAI-v1.0.1.apk'],
    ['', false, false, ''],
    ['http://invalid.example/app.apk', false, false, ''],
  ])('validates override %s with local APK present=%s', (override, local, succeeds, expected) => {
    const directory = mkdtempSync(join(tmpdir(), 'currencyai-apk-config-'));
    try {
      mkdirSync(join(directory, 'lib'));
      if (local) {
        mkdirSync(join(directory, 'public', 'downloads'), { recursive: true });
        writeFileSync(join(directory, 'public', 'downloads', 'CurrencyAI-v1.0.1.apk'), Buffer.from('504b0304', 'hex'));
      }
      const run = spawnSync(process.execPath, [fileURLToPath(new URL('../scripts/validate-android-download.mjs', import.meta.url))], {
        cwd: directory, encoding: 'utf8',
        env: { ...process.env, NODE_ENV: 'test', NEXT_PUBLIC_ANDROID_APK_URL: override, NEXT_PUBLIC_ANDROID_DOWNLOAD_URL: '', NEXT_PUBLIC_ANDROID_VERSION: '1.0.1' },
      });
      if (succeeds) {
        expect(run.status, run.stderr).toBe(0);
        const metadata = JSON.parse(readFileSync(join(directory, 'lib', 'android-release.json'), 'utf8'));
        expect(metadata.url).toBe(expected);
        expect(metadata.version).toBe('1.0.1');
        if (!local) expect(metadata.sha256).toBeNull();
      } else {
        expect(run.status).not.toBe(0);
        expect(run.stderr).toContain('Android APK is missing');
      }
      expect(resolveAndroidApkUrl(override)).toBe(expected || '/downloads/CurrencyAI-v1.0.1.apk');
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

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
