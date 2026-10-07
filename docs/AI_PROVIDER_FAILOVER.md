# CurrencyAI ordered AI failover

## Fixed provider order

1. Gemini Direct: `gemini-3.6-flash`.
2. Groq: `qwen/qwen3.8-27b`.
3. OpenRouter: `dots-studio/dots-3-note-preview:free`.

Each operation tries providers sequentially and stops on strict canonical validity. Every provider gets at most one generation request; there are no same-provider retries, capability probes, model cycles, or paid OpenRouter fallbacks. A scan can have denomination and security operations; a valid combined denomination/security response is reused through the existing service logic.

Technical failures (rate limit, provider unavailable, transport/timeout, auth/billing, empty/malformed output, canonical schema failure) can advance to the next configured provider. Valid business outcomes, including unsupported currency, Background, specimen, suspicious evidence and uncertainty, terminate the chain. Missing credentials skip a provider without sending a request.

The cloud budget is 30 seconds shared across operations in the scan's existing usage scope. Gemini and Groq each receive at most 8 seconds; Dots receives at most 14 seconds, always limited by the remaining scan budget and caller timeout. User cancellation stops the chain. The budget covers cloud processing, not image preparation, uploads or service wake-up. Existing Render wake behavior is unchanged.

## Safety and compatibility

All providers cross the existing strict denomination/security schemas before they can win. Narrow representation normalization is retained. Groq uses strict JSON Schema and an additional evidence-oriented prompt that prohibits unsupported series/side/feature assertions. LOW or missing security confidence, poor-quality images and non-normal documents cannot become VISUALLY_CONSISTENT through the new boundary.

Existing independent numeral-mismatch guards, local denomination authority, specimen rules, strong local Background safeguards and the absolute unsupported ₹2000 veto remain in place. Total cloud failure preserves established local denomination and unavailable security; it never forces REAL. The existing REAL/FAKE presentation and disclaimer remain unchanged.

Dots reasoning is disabled only in its model-specific options. OpenRouter routing sets zero maximum prompt and completion price and uses the exact `:free` endpoint.

Provider-neutral attempt and scan-summary logs identify actual providers, models, position, HTTP status, latency and zero retries. Legacy Gemini usage counters and public response shapes remain compatible; those counters count actual requests to all providers.

## Render configuration

Set these non-secret variables on the existing backend service:

```dotenv
AI_PROVIDER_PRIMARY=gemini
AI_PROVIDER_SECONDARY=groq
AI_PROVIDER_TERTIARY=openrouter
AI_CLOUD_TIMEOUT_MS=30000
GEMINI_MODEL=gemini-3.6-flash
GEMINI_SECURITY_MODEL=gemini-3.6-flash
GROQ_MODEL=qwen/qwen3.8-27b
OPENROUTER_MODEL=dots-studio/dots-3-note-preview:free
```

Keep existing `GEMINI_API_KEY`, `GROQ_API_KEY` and `OPENROUTER_API_KEY` private and unchanged. Ensure the existing Groq secret is available in Render. Never put their values in Git or public frontend variables. The old `AI_SECURITY_PROVIDER` cannot override ordered runtime failover. `GEMINI_FALLBACK_MODEL` is unused by the manager. Keep existing auth, database, mail and CORS settings.

Deploy the pushed master commit only after applying the configuration. Check `/health`, then run an authenticated scan using the existing website/mobile session and inspect provider-neutral attempts and scan summary. Health alone does not prove model access or deployment of this commit.

## Validation and live local smoke (2026-10-07)

- Backend typecheck, lint and build passed.
- All 371 tests passed in 22 files: historical 338 plus 33 failover regressions.
- Tests cover bounded provider order, 429/5xx/auth/billing, schema/malformed/empty failures, cancellation, shared deadline, terminal business outcomes, cloud failure preserving denomination, uncertainty, zero-price Dots routing and safe logs.
- One real local `scanWebImage` check used the already tracked user-provided ₹100 fixture and the existing private provider credentials.
- Scan `web-smoke-1791372978361`: Gemini HTTP 503 in 6,174 ms; Groq HTTP 200 with strict canonical validity in 1,962 ms; Dots not called.
- Result: denomination ₹100, security VISUALLY_CONSISTENT through the existing combined result, user-facing REAL. Total service time 8,152 ms; 2 denomination requests, 0 separate security requests, 0 retries.
- This is one production-equivalent local service check, not a deployed production scan or an authenticity-accuracy benchmark. No additional benchmark/model shopping was performed.

No authenticated Render dashboard/CLI access or production user session was available in this task. Production environment updates, deployed-commit verification and an authenticated production AI smoke test remain pending. Do not report production ready until those checks pass.

Mobile, website, keys, billing and deployment configuration were not changed by this implementation.
