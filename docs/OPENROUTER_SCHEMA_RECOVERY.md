# OpenRouter production schema verification

Provider remains `openrouter`; model remains `google/gemini-3.6-flash`. No credentials or Render settings were changed. No commit or push was made.

## Original incident and actual reproduction

Historical Render scan: `e7cbce82-5a0f-4c8a-8dda-040d1f3e5b03`. Its available log proves HTTP 200 followed by canonical denomination schema failure, but does not contain the failed content or issue paths. **The exact historical field/value and root cause remain unproven.** A synthetic flat response or a confidence value of 95 must not be represented as that captured failure.

Local reproduction used an existing genuine-500 image from `.tmp/provider-check/genuine-500.jpg`, the private existing SERVER/.env, and the real `analyzeDenominationEvidence` and `analyzeVisualSecurity` services called by production endpoints. It was not the benchmark utility. Fetch was restricted to the OpenRouter endpoint; image bodies, headers and keys were not dumped.

Before changes, the denomination service returned HTTP 200, canonical nested JSON, with no Zod issues. Normalization was not required for that response. The captured, sanitized actual JSON is in `SERVER/tests/fixtures/openrouter-live-denomination-500.json`. It contains denominationAssessment.denomination=500, detected=500, confidence=HIGH, visibleNumeral="500", explicit evidence arrays, and nested/top-level securityAssessment objects with NORMAL_BANKNOTE / VISUALLY_CONSISTENT. Response shape: `choices[0].message.content:string`, finish_reason=stop, no fences.

After changes, the same image passed both real services. The dedicated security service was intentionally exercised independently even though this denomination response also contained reusable combined security. The normal combined path still avoids a redundant security request.

```json
{
  "scanId": "openrouter-production-services-1791363613105",
  "provider": "openrouter",
  "model": "google/gemini-3.6-flash",
  "result": {
    "denominationValid": true,
    "denomination": 500,
    "securityReached": true,
    "securityValid": true,
    "securityAssessment": "VISUALLY_CONSISTENT",
    "documentType": "NORMAL_BANKNOTE"
  },
  "summary": {
    "scanId": "openrouter-production-services-1791363613105",
    "denominationRequests": 1,
    "securityRequests": 1,
    "retries": 0,
    "totalGeminiRequests": 2
  },
  "failures": [],
  "privateEnvUnchanged": true
}
```

Measured provider request times: denomination 12,223 ms; dedicated security 9,043 ms. Both HTTP 200, canonical validation passed, one request each, zero retries. Before-change denomination request: 11,042 ms. These are individual samples, not a latency benchmark or an authenticity accuracy guarantee. Locally fulfilled reproduction outcome B: successful denomination followed by security analysis.

## Benchmark versus production

| Item | Historical benchmark | Production service |
| --- | --- | --- |
| Prompt | Short user-only classifier | Existing independent denomination system prompt plus user context |
| Object | Flat currency_detected, denomination, unsupported_2000, numeric confidence, reason | Nested denominationAssessment and optional separate security blocks |
| response_format | json_object | json_schema, name denomination_evidence, strict=true |
| Provider routing | No parameter requirement | require_parameters=true |
| Temperature | 0 | 0 |
| Max tokens | 1000 | Existing 1500 cap |
| Model | google/gemini-3.6-flash | Same selected model |
| Image | JPEG Base64 data URL | Same JPEG data URL representation; system + user text/image array |
| Extraction | Assumed content string | String, text-part array, structured object or message.parsed; whole JSON fences |
| Validation | Only three typeof checks; confidence/reason were not actually checked | Unchanged strict CurrencyAI Zod schema and refinements |

Therefore the historical 16/16 result is not a CurrencyAI production-schema parity result. It cannot prove the real nested contract passes. Benchmark and production prompts, schemas, field names and validation were different. This explains the misleading benchmark confidence, not the unobserved exact bad field in the historical response.

## Changes

- OpenRouter requires schema-capable provider routing; removed silent HTTP-400 downgrade from strict schema to json_object. Existing one bounded transient retry remains; permanent parsing/schema errors are not retried.
- Extraction occurs before canonical validation, supports string/array/object/parsed output and complete JSON fences, and rejects incomplete/refused outputs. A null HTTP-200 envelope is treated as invalid response instead of a retryable network TypeError.
- Outgoing denomination schema requires denomination, confidence, visibleNumeral and evidence. Final Zod schemas are unchanged.
- Narrow OpenRouter-only normalization supports exact string denominations, flat-to-nested known field aliases, explicit security aliases, fractional numeric confidence, and explicitly declared PERCENT/0..100 confidence. Numeric confidence maps to the internal enum (>=0.9 HIGH, >=0.7 MEDIUM, otherwise LOW). Unmarked 95, unknown confidence, missing evidence, unknown keys and ambiguous numeral strings fail. No evidence/numeral is invented to turn a supported unresolved note into a verified note. Direct Gemini normalization remains unchanged.
- Positive unsupported-2000 flags/numerals are retained as an internal 2000 veto marker, never converted to a supported value. The server scan adapter returns final denomination=null, unsupported_2000=true, status=INVALID (the existing web API invalid-currency status) and does not call security. Tests cover numeric/string 2000, LOW confidence, explicit flags and conflicting aliases. Mobile fusion/TFLite/OCR remain untouched.
- Invalid optional combined security is diagnosed and removed while valid denomination survives; the dedicated security path remains available. Cloud failure does not produce REAL.
- Removed implicit cross-provider fallback so selected OpenRouter stays selected even during transient failures.
- Safe logs use [CurrencyAI AI Provider], provider/model/operation/scanId, AI_SCHEMA_ERROR / AI_PROVIDER_ERROR / AI_TIMEOUT, and compatibilityCode for existing GEMINI_* API codes. Zod diagnostics include bounded paths/code/expected/received category, optional safe numeric confidence preview, shape/fence metadata and normalization stage. Arbitrary error messages, unknown keys and observation strings are omitted.
- Model content preview is opt-in only when NODE_ENV=development and CURRENCYAI_SCHEMA_DIAGNOSTICS=1. Production has no model-content preview even if the flag is set. No full provider envelope logging.

## Regression coverage

Captured canonical live JSON, string denomination, fractional confidence, explicit percentage, unmarked 95 rejection and exact confidence issue path, missing confidence/evidence, wrong enum, ambiguous numeral string, unexpected fields, null/background, 2000 numeric/string/flag/conflicting alias, malformed JSON, fences, content arrays/objects/parsed field, truncated completion, null HTTP-200 envelope without retry, schema-invalid HTTP200, dedicated security progression with usage 1/1, combined result reuse, denomination preservation during invalid security, diagnostic redaction, production previews disabled, transient/permanent error bounds and no provider switch.

The historical failed response fixture cannot be created honestly because it was not captured. The actual successful live response is a regression fixture, and malformed representation fixtures are explicitly synthetic.

## Files changed for this work

- SERVER/src/services/aiProviders/openrouterProvider.ts
- SERVER/src/services/aiProviders/securityVisionProvider.ts
- SERVER/src/services/denominationEvidenceService.ts
- SERVER/src/services/visualSecurityService.ts
- SERVER/src/services/geminiResponseBoundary.ts
- SERVER/src/services/geminiFailure.ts
- SERVER/src/services/aiSchemaDiagnostics.ts (new)
- SERVER/src/services/webScanService.ts (server-only 2000 hard veto)
- SERVER/tests/ai-provider.test.ts
- SERVER/tests/openrouter-production-boundary.test.ts (new)
- SERVER/tests/fixtures/openrouter-live-denomination-500.json (new)
- docs/OPENROUTER_SCHEMA_RECOVERY.md (this report)

Existing unrelated mobile/web/benchmark changes in the working tree were not part of this work. Temporary local runners/results under SERVER/.tmp/openrouter-schema are ignored and not production code.

## Validation

- npm run typecheck: PASS.
- npm run lint: PASS, zero warnings/errors.
- npm test: PASS, 19 files / 289 tests; new production-boundary suite contains 28 cases.
- npm run build: PASS.
- Final canonical denomination/security validators: unchanged.
- Private SERVER/.env hash unchanged across live verification; exact private credential values absent from changed source/tests/fixture/report.
- No .env staged, no files staged, no commit/push/deploy performed.
- Production remains unchanged; local parser/diagnostic changes are validated. The historical failed field/value remains unverified, so historical resolution cannot be guaranteed from this successful sample.
