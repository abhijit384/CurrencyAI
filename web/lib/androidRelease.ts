import metadata from './android-release.json';
import verifiedPackage from './android-package-verification.json';
import {
  defaultAndroidApkUrl,
  defaultAndroidVersion,
  validateAndroidApkUrl,
} from './androidReleaseConfig.mjs';
export const androidApkUrl = validateAndroidApkUrl(
  process.env.NEXT_PUBLIC_ANDROID_APK_URL ||
    process.env.NEXT_PUBLIC_ANDROID_DOWNLOAD_URL ||
    defaultAndroidApkUrl,
);
export const androidVersion = process.env.NEXT_PUBLIC_ANDROID_VERSION || defaultAndroidVersion;
export const androidRelease = {
  url: androidApkUrl,
  version: androidVersion,
  fileName: new URL(androidApkUrl, 'https://currencyai.invalid').pathname.split('/').pop()!,
  sizeBytes: metadata.url === androidApkUrl ? metadata.sizeBytes : null,
  sha256: metadata.url === androidApkUrl ? metadata.sha256 : null,
  packageVersion:
    metadata.url === androidApkUrl && metadata.sha256 === verifiedPackage.apkSha256
      ? verifiedPackage.versionName
      : null,
  checksumUrl: metadata.url === androidApkUrl ? metadata.checksumUrl : null,
};
