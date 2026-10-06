# Gemini usage instrumentation

The usage instrumentation records usage only. The subsequent
[quota correction](GEMINI_QUOTA_REPORT.md) prevents exhausted-quota retries. The
latest [visual-security optimization](VISUAL_SECURITY_OPTIMIZATION_REPORT.md)
removes capability GETs from dedicated security and optimizes its image/prompt;
denomination recovery and existing preliminary-security reuse remain unchanged.
No denomination/security consolidation has been introduced.

## What is counted

Each invocation of the backend vendor `fetch` emits:

```text
[CurrencyAI Gemini Usage] {
  scanId,
  requestNumber,
  operation,
  endpoint,
  retryAttempt
}
```

`requestNumber` starts at 1 and increases across denomination and security operations
for the same authenticated user and scan ID. It counts the model-capability GET,
each `:generateContent` POST, and dispatched retries. The operation is `denomination`
or `security`; a capability GET is charged to the operation that needed it.
The endpoint excludes URL credentials and query strings. Headers, API keys, prompts,
image data and response data are never passed to the usage logger.

`retryAttempt` is zero for the first invocation of an endpoint within an operation,
and one for its actual repeat. If the capability GET retries, the first generation
POST still has `retryAttempt: 0`. Scheduling a retry and cancelling during its
backoff does not increment the count.

These are outbound HTTP attempts, not an invoice or a count of billed generations.
A network failure may occur before Google receives the request. A capability GET
is a Gemini API request, but does not generate content.

At the existing transaction's final commit, the app sends one non-blocking
`POST /analysis/gemini-usage/complete` with `X-Scan-Id`. This is a CurrencyAI
telemetry request; it makes **zero Gemini requests** and does not hold up navigation.
The backend logs:

```text
[CurrencyAI Gemini Usage Summary] {
  scanId,
  denominationRequests,
  securityRequests,
  retries,
  totalGeminiRequests
}
```

`denominationRequests + securityRequests === totalGeminiRequests`.
Retries are already included in the two operation counters and the total; do not
add them again. Completion is idempotent. If an operation is still running, the
endpoint returns 202 and the backend prints the summary after that operation settles.
The mobile console also mirrors a completed backend summary. Do not sum the two
copies. Request-by-request vendor logs are in the backend console.

## Current successful scan paths

The following counts assume one server process, one configured model, sequential
operations, no transport failures, and no capability-cache expiry between operations.

| Current path                                                                               | Generation POSTs | Actual Gemini requests, warm cache | Actual Gemini requests, cold cache |
| ------------------------------------------------------------------------------------------ | ---------------: | ---------------------------------: | ---------------------------------: |
| Local denomination resolved; dedicated security check                                      |                1 |                                  1 |                                  1 |
| Denomination recovery returns a definitive security assessment; dedicated security skipped |                1 |                                  1 |                                  2 |
| Denomination recovery followed by dedicated security                                       |                2 |                                  2 |                                  3 |

Denomination recovery caches model capability metadata for five minutes. Restarting
the backend or allowing that cache to expire adds a capability GET to the next
denomination operation. Dedicated security always sends generation directly.
The cache is deliberately not reused in `NODE_ENV=test`; cache tests temporarily
exercise the unchanged development recovery-cache policy with unique test models.
Concurrent cache misses can each perform a capability GET, and the logger counts
each of them. Retries increase the actual count above the table.

Unsupported/rejected inputs, unavailable primary recognition, or scans that resolve
entirely locally can have zero vendor requests. Denomination uncertainty may use
recovery without ever becoming eligible for security. A second-side capture begins
a separate scan ID; inspect both summaries when measuring a two-capture interaction.

## Measuring a physical scan

1. Restart the backend with this instrumentation and reload the app's JavaScript.
2. Keep the backend running throughout the scan. Run one physical-note scan through
   its final result.
3. Match its `ScanLifecycle final-commit` scan ID to all backend `Gemini Usage` logs
   and its `Gemini Usage Summary`. The summary is the measured total for that scan.
4. For a warm-cache measurement, perform a second scan within five minutes using
   the same model and backend process. Compare the endpoint list and summary.

The diagnostic counters are process-local, isolated by authenticated user plus scan
ID, and retained for 30 minutes of inactivity. They do not provide an aggregate
across server restarts or multiple workers. Use one backend process for this physical
measurement; a distributed deployment would need shared counters or central log
aggregation before treating a cross-worker summary as exact. If completion telemetry
is unavailable, the app prints `Gemini Usage Diagnostics summary-unavailable` rather
than inventing a zero. The individual backend vendor logs remain available.

No Android device was attached to this workspace during verification. The table was
verified using the real authenticated routes and mocked vendor responses. The user
subsequently supplied instrumented logs from a physical ₹10 scan, described below.
The earlier, uninstrumented physical scan timeline cannot establish its exact count.

## Observed physical scan

For scan `682ids0j5cp-mus9jx2m-1`, the user supplied all three numbered vendor
request events and its completion summary:

```json
{
  "scanId": "682ids0j5cp-mus9jx2m-1",
  "denominationRequests": 0,
  "securityRequests": 3,
  "retries": 1,
  "totalGeminiRequests": 3
}
```

The exact sequence was:

1. Security operation's capability GET for `gemini-3.5-flash`, retry attempt 0.
2. Security `:generateContent` POST, retry attempt 0; Google returned HTTP 503.
3. Security `:generateContent` POST, retry attempt 1; it timed out.

Security finished with backend HTTP 503 after approximately 60.55 seconds.
This is an observed **failed/retried** security check, not a successful REAL/FAKE
analysis. There was no denomination generation and no duplicate security operation;
the extra generation was the previous status-based bounded retry. The completion telemetry
endpoint returned HTTP 200 and made no Gemini request.

The user subsequently confirmed that the initial failure was caused by exhausted
Gemini quota. The original logs did not include the provider error body, so its
exact payload cannot be reconstructed from those logs. The historical count of
three requests remains accurate. With the quota correction, a provider response
that identifies exhausted quota stops immediately: zero retries, one generation
POST at most. Dedicated security now skips the capability GET even when cold.

For the updated local-denomination/security-only path, a successful first generation
requires exactly one request with either a warm or cold backend.
A follow-up physical scan with a successful security response is still needed to
observe that normal successful case on the user's device. Quota handling is now
covered by controlled backend and mobile pipeline regression tests.

## Can the target be reached without changing working results?

The one-generation target already holds for a locally resolved denomination, and
for recovery responses that include a definitive accepted security assessment.
The existing scan pipeline skips a dedicated security request for both
`VISUALLY_CONSISTENT` and `SUSPICIOUS`. This change preserves that optimization.

For the two-generation recovery path, the second request is currently needed when
the preliminary security assessment is missing or `UNABLE_TO_VERIFY`. Removing it
would change results that currently become REAL/FAKE through that dedicated check.
There is no unconditional redundant second generation to delete safely.

A combined denomination/security generation is possible as a future change, but
equivalent REAL/FAKE behavior has not been demonstrated. The current denomination
prompt explicitly asks for denomination evidence ONLY, while the dedicated security
prompt analyzes denomination-specific features using the already resolved value.
Simply merging their prompts or accepting incomplete combined evidence would change
the model task and may change classifications.

A consolidation experiment should retain independent denomination evidence, bind
security evidence to the accepted denomination and current crop, preserve the
existing result policy, and keep the dedicated fallback for missing/inconclusive
security. Compare denomination and REAL/FAKE/inconclusive results against the current
pipeline on the same physical-note images before enabling it. One generation can
then be the common successful path, with a second request only where required.

The latest visual-security optimization removes the capability GET from dedicated
security and handles model configuration failures from the generation response.
The normal strong-local path therefore meets **one HTTP request** as well as one
generation. Denomination recovery retains its existing capability verification.

## Latest successful physical recovery scans

The user supplied these accepted Gemini responses and matching usage summaries:

| Physical scan                 | Denomination requests | Security requests | Retries | Total | Backend transport total | Preliminary security |
| ----------------------------- | --------------------: | ----------------: | ------: | ----: | ----------------------: | -------------------- |
| ₹500 `a6rm90rm51l-musd3iup-1` |        2 (GET + POST) |                 0 |       0 |     2 |                 8545 ms | VISUALLY_CONSISTENT  |
| ₹10 `a6rm90rm51l-musd4jz2-2`  |              1 (POST) |                 0 |       0 |     1 |                 8602 ms | VISUALLY_CONSISTENT  |

Both denomination responses were HTTP 200 with HIGH denomination confidence.
These establish successful recovery-path counts; they do not measure the new
direct-security upload profile or its performance. Existing definitive preliminary
security reuse explains the absence of a separate security call.

## Verification

New tests compare counters with actual mocked vendor fetch invocations through
authenticated routes: cold/warm security, cold/warm recovery plus security, preserved
security assessment values, generation and capability retries, cancelled backoff,
completion during in-flight work, duplicate completion, user isolation, invalid input,
unconfigured Gemini, and pre-request cancellation. Mobile tests verify non-blocking
completion, final-commit deduplication, stale scan handling, summary validation, and
logging only the allowed fields even if an unexpected payload includes private data.
Existing pipeline tests also cover skipping dedicated security for definitive
combined results and preserving fallback behavior.
