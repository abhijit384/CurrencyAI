# CurrencyAI cloud preparation and dashboard setup

6 October 2026. Active project: D:/CurrencyAI. Preparation only: no cloud service, database, account or email was created or deployed, and no commit/push was made. Existing private environment files and the signed APK were not changed.

## Render dashboard: enter these settings

Create a **Web Service**, connect the repository/branch containing these changes, select **Node** and the **Free** instance, and choose a region near the Neon project. Do this manually when ready. Disable automatic deployment if you want each future deployment to require a manual action.

| Field | Value |
|---|---|
| Root Directory | SERVER |
| Build Command | npm ci --include=dev && npm run build |
| Start Command | npm start |
| Health Check Path | /health |
| Runtime | Node 24 (SERVER/.node-version also pins the major) |
| Instance type | Free |

These commands come from the actual SERVER/package.json. TypeScript outputs dist/src/server.js, which npm start runs. Build dependencies must be installed even with NODE_ENV=production. No pre-deploy migration command is needed: additive schema initialization finishes before the listener opens. Render assigns PORT; do not force the local 5000 port in its dashboard. HOST must be 0.0.0.0.

### Environment variables (complete backend audit)

Enter private values directly in Render's Environment settings. Never put secrets in browser/mobile variables or a public repository. Examples below identify sources, not current secret values.

| Name | Render value / where to obtain it |
|---|---|
| NODE_ENV | production |
| NODE_VERSION | 24; consistent with the server's Node requirement and .node-version |
| HOST | 0.0.0.0 |
| PORT | Render supplies this; leave unset manually. Local fallback is 5000. |
| AUTH_SECRET | A private, stable random secret of at least 32 characters. For existing-account migration, privately copy the existing server secret to preserve JWT/OTP compatibility. For a fresh service, generate privately with a password manager or local cryptographic generator. Never use the development default or example placeholder. |
| DATABASE_URL | Copy the Neon PostgreSQL connection string from its Connect dialog, preferably the pooled endpoint for the selected database/role. Keep its TLS parameters (sslmode=require or a stricter verified mode). Contains the database password: private. |
| GEMINI_API_KEY | Privately copy the existing working server key. Obtain/manage it in the existing Google AI Studio project if needed. |
| GEMINI_MODEL | Copy the exact existing working model identifier. No model switch is required or performed. |
| GEMINI_SECURITY_MODEL | Optional: copy the existing override only if already configured. Otherwise omit it; current fallback to GEMINI_MODEL remains. |
| EMAIL_PROVIDER | brevo |
| BREVO_API_KEY | Create an API key in Brevo's SMTP & API / API Keys section. This must be the HTTP API key, not an SMTP password. |
| EMAIL_FROM | The exact verified Brevo sender email address, without a display-name wrapper. |
| EMAIL_FROM_NAME | CurrencyAI (default if omitted). |
| CORS_ORIGINS | Comma-separated exact real CurrencyAI web origins, HTTPS only in production, without paths or trailing slashes. Add your actual deployed origin once known; no wildcard, invented hostname or localhost. Empty allows no cross-origin browser access; the server-side web proxy and Android still work. |
| TRUST_PROXY_HOPS | 1 for the normal single ingress proxy setup, after verifying your actual Render proxy path. Keep 0 locally. Do not set unconditional trust=true. Verify rate-limit client IP handling at deployment, especially if an additional CDN/proxy is added. |

SMTP_HOST, SMTP_PORT, SMTP_SECURE, SMTP_USER and SMTP_PASS are **development-only transport settings** for this target deployment; omit them on Render. Production validation requires Brevo and does not fall back to SMTP. Optional SOURCE_SQLITE_PATH and CONFIRM_DATABASE_IMPORT are operator-only import inputs, not normal Render runtime variables. No other backend process.env configuration was found. Gemini configuration and decision code are unchanged.

## Neon dashboard

1. Create/select a Free Neon project and a PostgreSQL database (for example, name it currencyai). Choose a region close to Render.
2. In Connect, select the intended database and role. Copy its PostgreSQL connection URL privately; keep TLS enabled. Use a role that can create/alter the CurrencyAI tables in its schema for startup initialization.
3. Paste it into Render DATABASE_URL. Do not paste it into EXPO_PUBLIC_* or NEXT_PUBLIC_* variables.
4. Do not create duplicate users/history/OTP tables manually. Startup initializes the six existing table concepts: users, settings, history, otp_challenges, password_reset_challenges, password_reset_grants.
5. After manual deployment, check those tables exist, perform signup/login/password reset/history checks, and verify data remains after a service restart. Neon connectivity/TLS and real PostgreSQL lock behavior still require this live check; local tests use pg-mem.

### Keeping existing local users and history

Local SQLite data remains untouched. A fresh Neon database starts empty: accounts/history are not copied merely by deploying code. Use the optional **manual** importer if existing data should be transferred, before opening the service to users.

- Make a consistent SQLite backup including WAL state, using SQLite's backup facility or by stopping the local server before copying the database. Do not copy only a live .sqlite file while ignoring its WAL.
- On a trusted local machine, configure a private PostgreSQL DATABASE_URL and the same AUTH_SECRET, set SOURCE_SQLITE_PATH to that backup and CONFIRM_DATABASE_IMPORT=yes, then run npm run build and npm run db:import-local from SERVER. Do not commit the environment values or backup.
- The tool opens the source read-only, takes a consistent snapshot, locks the destination tables, requires all six destination tables to be empty, and inserts existing rows in foreign-key order inside one transaction. It never overwrites or clears existing cloud data. Any failure rolls back the destination import. Re-running after a completed import refuses a non-empty destination.
- It preserves hashes, user IDs, token versions, preferences, history and purpose-specific OTP/reset rows. Expired credentials remain expired. Existing tokens/challenges need the same AUTH_SECRET. Check table counts privately afterward. The importer has not been run against your data or any live Neon project.
- Remove the import-only variables afterward. Normal startup never imports local data.

## Brevo dashboard

1. Create/select a Free account and enable transactional email if activation/review is required for the account.
2. Add and verify the exact sender address under Senders, Domains & Dedicated IPs. If using an owned domain, add Brevo's requested DNS authentication records and wait for validation. Set EMAIL_FROM to the verified address.
3. Create a private HTTP API key under SMTP & API / API Keys and enter it in Render BREVO_API_KEY.
4. Use EMAIL_PROVIDER=brevo and EMAIL_FROM_NAME=CurrencyAI. Do not configure SMTP for this Render Free service.
5. After deployment, request a signup/login/reset OTP to an address you control and check receipt and Brevo's transactional delivery logs. No live email was sent during this work.

The transport calls POST https://api.brevo.com/v3/smtp/email with a private api-key header, a 10-second bound and the existing server-generated message/code. Provider errors, quotas and timeouts become the existing EMAIL_SERVICE_UNAVAILABLE response; there is no automatic second email or SMTP fallback. Provider response bodies, keys, OTPs and recipients are not logged. OTP generation/security stays in otpService, not in the provider.

## Final report (18 requested items)

1. **Before:** Node 24 node:sqlite DatabaseSync, a local SQLite file (or :memory: in tests), WAL and foreign keys; no ORM.
2. **PostgreSQL/Neon:** pg Pool selected by PostgreSQL DATABASE_URL, five connections, 15-second connect timeout, 30-second idle timeout. Existing repositories use one async database interface; SQLite remains available for development/tests. SQL parameters remain bound, millisecond fields are BIGINT, text JSON and API alias casing are preserved.
3. **Schema:** transactional, additive CREATE TABLE/INDEX IF NOT EXISTS and ADD COLUMN IF NOT EXISTS, guarded by a transaction-level PostgreSQL advisory lock. No DROP, TRUNCATE, destructive seed, duplicate auth tables or startup reset. OTP verification locks its row; resets lock user then grant and atomically revoke sessions/challenges. SQLite transactions are serialized to retain prior one-time semantics after async conversion.
4. **Email before:** Nodemailer SMTP with bounded socket/connect timeouts and the existing test delivery override.
5. **Email now:** Brevo HTTPS in production, SMTP retained for local development. OTP remains cryptographic, purpose-bound, five-minute expiry, attempt limited and one-use; existing resend/reset rules remain.
6. **Render environment:** complete names, public defaults and private value sources are in the table above. Production rejects local SQLite, missing/default auth secret, non-TLS database config, missing Gemini/Brevo configuration, non-public CORS origins and localhost-only binding. Validation errors identify names/rules, not secret values.
7. **Neon setup:** Free project/database, correct role/schema permission, TLS connection URL; startup initializes actual tables. Optional safe manual import for existing local accounts/history.
8. **Brevo setup:** transactional sending enabled, verified sender/domain, private HTTP API key; real delivery check pending dashboard setup.
9. **Root Directory:** SERVER.
10. **Build Command:** npm ci --include=dev && npm run build.
11. **Start Command:** npm start -> node dist/src/server.js.
12. **Health:** GET /health returns HTTP 200 and only {"status":"ok"}; no secrets/environment details.
13. **Host/port:** process.env.PORT with 5000 fallback; production requires 0.0.0.0. Database initialization finishes before listening. Fatal startup errors exit nonzero without raw secret-bearing errors; graceful shutdown closes the database pool.
14. **CORS:** exact configured origins only, localhost allowed only outside production, no wildcard credentials; no-Origin Android/server requests remain permitted. Authentication still applies to private routes. Configurable proxy hop count preserves meaningful IP throttling behind ingress. Transient database failures return a safe 503 rather than invalidating a valid session.
15. **Files changed:** see list below. No TFLite/OCR/camera/threshold/Gemini decision files, website design, signed APK, signing key or private .env was modified.
16. **Validation:** backend typecheck, lint, 190 tests / 15 files, build PASS. Web typecheck/lint, 63 tests / 5 files and production build PASS. Mobile typecheck, lint on the changed transport files and focused API/wake tests (7 tests) PASS. Final reset/PG regression recheck (24 tests) PASS; compiled server startup on 0.0.0.0 with an environment-assigned port and GET /health 200 PASS. Production dependency audit reported no known vulnerabilities. No live Neon/Brevo/Gemini calls were needed.
17. **Manual actions:** repository publication after your own review, dashboard setup, optional data import, explicit deployment, live auth/email/history tests, and then actual client URL updates/rebuild. Your current APK still uses its existing backend URL until rebuilt; this preparation alone does not make it cloud-connected.
18. **Secrets:** no current values inspected/displayed, committed, exposed in responses or placed in browser/mobile config. Existing .env/private storage ignored by Git; .env.example contains placeholders only. No automatic deploy, commit or push.

## Cold starts and client URLs

Render Free services sleep after inactivity and can take about a minute to start. The clients perform a health-only wake before a remote HTTPS operation: at most two 30-second health attempts, shared among simultaneous callers, with readiness cached for ten minutes. Requests can be cancelled. No auth/OTP/history/Gemini POST is retried. Local HTTP/LAN requests keep their existing path. Mobile then applies its existing operation timeout; web allows up to 155 seconds total and the BFF declares a 150-second function duration budget. After the bound, wording describes temporary startup rather than permanent failure. Verify your web host permits that function duration; a smaller hosting cap cannot be fixed by a browser timeout alone.

Once YOU provide the actual Render HTTPS URL:

- **Android:** set EXPO_PUBLIC_API_BASE_URL to that real URL and rebuild/re-sign the release APK. No URL was guessed or changed now. Remove the temporary release-only LAN cleartext exception before public distribution in that later mobile release task.
- **Web:** the current architecture uses an authenticated same-origin proxy. Set the **server-only CURRENCYAI_API_URL** to the real Render HTTPS origin. Keep **NEXT_PUBLIC_API_BASE_URL=/api/currency**. Pointing this public variable directly at Render would bypass the existing cookie/token bridge and break authentication; no such redesign was made. Set SITE_URL to your actual website origin and redeploy the website manually.
- **CORS:** add the real website origin(s) to Render CORS_ORIGINS, including any separately used production domain. Do not allow every arbitrary preview origin.

## Files for this cloud task

- SERVER/package.json, SERVER/package-lock.json, SERVER/.env.example, SERVER/.node-version
- SERVER/src/config/env.ts, database.ts, sqliteDatabase.ts, postgresSchema.ts
- SERVER/src/repositories/userRepository.ts, otpRepository.ts, historyRepository.ts
- SERVER/src/services/authService.ts, otpService.ts, passwordResetService.ts, emailService.ts
- SERVER/src/middleware/auth.ts, SERVER/src/app/createApp.ts, SERVER/src/server.ts
- SERVER/src/routes/authRoutes.ts, historyRoutes.ts, webRoutes.ts
- SERVER/src/tools/importLocalDatabase.ts
- SERVER/vitest.config.ts, SERVER/tests/api.test.ts, password-reset.test.ts, web-scan.test.ts
- SERVER/tests/cloud-config.test.ts, brevo-email.test.ts, postgres.test.ts
- src/api/client.ts, src/api/serviceWake.ts, tests/service-wake.test.ts
- web/lib/serviceWake.ts, web/services/api.ts, web/app/api/currency/[...path]/route.ts, web/tests/service-wake.test.ts
- docs/CLOUD_DEPLOYMENT_REPORT.md

## Sources checked

- [Render Free constraints, cold starts, SMTP and ephemeral files](https://render.com/docs/free)
- [Render Node version selection](https://render.com/docs/node-version)
- [Neon PostgreSQL connection guidance](https://github.com/neondatabase/website/blob/main/content/docs/get-started/connect-neon.md)
- [Brevo HTTPS transactional email](https://developers.brevo.com/docs/send-a-transactional-email)
- [Brevo Free daily sending limit](https://help.brevo.com/hc/en-us/articles/208589409-About-Brevo-s-pricing-plans)

Free services remain subject to quotas: Brevo currently allows 300 sends/day; Neon and Gemini have their own usage limits. Render Free's ephemeral filesystem is why production SQLite is rejected, and its SMTP port restrictions are why this transport uses HTTPS. A Free setup does not guarantee unlimited usage or instant availability.
