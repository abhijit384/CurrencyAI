import { androidRelease } from '@/lib/androidRelease';

export function AndroidInstallOnlyPage() {
  return (
    <main className="android-install-only" id="main">
      <section className="android-install-card" aria-labelledby="android-install-title">
        <p className="eyebrow">CURRENCYAI FOR ANDROID</p>
        <h1 id="android-install-title">Install the app to use CurrencyAI</h1>
        <p>CurrencyAI scanning is available in the Android app. Download and install the app to scan notes and hear accessible results.</p>
        <a className="button primary android-install-button" href={androidRelease.url} download={androidRelease.fileName}>
          Download CurrencyAI for Android
        </a>
        <p className="android-install-help">After download, open the APK and follow Android’s installation prompt. If Android asks, allow your browser to install apps from this source.</p>
      </section>
    </main>
  );
}
