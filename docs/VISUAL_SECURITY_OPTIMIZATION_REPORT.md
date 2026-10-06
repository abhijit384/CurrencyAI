# Visual security optimization — 3 October 2026

The dedicated visual-security path now sends one generation POST, including on a
cold backend, using a separate 1280 px maximum-long-edge JPEG of the selected note
ROI. It does not call denomination Gemini or perform a capability GET. The
decision-first prompt treats unavailable physical tests as limitations. Existing
REAL/FAKE mapping, denomination recognition, recovery, camera, UI and voice policy
are preserved.

Implementation and automated validation are complete. Actual physical-device
before/after security image sizes and latency remain unmeasured. The supplied live
successful scans exercised denomination recovery with reused preliminary security,
not the changed dedicated security path. No live Gemini requests were made during
automated verification.

## Measured evidence and its limits

All entries below are user-supplied physical-device logs. A completion telemetry
HTTP 200 is not evidence of Gemini analysis success.

| Scan ID                  | Actual operation              | Base64 characters | Image encoding |            Provider/request timing |            Operation total | Outbound Gemini requests                          | Result                                                      |
| ------------------------ | ----------------------------- | ----------------: | -------------: | ---------------------------------: | -------------------------: | ------------------------------------------------- | ----------------------------------------------------------- |
| `682ids0j5cp-mus9jx2m-1` | Historical dedicated security |            710512 |   Not supplied |  60158 ms combined vendor attempts | 60552 ms backend transport | Security 3: GET + POST + retry POST               | 503; user subsequently identified exhausted quota           |
| `s5n2jskqisp-musby5yh-1` | ₹10 denomination recovery     |            640372 |         503 ms |     51550 ms mobile API round trip |   52107 ms mobile recovery | Denomination 3; security 0; retries 1             | Timeout; denomination unresolved; security skipped          |
| `s5n2jskqisp-musc02n9-2` | ₹10 denomination recovery     |            699388 |         518 ms |     40640 ms mobile API round trip |   41184 ms mobile recovery | Denomination 2; security 0; retries 1             | Timeout; denomination unresolved; security skipped          |
| `a6rm90rm51l-musd3iup-1` | ₹500 denomination recovery    |            643108 |   Not supplied | 8538 ms backend vendor round trips |  8545 ms backend transport | Denomination 2: GET + POST; security 0; retries 0 | Gemini HTTP 200, ₹500 HIGH, preliminary VISUALLY_CONSISTENT |
| `a6rm90rm51l-musd4jz2-2` | ₹10 denomination recovery     |            850564 |   Not supplied |  8599 ms backend vendor round trip |  8602 ms backend transport | Denomination 1: POST; security 0; retries 0       | Gemini HTTP 200, ₹10 HIGH, preliminary VISUALLY_CONSISTENT  |

The successful recovery logs show that preliminary visual consistency is possible
on these physical notes. Zero security requests is consistent with the existing
reuse branch. They do not contain final mobile REAL/FAKE commits, detailed model
observations, or dedicated security input/timing logs. No supplied response shows
Gemini selecting UNABLE_TO_VERIFY with its reasons; its device-specific cause
cannot be reconstructed from these logs.

## Requested findings

1. **Why analysis was slow.** A cold dedicated security operation previously waited
   for a capability GET before generation. It used a JPEG with maximum long edge
   2000 and an uncapped output budget with an extensive feature schema. The supplied
   historical security failure also spent time on a retry. These are identifiable
   serial work/cost sources, not a measured breakdown of a successful security
   scan. The newer 41–52 second failures were denomination recovery; security did
   not run. Those recovery timings have not been changed by this task.

2. **Security request count before.** On first-attempt success: one generation
   POST; one total vendor request with warm capability metadata or two with cold
   metadata (GET + POST). The historical failed physical security scan consumed
   exactly three requests and one retry.

3. **Security request count after.** On first-attempt success: one generation POST,
   one total vendor request, zero capability GETs, zero denomination calls, zero
   retries, cold or warm. Tests verify this through authenticated routes and usage
   summaries. Actual direct-security physical-device confirmation is pending.
   Recovery counts remain unchanged: the latest ₹500 scan used two vendor requests
   and the latest ₹10 scan used one, both with zero separate security requests.

4. **Original security image resolution.** The encoder used the selected high-quality
   note ROI and resized its long edge to at most 2000, preserving aspect ratio.
   The camera's 2736×3648 capture was not the normal security upload. The historical
   dedicated security log did not supply its source/upload dimensions. The two
   failed ₹10 recovery scans selected 2550×1034 and 2105×997 ROIs; these are recovery
   source dimensions, not measured dedicated-security upload dimensions.

5. **Optimized resolution.** Dedicated security uses a clone of the same selected
   ROI, with long edge at most 1280, JPEG quality 0.9, preserved aspect ratio and no
   upscaling. For a 2464×1146 ROI the expected geometry is approximately 1280×595;
   actual native dimensions are logged. It never uses the 224×224 model tensor.
   The original ROI remains available for OCR/debugging. Denomination recovery
   retains the original 2000/0.9 encoding defaults.

6. **Base64 before/after.** Historical dedicated-security size: 710512 characters.
   Optimized physical-security size: not yet measured. No percentage reduction is
   claimed from pixel dimensions alone. The DEV comparison helper measures actual
   JPEG bytes and Base64 lengths for the same ROI at 2000, 1280 and 1600.

7. **Encoding before/after.** Dedicated-security encoding times were not supplied
   before and have not been measured after on hardware. The 503/518 ms measurements
   above belong to denomination recovery. New `imageEncodeMs` measures the security
   copy; the explicit comparison helper measures each native encoding separately.

8. **Gemini latency before/after.** Historical failed security vendor attempts took
   60158 ms combined. No successful direct-security baseline/optimized measurement
   is available. The successful 8538/8599 ms values above are recovery vendor round
   trips. New `geminiMs` includes provider HTTP transport and response-body reading;
   it is not a measurement of pure model compute time.

9. **Total security latency before/after.** Historical failed backend transport:
   60552 ms, excluding mobile encoding/network overhead. Optimized successful
   mobile `totalSecurityMs`: pending physical-device measurement. No invented
   latency target or improvement claim is made. `networkMs` estimates mobile API
   round trip minus backend service duration, clamped to zero; it includes
   application/network overhead. `roiPreparationMs` measures selected-resource
   validation, not earlier camera localization. Missing backend timing/counts are
   logged as unknown (`null`) after submission, rather than fabricated zero.

10. **Why frequent UNABLE_TO_VERIFY.** The exact device cause is unproven without
    structured observations. The old prompt's broad uncertainty rule and feature
    checklist could encourage inconclusive assessments when physical-only tests
    were unavailable. This is a prompt-policy risk identified by inspection, not
    proof that those features caused a supplied Gemini response. New DEV evidence
    logging records the actual reasons from dedicated analysis.

11. **Exact problematic prompt/policy.** The previous prompt included:

    > Tactile, UV, transmitted-light watermark and controlled tilt/color shift MUST
    > be NOT_TESTABLE_FROM_IMAGE.

    > VISUALLY_CONSISTENT requires multiple clearly observed, consistent design
    > features; it does not confirm authenticity. Only use SUSPICIOUS for concrete
    > visible inconsistencies. If uncertain use UNABLE_TO_VERIFY.

    The old prompt did not explicitly require every physical feature to pass.
    The issue was the broad "If uncertain" instruction without explicitly saying
    physical-only limitations cannot by themselves make the decision inconclusive.
    The replacement prompt is exported as `VISUAL_SECURITY_PROMPT` in
    `SERVER/src/services/visualSecurityService.ts` and tested directly.

12. **VISUALLY_CONSISTENT.** Visible design features match the expected denomination
    and no meaningful suspicious visual inconsistency is observed. Observable
    supporting reasons are required by the prompt. It does not establish forensic
    authenticity. Existing UI mapping remains REAL.

13. **SUSPICIOUS.** One or more meaningful concrete visible inconsistencies exist,
    such as incorrect layout, denomination text, portrait/emblem placement or print
    anomalies. Missing/hidden features are not invented mismatches. Existing UI
    mapping remains FAKE.

14. **UNABLE_TO_VERIFY.** Image blur, darkness, glare, missing areas, obstruction,
    distortion, insufficient resolution or genuinely contradictory evidence
    prevents useful assessment. Clear screen/printed-reproduction artifacts also
    remain grounds for this result. The prompt requires actual reproduction
    evidence; it does not infer a screen merely because the input is a digital
    photograph. Existing reproduction handling is preserved.

15. **Physical-only limitations.** UV, magnetic ink, IR, paper composition, tactile
    printing, transmitted-light watermark behavior and controlled tilt/color shift
    are explicit limitations, never automatic grounds for UNABLE_TO_VERIFY. The
    existing parser still rejects unsupported claims about untestable features.
    No result is forced when visible evidence is insufficient.

16. **Canonical schema.** Generation uses the existing field names and feature
    objects to preserve the parser, UI and voice boundary:

    ```json
    {
      "denomination": 500,
      "imageQuality": "GOOD",
      "securityAssessment": "VISUALLY_CONSISTENT",
      "confidence": "HIGH",
      "observations": [
        {
          "feature": "layout",
          "status": "PRESENT",
          "reason": "Visible portrait and numeral placement match the expected design."
        }
      ],
      "suspiciousObservations": [],
      "warnings": ["Physical security properties cannot be checked from this photograph."]
    }
    ```

    This is a schema example, not an actual physical-note model response.
    `securityAssessment` is the assessment enum; `warnings` supplies limitations.
    `imageQuality` allows GOOD/MARGINAL/POOR; confidence allows HIGH/MEDIUM/LOW;
    observations allow PRESENT/ABSENT/UNCLEAR/NOT_TESTABLE_FROM_IMAGE with the
    existing feature enum. Generation caps are 3 observations, 3 suspicious items,
    2 warnings; the prompt requests roughly 18 words per reason. Legacy response
    fields remain accepted at the existing compatibility boundary but are omitted
    from the generated schema. `maxOutputTokens` is 4096 and Gemini 3 model names
    receive LOW thinking; other model families do not receive that unsupported
    field. Model selection is unchanged. The expected denomination is design
    context, not proof of authenticity; local confidence/raw OCR are excluded from
    the model's security context, while existing backend eligibility gates remain.

17. **Retries/timeouts.** Valid HTTP 200 UNABLE_TO_VERIFY returns normally, with
    zero retries. Genuine transient technical failures retain at most one retry
    with the existing 350 ms backoff. Cancellation and invalid/schema/configuration
    results are not retried. Security timeout remains 30000 ms per provider attempt;
    mobile secondary timeout remains 75000 ms. There is no new client retry.
    No timeout value was changed without successful direct-security measurements.

18. **Quota.** Provider payload/category takes precedence over status alone. Clear
    GEMINI_QUOTA_EXHAUSTED stops immediately, retryable false, zero retries after
    that failure and no extra quota-check request. A first direct-security quota
    failure consumes one vendor request, cold or warm. The existing local-only
    fallback preserves an already-resolved denomination and UI behavior. Temporary
    service failures, rate limits, timeout and network errors remain distinct.
    Usage instrumentation continues to count every dispatched vendor fetch.

19. **Tests/results.** Mobile: 353 tests across 23 files passed; typecheck and lint
    passed. Server: 143 tests across 10 files passed; typecheck, lint and build
    passed. The two new suites add 24 tests covering authenticated one-POST security,
    ₹10/₹500, all three model assessments, physical-only limitations, bounds/context,
    quota versus transient failures, safe DEV evidence and production suppression,
    aspect ratio, clone ownership, unchanged recovery defaults, comparison copies,
    timing metadata validation and unknown counters. Existing regression suites
    cover REAL/FAKE mapping, screen reproduction, local denomination preservation,
    recovery reuse, scan cancellation, repeated scans and voice outcomes. Model
    responses and native resizing are mocked in automated tests. No clear physical
    image fixture or attached Android device was available for real Gemini
    physical/blurred/suspicious/screen-image classification tests.

20. **Files changed by this task.** Production:
    `src/security/EncodeNoteCrop.ts`, `src/security/VisualSecurityClient.ts`,
    `src/security/CompareSecurityImages.ts` (new),
    `SERVER/src/services/geminiStructuredEvidence.ts`,
    `SERVER/src/services/visualSecurityService.ts`,
    `SERVER/src/services/securityDiagnostics.ts` (new),
    `SERVER/src/validators/security.ts`, `SERVER/src/routes/analysisRoutes.ts`.
    Tests: `tests/visual-security-client.test.ts` (new),
    `SERVER/tests/visual-security-pipeline.test.ts` (new), plus adjusted direct-security
    request expectations in server security, usage, quota, reliability and
    repeated-analysis suites. Documentation: this report and the usage/quota/
    reliability reports. Earlier dirty workspace changes were preserved.
    Snapshot comparison confirms unchanged recognition/preprocessor/decision/voice/
    lifecycle files, the entire denomination route, and security input/eligibility
    validation. New transport options default to the original recovery behavior.

21. **Native rebuild.** No Android native rebuild is required for these changes.
    Restart the backend and reload the app's JavaScript. No dependency, native module,
    config plugin or native source changes were made by this task.

## Critical path, logging and remaining measurement

Existing final commit publishes the decision before sending non-blocking usage
completion. History persistence occurs from the result flow; the security request
does not await history, analytics or usage telemetry. The removed capability GET
was the extra serial provider step on cold direct-security requests. Ownership and
cancellation remain unchanged. Existing voice announces the security stage once
per stage/message identity, then cancels processing speech on navigation and
announces the result. UI/disclaimer and voice copy were not changed.

DEV mobile logs now include `[CurrencyAI Security Input]` and
`[CurrencyAI Security Timing]`. DEV backend `[CurrencyAI Security Evidence]` logs
whitelisted textual feature reasons, suspicious observations and limitations,
with credentials/data URLs/long Base64-like content redacted. Production does not
print these detailed evidence logs. Existing minimal usage and failure diagnostics
remain available. Preliminary security reused from denomination recovery retains
its existing logging and behavior; the new detailed security logs concern the
dedicated security operation.

For an explicit development experiment, call
`compareSecurityAnalysisCopies(note, transaction)` from
`src/security/CompareSecurityImages.ts` while that selected ROI/transaction is
current. It creates 2000/1280/1600 JPEG copies, logs actual byte lengths and encoding
times, and returns preview URIs for detail inspection. It sends zero Gemini requests
and is never called during a normal scan. Transaction ownership handles cleanup.
Inspect portrait/text/thread detail before choosing 1600 over 1280. Quality 0.9 is
retained from the previous encoder; 1280 is a provisional starting profile, not an
empirically proven optimum for all physical-note cameras.

The remaining physical check is a scan that resolves locally before Gemini, then
one direct `/security` HTTP 200 and its three DEV log blocks plus usage summary.
Compare the same note ROI using the explicit image-copy experiment. The latest
supplied successful scans entered `/denomination`, so their count/timing evidence
cannot establish the dedicated-security payload reduction or latency improvement.

API references used for implementation:
[Expo SDK 57 ImageManipulator](https://docs.expo.dev/versions/v57.0.0/sdk/imagemanipulator/),
[Gemini generation configuration](https://ai.google.dev/api/generate-content),
[Gemini thinking levels](https://ai.google.dev/gemini-api/docs/thinking).
