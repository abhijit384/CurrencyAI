import {
  createReadStream,
  existsSync,
  statSync,
  writeFileSync,
  openSync,
  readSync,
  closeSync,
} from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import nextEnv from '@next/env';
const { loadEnvConfig } = nextEnv;
import {
  defaultAndroidApkUrl,
  defaultAndroidVersion,
  resolveAndroidApkUrl,
} from '../lib/androidReleaseConfig.mjs';
const development =
  process.env.npm_lifecycle_event === 'predev' || process.env.NODE_ENV === 'development';
loadEnvConfig(process.cwd(), development);
const url = resolveAndroidApkUrl(
  process.env.NEXT_PUBLIC_ANDROID_APK_URL ||
    process.env.NEXT_PUBLIC_ANDROID_DOWNLOAD_URL ||
    defaultAndroidApkUrl,
);
const version = process.env.NEXT_PUBLIC_ANDROID_VERSION || defaultAndroidVersion;
if (!/^\d+\.\d+\.\d+$/.test(version))
  throw new Error('Android version must be a semantic release version.');
const fileName = new URL(url, 'https://currencyai.invalid').pathname.split('/').pop();
let metadata = { url, version, fileName, sizeBytes: null, sha256: null, checksumUrl: null };
if (url.startsWith('/downloads/')) {
  const file = resolve('public', url.slice(1));
  if (!existsSync(file) || statSync(file).size < 4)
    throw new Error(
      'Android APK is missing. Set NEXT_PUBLIC_ANDROID_APK_URL to a valid HTTPS APK URL, or copy the existing release APK into public/downloads before building.',
    );
  const descriptor = openSync(file, 'r');
  const magic = Buffer.alloc(4);
  try {
    readSync(descriptor, magic, 0, 4, 0);
  } finally {
    closeSync(descriptor);
  }
  if (magic.toString('hex') !== '504b0304')
    throw new Error('Configured download is not an Android APK ZIP archive.');
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(file)) hash.update(chunk);
  const sha256 = hash.digest('hex');
  writeFileSync(file + '.sha256', sha256 + '  ' + fileName + '\n');
  metadata = { ...metadata, sizeBytes: statSync(file).size, sha256, checksumUrl: url + '.sha256' };
}
// A valid external release URL needs no bundled APK and no network request at build time.

writeFileSync(resolve('lib/android-release.json'), JSON.stringify(metadata, null, 2) + '\n');
console.log('Android download validated:', fileName, metadata.sizeBytes ?? 'external release');
