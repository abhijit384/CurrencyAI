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
  validateAndroidApkUrl,
} from '../lib/androidReleaseConfig.mjs';
const development =
  process.env.npm_lifecycle_event === 'predev' || process.env.NODE_ENV === 'development';
loadEnvConfig(process.cwd(), development);
const url = validateAndroidApkUrl(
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
      'Android APK is missing. Copy the existing release APK into public/downloads before starting/building the website.',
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
} else {
  const response = await fetch(url, {
    method: 'HEAD',
    redirect: 'follow',
    signal: AbortSignal.timeout(20000),
  });
  if (!response.ok || new URL(response.url).protocol !== 'https:')
    throw new Error('Configured public HTTPS APK is not reachable.');
  const size = Number(response.headers.get('content-length'));
  metadata.sizeBytes = Number.isSafeInteger(size) && size > 0 ? size : null;
}
writeFileSync(resolve('lib/android-release.json'), JSON.stringify(metadata, null, 2) + '\n');
console.log('Android download validated:', fileName, metadata.sizeBytes ?? 'external release');
