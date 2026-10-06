import { androidRelease } from '@/lib/androidRelease';
import { AndroidDownloadLinks } from './AndroidDownloadLinks';
export function AndroidDownloadPanel() {
  return (
    <section className="glass-card" aria-label="Android APK download">
      <p className="eyebrow">DIRECT APK DOWNLOAD</p>
      <h2>CurrencyAI for Android</h2>
      <p>Version {androidRelease.version} download · For Android devices.</p>
      <p>
        Signed CurrencyAI release · Direct installation package
        {androidRelease.sizeBytes !== null && (
          <> · {(androidRelease.sizeBytes / 1024 / 1024).toFixed(1)} MiB</>
        )}
      </p>
      <AndroidDownloadLinks downloadPage />
      <ol className="install-steps">
        <li>Download CurrencyAI APK.</li>
        <li>Open the downloaded file.</li>
        <li>Android may ask permission to install apps from this source.</li>
        <li>Allow it for the browser or file manager you are using.</li>
        <li>Install CurrencyAI.</li>
      </ol>
      {androidRelease.sha256 && (
        <details className="limitations">
          <summary>Verify download</summary>
          {androidRelease.packageVersion && (
            <p>
              The Android app reports version {androidRelease.packageVersion}. The download release
              label above follows its release filename.
            </p>
          )}
          <p>SHA-256</p>
          <code className="apk-checksum">{androidRelease.sha256}</code>
          {androidRelease.checksumUrl && (
            <p>
              <a className="text-link" href={androidRelease.checksumUrl} download>
                Download checksum
              </a>
            </p>
          )}
        </details>
      )}
    </section>
  );
}
