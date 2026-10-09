# CurrencyAI Web

A separate premium website, authenticated dashboard and iPhone-friendly PWA inside the existing CurrencyAI ecosystem. The Android application remains the preferred native experience.

## Architecture

Browser → same-origin Next.js `/api/currency/*` session boundary → existing CurrencyAI Express backend → existing denomination/visual-analysis services → structured result.

Next.js 16.3.8, React 19.3.0, TypeScript 6, Tailwind CSS 4.3.3. CSS perspective, gradients and transforms provide the 3D visuals; there is no Three.js, WebGL loop, decorative video or external font download. Abstract denomination artwork is labelled DEMO and does not reproduce banknotes.

The browser does **not** run React Native TFLite, native OCR or Android localization. It prepares a photograph and asks the authenticated backend for real analysis. No hardcoded scan result exists in production.

## Setup and development

Use Node.js 24 or newer (the existing backend uses `node:sqlite`). Keep backend credentials in `SERVER/.env`; do not copy them into the web environment.

```powershell
cd D:\CurrencyAI\web
npm install
Copy-Item .env.example .env.local
npm run dev
```

Open http://localhost:3000. If a preview is already running on port 3000, use it or stop that process before starting another. For another port: `npm run dev -- --port 3001`.

The backend runs separately. The completed local preview currently has the website on port 3000 and the existing backend on port 5000; do not launch duplicates. For a later session:

```powershell
cd D:\CurrencyAI\SERVER
npm install
npm run dev
```

Do not start a second backend if port 5000 is already occupied. The existing SMTP, authentication secret, database and Gemini configuration must be valid. New `/web/*` routes require restarting an older backend process once. Mobile endpoints remain intact.

## Environment

| Variable | Purpose |
| --- | --- |
| `CURRENCYAI_API_URL` | **Server-only** API origin; default `http://127.0.0.1:5000`. Use the remote backend's HTTPS URL in production. |
| `NEXT_PUBLIC_API_BASE_URL` | Browser-safe same-origin session boundary. Keep `/api/currency`; do not point it directly at Gemini or Express. |
| `SITE_URL` | Canonical public website origin. Set the final HTTPS site URL before building for deployment. |
| `NEXT_PUBLIC_ANDROID_APK_URL` | Local `/downloads/CurrencyAI-v1.0.1.apk` (default) or a real public HTTPS APK URL. Legacy `NEXT_PUBLIC_ANDROID_DOWNLOAD_URL` is still supported. |
| `NEXT_PUBLIC_ANDROID_VERSION` | Android release version displayed; currently `1.0.1`. |

Never put Gemini, SMTP, database or signing secrets in any `NEXT_PUBLIC_*` variable. Production rejects HTTP remote backend origins; loopback remains available for local previews. `.env.local` is ignored by Git. `.env.example` contains placeholders only.

## Pages

`/`, `/scan`, `/login`, `/signup`, `/verify`, `/forgot-password`, `/reset-password`, `/dashboard`, `/history`, `/profile`, `/settings`, `/settings/accessibility`, `/accessibility`, `/technology`, `/wearable`, `/download`, `/privacy`, `/terms`.

FAQ lives on the home page. Accessibility settings are available before login. Scans, dashboard, history, profile and account settings require an existing CurrencyAI account. Profile is read-only because the current API has no profile-edit endpoint. Accessibility preferences are browser-local; they do not overwrite Android settings.

## Actual endpoints

| Browser session-boundary endpoint | Existing or added Express endpoint |
| --- | --- |
| `POST /api/currency/auth/signup` | Existing `POST /auth/signup` |
| `POST /api/currency/auth/login` | Existing `POST /auth/login` |
| `POST /api/currency/auth/verify` | Existing signup/login `/auth/*/verify-otp`, selected from the server verification cookie |
| `POST /api/currency/auth/otp/resend` | Existing `POST /auth/otp/resend` |
| `POST /api/currency/auth/password/forgot` | Existing `POST /auth/password/forgot` |
| Password-purpose `POST /api/currency/auth/verify` | Existing `POST /auth/password/verify-otp` |
| `POST /api/currency/auth/password/reset` | Existing `POST /auth/password/reset` |
| `GET /api/currency/auth/me` | Existing `GET /auth/me` |
| `GET /api/currency/health` | Existing `GET /health` |
| `GET /api/currency/auth/challenge` | Web-only sanitized verification context; no token or OTP returned |
| `POST /api/currency/auth/logout` | Web-only cookie removal; no new backend auth semantics |
| `GET /api/currency/history` | Added authenticated `GET /web/history` |
| `POST /api/currency/scan` | Added authenticated `POST /web/scan` |

The added scan adapter reuses existing provider services and usage instrumentation. It sends no fabricated TFLite/OCR evidence. A combined denomination/security response avoids an extra security call; otherwise existing visual analysis runs after a denomination is resolved. Existing quota classification and bounded retries remain in effect.

Web history uses the existing user-owned history table, returns the latest 100 entries and the true total count, and saves no image bytes. Older Android entries without saved visual details are explicitly labelled unavailable, not guessed REAL/FAKE.

## Authentication and security

- Access and password-reset tokens stay in HttpOnly, SameSite=Lax, host-only cookies; production cookies are Secure. Tokens never enter localStorage or JSON responses to the browser.
- Existing email OTP verification, resend cooldown, expiry and password-recovery semantics are reused. The UI adds password confirmation and a nonbinding strength guide.
- The boundary allows only explicit endpoint paths, checks write origins, limits even chunked request bodies to 7 MB, forwards authentication server-side and sanitizes errors.
- The backend retains its existing auth and per-user scan rate/concurrency gates. Neither images nor API replies are service-worker cached.
- API keys, image Base64, raw image bytes, prompts and diagnostic score arrays are not rendered in the scanner.
- REAL means visually consistent; FAKE means suspicious visual evidence. This is not forensic authentication or RBI certification. SPECIMEN is always distinct from REAL. ₹2000 stays unsupported/INVALID.
- Uploads allow JPEG/PNG/WebP up to 12 MB, reject unusable dimensions, preserve aspect ratio, never upscale, resize the long edge to 1280 and produce JPEG at 0.9 quality. HEIC users receive a JPEG/PNG export instruction.
- Unique scan IDs, abort signals and ownership checks prevent late results from replacing a newer scan. Camera tracks and object URLs are released on cancellation/navigation.

## iPhone and PWA

Use a current Safari browser over HTTPS. “Use camera” requests a rear-facing live camera where supported; “Take a phone photo” uses the native capture picker. Upload remains available when permission or live camera fails. Camera availability and the picker depend on iOS/browser permissions. No native iOS app is advertised.

To install: Safari → Share → Add to Home Screen. The manifest includes app name, standalone mode, theme and maskable icons; the layout includes Apple touch icons and safe-area spacing. Installation must be checked on an actual iPhone.

The service worker caches only `/offline.html` and the app icon. Offline navigation shows an honest connection-required shell. Web scans require internet and never fabricate an offline result.

Spoken Guidance defaults to OFF until the authenticated user explicitly enables or declines it; the choice persists in `currencyai-accessibility` browser storage. `WebVoiceGuidanceProvider` owns a centralized manager: route changes and step generations cancel stale speech, and successful playback events prevent duplicates. It narrates public Home, Scan, account routes, selected/captured images, actual analysis start, full result reasons, errors and scan-again readiness. Passwords and OTP digits are never narrated. The combined web scan API does not expose denomination/OCR/security stage events, so no separate progress stages are invented.

When automatic playback is blocked or never starts, a compact keyboard-accessible notice invites interaction. The first click or Enter/Space resumes synthesis and announces the current guidance; a navigation gesture switches ownership to its destination before unlocking. Voice is not treated as disabled when autoplay is blocked. English voices prefer en-IN, then en-GB/en-US and another English system voice. The default rate is 0.95. Manual “Hear result” remains available with automatic guidance OFF. Real iPhone/Safari audio output still needs device validation.

## Build and run production locally

```powershell
cd D:\CurrencyAI\web
npm run typecheck
npm run lint
npm test
npm run build
npm run start
```

`npm run start` serves the completed build on port 3000. Stop the development preview before running it. The application needs a Next.js server; a static export cannot provide the session boundary.

## Tests

```powershell
cd D:\CurrencyAI\web
npm test
npx playwright install chromium
npm run test:e2e
```

The suite uses full Chromium because the lightweight Windows headless shell lacks the media support required by the fake-camera test. Fake camera/input/API responses exist only inside tests; they are not accuracy fixtures or production code.

Current checks: 28 web unit/security tests, 32 browser tests, 167 backend tests and 411 existing mobile tests. Browser coverage includes all 18 pages, 320/375/390/430/768/1440/1920 widths, keyboard, reduced motion, OTP/password paths, upload/camera fallback, live test-device camera, cancellation, every result state, complete long reasons, history filtering and enlarged controls. Automated WCAG A/AA checks pass on home, signup and accessibility settings; this is not a full accessibility certification.

An optional real-provider smoke runner is at `SERVER/scripts/smokeWebScan.ts`. It accepts a **prepared JPEG** and actual dimensions, uses the configured production model, logs only usage/result metadata and consumes real Gemini requests. Keep input photographs outside this repository. Do not run broad paid benchmarks unintentionally.

```powershell
cd D:\CurrencyAI\SERVER
npx tsx scripts/smokeWebScan.ts C:\path\prepared-note.jpg 1280 600
```

## Deployment

For a personal/non-commercial demonstration, use **Vercel Hobby** with project root `web`, install `npm ci`, build `npm run build` and the four environment variables above. Hobby is free within its limits and is restricted to personal/non-commercial use: [official plan](https://vercel.com/docs/plans/hobby).

Keep the existing Express backend and SQLite database on a separately reachable HTTPS host with persistent storage, SMTP configuration and provider credentials. Local SQLite is unsuitable for Vercel Functions' ephemeral filesystem: [official SQLite guidance](https://vercel.com/kb/guide/is-sqlite-supported-in-vercel). Free website hosting does not imply free backend persistence, SMTP or Gemini. Review host [function duration and payload limits](https://vercel.com/docs/functions/limitations) before launch. No deployment was performed as part of this task.

Before public launch: configure the real domain/HTTPS API, verify OTP delivery, review privacy/terms TODOs and provider retention settings, provide a real APK link, exercise an actual iPhone Safari camera/Home Screen/voice flow and recheck Core Web Vitals on deployed mobile hardware.

## Dependency note

Runtime `npm audit --omit=dev` reports zero vulnerabilities. The full audit currently reports five high findings in ESLint's transitive development tooling (`braces`/`micromatch`/`fast-glob`). No compatible patched `braces` release was available during this task. ESLint 9.39.5 is used because Next's current React lint plugin fails under ESLint 10's removed API. No lint errors were suppressed and no incompatible forced downgrade was applied. Recheck the development audit when patched tooling becomes available.

See [the complete 34-point report](../docs/CURRENCYAI_WEB_REPORT.md) and [the live smoke record](../docs/CURRENCYAI_WEB_SMOKE.json).

## Android direct download

The existing signed 1.0.1 master stays in the project release folder. A byte-identical copy is served from `public/downloads/CurrencyAI-v1.0.1.apk`. Homepage and `/download` use real anchor links with a download filename, public configuration and attachment headers. `/download` includes version, measured size, installation steps and expandable SHA-256 verification. iPhone prioritizes the web scanner; Android prioritizes the APK. Device detection only enhances presentation.

Run `npm run validate:download` after copying a new release. The predev/prebuild hooks verify the configured APK exists, generate its `.apk.sha256` file, and refresh measured public metadata. Missing artifacts fail validation instead of creating a broken link. Public URLs reject credentials, non-HTTPS external addresses and unsafe local paths. A configured external HTTPS release is checked with HEAD during validation.

The current APK is 255,728,236 bytes (243.9 MiB). The previous deployment guidance suggests Vercel Hobby; its CLI source-upload limit is 100 MB, while Pro allows 1 GB ([official limits](https://vercel.com/docs/limits)). The APK exceeds the Hobby upload limit by itself. For that deployment, host the release in stable public HTTPS download storage, configure `NEXT_PUBLIC_ANDROID_APK_URL`, and rebuild. `.vercelignore` and `.gitignore` exclude the large local APK; the release master and local served copy remain intact. No production release URL or deployment has been created automatically.

The existing v1.0.1 download filename contains an Android package reporting versionName 1.0.0 and versionCode 1. This pre-existing mismatch is disclosed under Verify download and tied to the exact verified checksum; Android was not modified. Full implementation and validation report: `../docs/WEB_VOICE_DOWNLOAD_REPORT.md`.

## Android release hosting on Vercel

Set these environment variables for the website, then redeploy:

- NEXT_PUBLIC_ANDROID_APK_URL=https://github.com/abhijit384/CurrencyAI-Releases/releases/latest/download/CurrencyAI-v1.0.1.apk
- NEXT_PUBLIC_ANDROID_VERSION=1.0.1

A valid external HTTPS APK URL is used by every Android download button. The build does not fetch it or require an APK in public/downloads. Release availability should be checked separately. Without a valid external URL, the default local public/downloads/CurrencyAI-v1.0.1.apk must exist. APK files stay ignored by Git. Public variables are captured at build time, so redeploy after changing them.
