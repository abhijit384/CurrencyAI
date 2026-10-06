# CurrencyAI website voice and APK download report

Date: 6 October 2026. Active project: D:/CurrencyAI. Scope: website voice and download integration only. Android recognition, OCR, camera, Gemini/security behavior, authentication endpoints, Android voice, signing, keystore and release master were not changed during this website task. No deployment, commit or push was performed.

1. **Why voice was inconsistent:** the default was false; the old helper narrated only Home/Scan intros and result/analysis calls, marked a key as spoken before playback started, had no blocked-autoplay recovery, and lacked ownership for late component callbacks. Camera/image/authentication states had no consistent narration.
2. **Previous default:** OFF.
3. **New default:** ON with no preference. Explicit saved false/true is respected. Incomplete preferences merge with current defaults. Hydration avoids speaking before the saved preference is known.
4. **Central system:** WebVoiceGuidanceProvider owns one WebVoiceManager. It exposes speak, cancel, announceScreen, announceStep, isEnabled, setEnabled, voiceReady and unlockVoice. Browser APIs are confined to the manager. English voice selection prefers en-IN, en-GB, en-US, then another English voice; rate is 0.95.
5. **Autoplay:** playback errors and a missing-start watchdog mark speech as awaiting interaction, without switching the preference OFF. A compact accessible notice appears only while needed. Missing synthesis does not block any website control.
6. **First interaction:** clicks and Enter/Space resume synthesis and announce the current guidance. Same-origin navigation transfers ownership to the destination before unlock. Home never resumes over Scanner. A pending-start guard prevents keydown plus generated click from queuing the same message twice.
7. **Duplicates:** stable screen/scan/step keys, successful onstart tracking, pending-guidance guards and the starting guard suppress rerender duplicates. Manual Hear result can explicitly replay.
8. **Stale speech:** route ownership, cancellation and generation checks invalidate old timers and callbacks. Component methods carry the route they belong to, so a late scan callback cannot speak on another page. Result and scan-again replace processing/old-result speech.
9. **Automatic narration:** Home; Scan intro, actual permission request when known, camera readiness/fallback, upload guidance, selected/captured image, actual analysis start, REAL/FAKE/SPECIMEN/UNABLE/INVALID result, understandable error and scan again; login, signup, verification, forgotten/reset password, dashboard, history, profile, settings/accessibility; brief intros on download and public information pages. Passwords and OTP digits are never read. The combined web API exposes no separate denomination/OCR/security stage events, so none are invented. Reduced motion does not suppress voice.
10. **OFF persistence:** the existing currencyai-accessibility localStorage key retains explicit OFF and ON across reloads and visits. If storage is unavailable, in-memory preferences work for the current page session; persistence then depends on browser storage availability.
11. **APK source verified:** D:/CurrencyAI/release/CurrencyAI-v1.0.1.apk exists. Read-only apksigner verification passed using APK Signature Scheme v2, with one signer. The source was copied rather than moved or rebuilt, and its checksum matches both the served copy and the actual browser download.
12. **Public file:** D:/CurrencyAI/web/public/downloads/CurrencyAI-v1.0.1.apk. The release master stays intact.
13. **Website URL:** /downloads/CurrencyAI-v1.0.1.apk. NEXT_PUBLIC_ANDROID_APK_URL accepts that local path or a real public HTTPS APK URL. Legacy NEXT_PUBLIC_ANDROID_DOWNLOAD_URL remains supported. Components share one configuration module.
14. **Version:** the requested download release label is 1.0.1. IMPORTANT: the existing APK internally reports versionName 1.0.0, versionCode 1, package ID com.currencyai.mobile. Android was not changed to resolve that existing mismatch. The page clearly calls 1.0.1 a download label, and Verify download discloses internal 1.0.0. Verified package metadata is tied to the exact SHA-256, so it is not reused for a different APK.
15. **Size:** 255,728,236 bytes, displayed as 243.9 MiB. Derived from the actual file.
16. **SHA-256:** ac4d607d17eadde26e9520f48c57c48618bb9b9d69e2e9987600740334efc7d8. The adjacent .apk.sha256 file and expandable verification section contain this digest.
17. **Homepage:** desktop has a real Download for Android anchor; Android prioritizes Download CurrencyAI APK. The existing hero/design/animations remain in place.
18. **Download page:** real Download APK anchor with download filename, attachment response header, measured size, signed-release information, five source-specific Android installation steps and checksum. No coming-soon placeholder, Windows path, private credential or signing secret appears in the website. Production download status is HTTP 200, Content-Length is 255728236 and Content-Disposition is attachment. Build/dev validation fails for missing or non-ZIP APK files; configured external HTTPS downloads receive a reachability check.
19. **iPhone:** primary CTA is Use CurrencyAI Web, and the homepage offers Android information rather than an APK download. Device detection only changes presentation.
20. **Files changed/added:** all website files are listed below, plus this report. Public binary changes are a local copy of the existing release, not a mobile app modification.
21. **Typecheck:** PASS, npm run typecheck from web.
22. **Lint:** PASS, npm run lint from web.
23. **Tests:** 59 unit tests across four files passed. The full 44-test browser suite passed. The final 12/12 voice/download tests also passed against the production preview after the final voice/version changes. Browser tests use mocked speech and analysis responses, plus a fake browser camera; they do not claim measured Gemini accuracy or actual Safari speaker output. Actual browser APK bytes and checksum were verified.
24. **Production build:** PASS, npm run build. The prebuild download check also passed. Existing pages and dynamic authenticated BFF remain intact. Local preview: http://localhost:3000/ and http://localhost:3000/download. A production smoke test found no page runtime errors. Visual review preserved the existing theme and confirmed numbered installation instructions and no horizontal overflow at 375px mobile width.
25. **Hosting:** the prior project documentation recommends Vercel Hobby for a demonstration. Its CLI source-upload limit is 100 MB (Pro: 1 GB), per https://vercel.com/docs/limits. This APK exceeds the Hobby limit by itself. Keep the local public copy for local testing; for that deployment, use stable public HTTPS release storage, set NEXT_PUBLIC_ANDROID_APK_URL and NEXT_PUBLIC_ANDROID_VERSION, and rebuild. .gitignore/.vercelignore omit the large local APK. No external release URL was fabricated or published. Real iPhone/Safari voice/audio and installation remain hardware checks.

## Website file list

- D:/CurrencyAI/web/components/WebVoiceGuidanceProvider.tsx
- D:/CurrencyAI/web/lib/speech.ts
- D:/CurrencyAI/web/hooks/usePreferences.ts
- D:/CurrencyAI/web/components/Providers.tsx
- D:/CurrencyAI/web/components/Chrome.tsx
- D:/CurrencyAI/web/components/CurrencyResultCard.tsx
- D:/CurrencyAI/web/features/scan/Scanner.tsx
- D:/CurrencyAI/web/features/auth/AuthForm.tsx
- D:/CurrencyAI/web/features/account/AccessibilitySettings.tsx
- D:/CurrencyAI/web/lib/contracts.ts
- D:/CurrencyAI/web/components/AndroidDownloadLinks.tsx
- D:/CurrencyAI/web/components/AndroidDownloadPanel.tsx
- D:/CurrencyAI/web/lib/androidRelease.ts
- D:/CurrencyAI/web/lib/androidReleaseConfig.mjs
- D:/CurrencyAI/web/lib/android-release.json
- D:/CurrencyAI/web/lib/android-package-verification.json
- D:/CurrencyAI/web/scripts/validate-android-download.mjs
- D:/CurrencyAI/web/app/page.tsx
- D:/CurrencyAI/web/features/public/InfoPage.tsx
- D:/CurrencyAI/web/app/globals.css
- D:/CurrencyAI/web/next.config.ts
- D:/CurrencyAI/web/package.json
- D:/CurrencyAI/web/.env.example
- D:/CurrencyAI/web/.gitignore
- D:/CurrencyAI/web/.vercelignore
- D:/CurrencyAI/web/README.md
- D:/CurrencyAI/web/playwright.config.ts
- D:/CurrencyAI/web/tests/voice.test.ts
- D:/CurrencyAI/web/tests/android-download.test.ts
- D:/CurrencyAI/web/tests/e2e/product.spec.ts
- D:/CurrencyAI/web/tests/e2e/voice-download.spec.ts
- D:/CurrencyAI/web/tests/download-desktop.png
- D:/CurrencyAI/web/tests/download-mobile.png
- D:/CurrencyAI/web/public/downloads/CurrencyAI-v1.0.1.apk
- D:/CurrencyAI/web/public/downloads/CurrencyAI-v1.0.1.apk.sha256
- D:/CurrencyAI/docs/WEB_VOICE_DOWNLOAD_REPORT.md

## References

- Web speech lifecycle: https://developer.mozilla.org/en-US/docs/Web/API/SpeechSynthesis
- Synthesis error events: https://developer.mozilla.org/en-US/docs/Web/API/SpeechSynthesisUtterance/error_event
- Hosting limits: https://vercel.com/docs/limits

The current APK version discrepancy is recorded for the owner; changing Android version/signing was expressly outside this website request.
