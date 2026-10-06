# Gemini availability recovery — 7 October 2026

Production scan 9a7f1968-a7fc-43f0-8571-7eb49c32c2d9 failed with GEMINI_TEMPORARILY_UNAVAILABLE, HTTP 503, after two denomination generation requests and one retry. Security was not reached. Render health returned HTTP 200 with {"status":"ok"}; that does not verify the provider.

A direct local-backend-credential probe reproduced gemini-3.5-flash metadata HTTP 200 but generation HTTP 503 / UNAVAILABLE. Flash Lite produced a valid structured response. This does not prove local and Render keys are identical. The user explicitly approved testing and switching to Flash Lite.

Local SERVER/.env and the tracked .env.example now select gemini-3.5-flash-lite for both GEMINI_MODEL and GEMINI_SECURITY_MODEL. Private credentials are unchanged and never logged. Render configuration must be changed separately; updating a local .env or .env.example does not update Render.

## Backend fixes

- Apply the existing dedicated-security prose normalization to optional combined security reasons. Assessment enums and document type are not rewritten by prose normalization.
- Reject/drop malformed optional security blocks without erasing otherwise valid denomination evidence; core denomination schema and authenticity-word rejection remain strict.
- Align optional combined-security instructions with the existing dedicated analyzer criteria, including either note side, normal wear/lighting limitations, and concrete evidence for suspicion.
- Preserve specimen/unsupported-note precedence, classification mapping, usage counters, and bounded retry behavior. No TFLite, OCR, mobile, or website UI changes.

## Live smoke tests

Identical selected image bytes were used for the before/after boundary and instruction checks. These are existing dataset photos, not a forensic authenticity benchmark.

| Path | Result | Total time | Actual Gemini requests | Retries |
| --- | --- | --- | --- | --- |
| ₹500 web | REAL | 5890 ms | 2 | 0 |
| ₹10 web | REAL | 2690 ms | 1 | 0 |
| ₹500 mobile security analyzer | VISUALLY_CONSISTENT | 2503 ms | 1 | 0 |

The first web sample includes a metadata capability probe plus one generation request. The next warm scan uses one generation request. Valid combined security is reused without an extra security request.

An initial Flash Lite combined ₹500 response contained forbidden authenticity prose; after normalization it still classified the note SUSPICIOUS while the dedicated analyzer returned VISUALLY_CONSISTENT. The final instruction alignment produced VISUALLY_CONSISTENT on that same image. This limited smoke test does not establish complete model parity. Earlier benchmark disagreements remain documented in SPECIMEN_SECURITY_REPORT.md.

Selected fixtures: Indian currency dataset v1/test/10__206.jpg and Indian currency dataset v1/test/500__262.jpg from D:/archive.zip; ignored diagnostic copies under .tmp/provider-check. They are not bundled with the app. Actual specimen, deliberately suspicious/counterfeit and real blurry capture categories: Representative fixture pending.

## Production activation

1. Deploy the backend source changes from GitHub to Render.
2. Set server-only GEMINI_MODEL=gemini-3.5-flash-lite and GEMINI_SECURITY_MODEL=gemini-3.5-flash-lite in the existing Render service, preserving GEMINI_API_KEY.
3. Save/Rebuild/Deploy, then run a production web and app scan. Verify the Usage endpoint shows gemini-3.5-flash-lite:generateContent and no provider 503 failure.
4. No mobile APK rebuild or Vercel UI rebuild is required for this server-side change.

Validation: backend typecheck, lint, full test suite (199 tests / 15 files), and compilation passed. New regressions cover top-level/nested combined prose, malformed optional security, specimen precedence and strict core denomination evidence.

Provider error categories are interpreted from the actual payload. Reference: https://ai.google.dev/gemini-api/docs/troubleshooting
