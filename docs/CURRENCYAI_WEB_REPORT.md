# CurrencyAI Web — requested 34-point implementation report

Completed 6 October 2026. Active project: **D:/CurrencyAI**. The obsolete D:/CurrencyAI-codex/CurrencyAI path was not used. This task adds a separate web application; pre-existing mobile/backend changes from earlier tasks were preserved.

## 1. Exact web directory

`D:/CurrencyAI/web`.

## 2. Framework and versions

Next.js **16.3.8**, React/React DOM **19.3.0**, Tailwind CSS/PostCSS **4.3.3**, TypeScript **6.0.3**. Stable registry versions were checked. ESLint **9.39.5** is the latest compatible major for the installed Next React plugin; ESLint 10 failed on its removed `getFilename` API. Packages and a lockfile are included; no beta/canary framework was selected.

## 3. Routes created

All 18 requested routes: `/`, `/scan`, `/login`, `/signup`, `/verify`, `/forgot-password`, `/reset-password`, `/dashboard`, `/history`, `/profile`, `/settings`, `/settings/accessibility`, `/accessibility`, `/technology`, `/wearable`, `/download`, `/privacy`, `/terms`.

Also: the allowlisted `/api/currency/[...path]` server boundary, manifest, robots, sitemap, friendly loading/error/not-found states and an offline page. FAQ is on the home page.

## 4. Main visual and 3D architecture

Original graphite/emerald/gold identity, layered surfaces, glass panels, restrained shadows, system typography and serif section accents. CSS perspective creates a phone surrounded by six denomination cards; the phone shows an explicitly illustrative scan/result/voice sequence. Reusable icon, result, auth, state, navigation, architecture and wearable components live separately from pages. Technology includes an eight-stage Android architecture diagram, with a clear explanation that the web uses browser preparation and server analysis.

## 5. 3D libraries

None. CSS transforms, perspective, gradients and keyframes provide useful depth without a WebGL renderer, Three.js, heavy animation runtime or decorative video.

## 6. Currency visuals

Original abstract CSS cards show ₹10/20/50/100/200/500 with denomination-inspired accents and DEMO labels. There are no high-resolution banknote reproductions. Genuine dataset images are kept outside the application bundle and used only for an authorized smoke test.

## 7. Desktop animation

Gentle denomination floating, a scan beam, illustrative processing/result transitions, waveform motion, connecting-line pulses, hover depth and small mouse-position tilt. Core text and navigation do not depend on animation.

## 8. Mobile animation

Dedicated single-column hero, smaller perspective scene, responsive denomination grid and restrained CSS motion. No continuous WebGL workload. Scene bounds were corrected for tablet/mobile; tested widths do not scroll horizontally.

## 9. Reduced motion

System `prefers-reduced-motion` stops animation/transitions and tilt. A browser-local accessibility setting also disables motion. The scene preserves its responsive scale and information when animation stops.

## 10. Existing backend endpoints reused

`/auth/signup`, `/auth/signup/verify-otp`, `/auth/login`, `/auth/login/verify-otp`, `/auth/otp/resend`, `/auth/password/forgot`, `/auth/password/verify-otp`, `/auth/password/reset`, `/auth/me`, `/health`. The new adapter reuses existing denomination and visual-analysis services, history repository, authentication middleware, request gate and Gemini usage instrumentation. Android analysis endpoints are unchanged.

The endpoint mapping is fully documented in [web/README.md](../web/README.md).

## 11. Backend endpoints added

Authenticated **POST `/web/scan`** and **GET `/web/history`**. Both are mounted under their own namespace. No existing endpoint was removed or redefined. The server returns only typed user-facing scan/history data. Existing database tables are reused; this task adds no database migration.

## 12. Authentication architecture

Browser requests use one typed API client and same-origin Next server handlers. Access/reset tokens are HttpOnly, SameSite=Lax, host-only cookies, Secure in production; neither appears in browser JSON or localStorage. Signup/login/password OTP purposes come from server verification context. Existing cooldown, expiry, reset and revocation semantics remain intact. Password confirmation, visibility controls and a simple strength guide are UI additions. Native account credentials/semantics are unchanged.

Writes require the expected Origin. Unknown proxy targets are rejected. Chunked bodies as well as Content-Length are bounded. Upstream error payloads are sanitized.

## 13. Web scanner architecture

Authenticated capture/upload → validated browser image preparation → unique scan ID and abort/ownership tracking → Next session boundary → isolated backend web adapter → existing services → REAL/FAKE/SPECIMEN/UNABLE/INVALID result.

No fabricated TFLite scores, OCR text or image-quality measurements are supplied. Denomination requires high-confidence visible numeral and corroborating evidence in this web adapter. Native Android fusion/thresholds are not modified. Combined security evidence is reused; a separate security call runs only if needed after denomination resolution. Provider failure preserves a resolved denomination and does not invent REAL/FAKE.

## 14. iPhone camera behavior

Standards-based `getUserMedia`, rear-camera preference, muted `playsInline` preview and JPEG capture. HTTPS/secure context and permission are required. Native phone capture remains available if live camera is unsupported. Camera tracks are stopped on close, cancel and navigation, including a late permission response. Chromium's fake-device camera test passed; **actual iPhone Safari remains a manual hardware check**.

## 15. Upload fallback

JPEG/PNG/WebP, maximum 12 MB, dimension checks, 40-megapixel input bound, no upscaling, 1280-pixel long-edge resize and JPEG quality 0.9. Aspect ratio is preserved. HEIC gets a clear export-to-JPEG/PNG instruction. Object URLs are released. Permission-denied and offline flows retain useful controls without generating fake results.

## 16. PWA

Manifest, standalone display, 192/512 maskable icons, Apple touch icon, theme color, responsive viewport and safe-area spacing. Safari Add to Home Screen instructions are on Download. The worker caches only an offline explanation and icon; no API/auth response or uploaded image is cached. Offline web analysis is explicitly unavailable. No native iOS app is claimed.

## 17. Voice

Browser speech synthesis, visible toggle, short home/capture/processing/result phrases and a direct “Hear result” control. Scan ID deduplication prevents rerender repeats; route changes stop stale speech. Speech permission, available voices and iOS playback behavior depend on browser/device. Screen-reader access is independent of optional speech.

## 18. Accessibility

Semantic headings/forms, labelled controls, keyboard skip link, visible focus, accessible mobile menu, textual/icon statuses, naturally expanding evidence, live status/error messages, focus on errors/results, large controls, browser-local contrast/text/interface/motion preferences. Settings are available without login. Automated WCAG A/AA checks pass on home, signup and accessibility settings; enlarged text/interface layouts pass at 320 px. Full assistive-technology certification is not claimed.

## 19. SPECIMEN

Existing document classification remains authoritative. SPECIMEN is a separate amber “Not Valid Currency” result and never becomes REAL. Suspicious issuer text such as Children Bank of India is not independently relabelled as a specimen by this web adapter. No specimen/fake fixture was fabricated for accuracy claims.

## 20. REAL, FAKE and UNABLE

Normal-banknote VISUALLY_CONSISTENT → REAL; normal-banknote SUSPICIOUS → FAKE; unresolved/unknown/failed visible assessment → UNABLE TO VERIFY. Full supplied reasons and limitations are shown without line clamping or fixed evidence height. “Automated visual assessment — not a guarantee of authenticity” is visible. UI tests cover all states; they do not measure counterfeit-detection accuracy.

## 21. ₹2000

High-confidence corroborated ₹2000 evidence yields INVALID/unsupported, not a supported denomination or REAL. The browser result contract cannot accept 2000 as a normal amount. Existing Android ₹2000 behavior is untouched.

## 22. Android APK status

Download says **Android release coming soon** because no real public APK URL was configured. `NEXT_PUBLIC_ANDROID_DOWNLOAD_URL` enables the button only for an HTTPS release URL. Android is presented as the preferred native experience.

## 23. Environment and secrets

Server-only `CURRENCYAI_API_URL`; browser-safe `/api/currency` base; canonical `SITE_URL`; optional public APK URL. Placeholder `.env.example`, ignored local environment. Gemini/auth/SMTP/database credentials remain in the existing backend. Remote production API origins must be HTTPS.

All **18 production browser JavaScript bundles** were checked against the configured Gemini/auth/SMTP secret values: **zero matches**. Logs do not include keys, image Base64 or raw bytes. The optional smoke script logs usage/result metadata only.

## 24. Files created

**77 files under web/** and **9 supporting files**, **86 total**, excluding dependencies/build/test-runner artifacts and secrets. This includes framework-generated web instruction files and QA images, not 86 independent features. Exact inventory: [CURRENCYAI_WEB_FILES.json](CURRENCYAI_WEB_FILES.json).

Main groups: `web/app`, `components`, `features/{auth,scan,account,public}`, `hooks`, `lib`, `services`, `public`, `tests`; config, environment example, lockfile and README. Backend additions are `webRoutes.ts`, `webScanService.ts`, `web-scan.test.ts`, `scripts/smokeWebScan.ts`. Supporting deliverables include this report, file inventory, real smoke JSON and desktop/mobile previews.

## 25. Existing files modified in this task

Only four: `SERVER/src/app/createApp.ts` mounts `/web`; root `tsconfig.json`, `eslint.config.js` and `vitest.config.mts` exclude the independent web app. The mobile runner otherwise searched nested web dependencies; isolation fixes that without altering mobile tests. All other Git changes visible in the existing checkout predate this task and were preserved.

## 26. Compatibility

No Android app source, model weights, preprocessing contract, OCR, fusion thresholds, camera, localization, security prompts/policy, voice ownership or mobile dependencies were modified in this task. Existing mobile checks pass. Backend additions are isolated and existing service settings are reused. Legacy Android history with a stored JSON `null` analysis is explicitly handled and tested, rather than failing or guessing authenticity.

## 27. Typecheck

Web **PASS**; backend **PASS**; existing mobile project **PASS**.

## 28. Lint

Web **PASS, no warnings**; backend **PASS**; existing mobile project **PASS**. No `any`, `@ts-ignore` or lint suppression was introduced to hide validation failures.

## 29. Tests and measurements

| Suite | Result |
| --- | --- |
| Web unit/contracts/session boundary | **28 passed** |
| Browser product tests | **32 passed** |
| Existing backend plus isolated web adapter | **167 passed** |
| Existing mobile regression suite | **411 passed** |
| Total automated checks | **638 passed** |

Browser widths: **320, 375, 390, 430, 768, 1440, 1920**. Coverage: 18 routes, signed-out protection, keyboard, system/user reduced motion, OTP/login/signup/reset, camera/upload/denied fallback, fake camera capture, offline, processing/cancelled stale reply, all five statuses, 1/2/3/5-length long reasons, filters, preferences and enlarged UI. Assertions use test-only responses, not production fake results.

Real provider smoke: one existing genuine ₹500 dataset image, prepared 1280×939 JPEG, **₹500 / REAL**, four complete reasons, **8,871 ms total**, **one generation + one capability lookup**, **zero retries**, **zero separate security requests**. Record: [CURRENCYAI_WEB_SMOKE.json](CURRENCYAI_WEB_SMOKE.json). This is a functional smoke test, not an authenticity or physical-device benchmark. The capability cache was cold; this task does not alter its existing behavior to promise exactly one HTTP request for every scan.

**Representative fixture pending:** actual marked specimen, deliberately suspicious/counterfeit and real blurry production-camera images. No measured specimen/counterfeit accuracy is claimed. No model retraining occurred.

## 30. Production build

Web **PASS**: all 18 requested pages prerendered; the session boundary remains a dynamic server route. Backend TypeScript build **PASS**. The built site is served locally on port 3000; browser smoke found no runtime page errors. Core Web Vitals, real Safari/VoiceOver and deployed provider latency still require hardware/deployment measurement; no unmeasured performance score is claimed.

Runtime dependency audit: **zero vulnerabilities** with `npm audit --omit=dev`. Full audit has **five high development-tooling findings** through ESLint's `braces`/`micromatch`/`fast-glob`; no compatible patched braces release was available. An incompatible forced ESLint-config downgrade was not applied. Recheck after upstream patches.

## 31. Exact local start command

```powershell
cd D:\CurrencyAI\web
npm run dev
```

Website: http://localhost:3000. **A production preview is already running there now; do not start a second listener.** Stop that preview first when switching to development. The existing validated backend is also running on port 5000; the web health boundary returns HTTP 200. Do not start a second backend listener.

## 32. Exact production commands

```powershell
cd D:\CurrencyAI\web
npm run build
npm run start
```

No static export: HttpOnly session handling requires the Next server.

## 33. Recommended free deployment

**Vercel Hobby for a personal/non-commercial demonstration**, project root `web`, install `npm ci`, build `npm run build`. It is free within limits and restricted to personal/non-commercial use: [official plan](https://vercel.com/docs/plans/hobby). Commercial launch must use an eligible plan/platform.

Keep Express/SQLite on a separate HTTPS host with persistent storage: Vercel Functions do not support durable local SQLite files, per [official SQLite guidance](https://vercel.com/kb/guide/is-sqlite-supported-in-vercel). Review [function duration/payload limits](https://vercel.com/docs/functions/limitations). Free frontend hosting does not make Gemini, SMTP or backend storage free. No external deployment was performed.

## 34. Manual setup and practical limits

Configure a real HTTPS domain/API origin and canonical URL; preserve valid backend auth/Gemini/SMTP/database settings; restart an old backend to load added routes; verify actual OTP delivery; supply a real APK release URL; finish privacy/terms TODOs and retention/operator/contact details. Profile edits remain unavailable because the existing API has no edit endpoint; history exposes the latest 100 records and true total. Preferences are local to the browser.

Check on an actual iPhone: Safari camera permission, native photo picker, HEIC conversion message, rear-camera capture, voice playback, VoiceOver, notch spacing and Home Screen installation. Test a physical Android scan after backend restart as a hardware confirmation; automated mobile/backend compatibility is already passing. Measure deployed mobile Core Web Vitals and image/provider behavior with representative real fixtures before making production performance/accuracy claims.

## Previews and guide

[Desktop preview](web-desktop-preview.png) · [Mobile preview](web-mobile-preview.png) · [Setup and API guide](../web/README.md).
