# Gemini quota classification and local fallback

Provider error bodies are now inspected before HTTP retry policy is applied, for
both the capability GET and generation POST. The provider message, canonical
status, `google.rpc.ErrorInfo` reason/quota metadata and
`google.rpc.QuotaFailure` violations can identify exhausted quota even behind
HTTP 503, 429 or 403. Explicit plain-text quota errors are handled too. Provider
messages, details, API keys and image Base64 are never logged or returned.

| Failure category                 | Existing retry budget                                    |
| -------------------------------- | -------------------------------------------------------- |
| `GEMINI_QUOTA_EXHAUSTED`         | Zero retries after this failure                          |
| `GEMINI_RATE_LIMITED`            | At most one bounded retry                                |
| `GEMINI_TEMPORARILY_UNAVAILABLE` | At most one bounded retry for temporary service failures |
| `GEMINI_TIMEOUT`                 | At most one bounded retry                                |
| `GEMINI_NETWORK_ERROR`           | At most one bounded retry                                |

Daily/monthly, zero-limit and depleted quota or credits stop immediately, even
when the error also contains a `RetryInfo` delay or minute-limit violation.
Minute/second quota violations remain rate limits. `RESOURCE_EXHAUSTED` alone is
ambiguous and does not establish depleted quota. Without a more specific provider
reason, the existing HTTP fallback applies; an empty/non-specific 503 is still
treated as temporarily unavailable. The existing retry budget, timeouts and
350 ms backoff remain in place. No additional quota-check request is introduced.

Google documents [minute and daily Gemini limits](https://ai.google.dev/gemini-api/docs/rate-limits),
[canonical API errors](https://ai.google.dev/gemini-api/docs/troubleshooting), and
[structured quota violations](https://github.com/googleapis/googleapis/blob/master/google/rpc/error_details.proto).
The distinction between non-retryable depleted quota and short-term throttling
implements CurrencyAI's requested scan policy.

Quota failures log `[CurrencyAI Gemini]` with the scan trace,
`category: "GEMINI_QUOTA_EXHAUSTED"`, `retryable: false`, actual HTTP status and
retry count. Existing numbered usage events and completion summaries still count
every actual outbound Gemini fetch. A locally resolved scan hitting quota on its
first security generation has `retries: 0`: one total request, cold or warm, after
the [visual-security optimization](VISUAL_SECURITY_OPTIMIZATION_REPORT.md).
Dedicated security now skips the capability GET. Denomination recovery retains
its capability check; quota on that GET stops before any generation POST.

Mobile recognition, OCR, fusion, camera, authenticity mapping and UI code are
unchanged. The existing security-failure path keeps the resolved denomination and
uses `ANALYSIS_UNAVAILABLE`; it never supplies a REAL/FAKE result without security
evidence. Regression tests exercise local TFLite ₹500 `SUCCESS` and local
TFLite/OCR ₹500 `SUCCESS_BY_CONSENSUS`, verifying the final denomination remains
₹500, only one mobile security request is submitted, and no denomination recovery
or inference replay is triggered.

The user's physical scan previously consumed three requests because the old
classifier retried its quota-related 503. Its original provider body was not
included in the supplied logs. The new checks use representative provider error
fixtures and production transport/route/mobile pipeline code; they do not claim a
new physical-device scan or consume the user's Gemini quota.
