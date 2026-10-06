**CurrencyAI denomination fusion and Gemini reliability — 3 October 2026**

This report describes the earlier denomination/reliability task. The subsequent
[visual-security optimization](VISUAL_SECURITY_OPTIMIZATION_REPORT.md) removes
capability GETs from dedicated security and adds image/prompt/timing improvements;
denomination recovery retains the behavior described here.

Implementation and automated validation are complete. Physical-device scans and live Gemini calls were not performed in this task. The existing dirty workspace and prior repeated-scan changes were preserved.

1. **Why ₹500 could become MODEL_DISAGREEMENT.** The old engine treated any validated HIGH Gemini denomination different from the TFLite top class as a contradiction, regardless of TFLite confidence. A wrong, uncertain local top class could therefore veto correct secondary evidence. A second path treated every OCR `CONFLICTING` label as reliable, including multiple unverified parsed numerals. The exact requested fixture (TFLite500=0.62, OCR50 WEAK, Gemini500 HIGH) already passed before this change; it was not itself a reproduction of the reported failure. No separate failing physical ₹500 evidence block was supplied, so its precise inputs remain unverified.

2. **Why ₹10 could become MODEL_DISAGREEMENT.** The same denomination-independent condition applied to ₹10. The supplied scan `it48wqo1g1b-mus1huyg-8` had TFLite50=0.6169027686, second class10=0.2712464631, margin=0.3456563056, acceptable quality, no glare and OCR NONE. Under the inspected old code, HIGH secondary evidence differing from 50 is the disagreement path consistent with those inputs. This is an inference from the code and logs: the Gemini denomination and actual physical denomination were absent from the supplied block. The old disagreement return also omitted secondary evidence, explaining why the later PhysicalEvaluation log printed null Gemini fields even after successful recovery. The new engine retains those fields. If the secondary denomination differs from the local top class and there is no supporting OCR, the new result is unresolved LOW_CONFIDENCE; a second supporting source is still required for multi-evidence acceptance.

3. **Was weak OCR a hard conflict?** Explicit structured WEAK OCR was already non-vetoing when Gemini matched the local top class. The defects were an unverified `CONFLICTING` label being treated as reliable, legacy OCR confidence ≥0.72 being treated as reliable without the stronger contextual check, and uncertain TFLite acting as a veto. A new regression run before the fix reproduced three failures: unverified conflicting numerals, matching WEAK OCR plus different uncertain local top class, and uncertain local/Gemini difference with OCR absent.

4. **Exact old conflict conditions.** After quality and class checks, the Gemini branch was:

   ```ts
   geminiHigh &&
     geminiDenom !== Number(mlDenomination) &&
     (!strongOCR || geminiDenom !== Number(ocr));
   ```

   OCR reliability was `strongOCR || reliability === 'CONFLICTING'`, or for legacy objects a candidate with numeric confidence ≥0.72. That reliability then caused disagreement when the candidate was absent/different from ML or the label was CONFLICTING. The Gemini branch did not check local confidence at all.

5. **Exact new reliable-conflict conditions.** The canonical mobile helpers live in `src/decision/EvidenceReliability.ts`. `isReliableLocalConflict` requires a valid eight-score prediction, numeric confidence ≥the unchanged standalone 0.90 threshold, and a different denomination. `isReliableOcrConflict` requires structurally verified STRONG OCR with a different candidate, or CONFLICTING OCR with more than one distinct entry in `reliableDenominations`, all present in the detected list. A mere parsed label is insufficient. With validated HIGH Gemini and at least two distinct visible facts, disagreement occurs when either helper finds a conflict with Gemini. Reliable local OCR conflicts without secondary evidence retain the existing conservative disagreement policy. The security request validator also accepts unverified conflicting labels while rejecting proven OCR conflicts and high local contradictions.

6. **TFLite + Gemini consensus.** HIGH Gemini matching a supported TFLite top class can resolve below 0.90 through SUCCESS_BY_MULTI_EVIDENCE, subject to the existing prediction, quality and presence safeguards and no reliable OCR/₹2000 conflict. Moderate cases retain the 0.55 confidence / 0.15 margin path. Lower confidence uses the existing note-presence recovery path. Numeric TFLite confidence and categorical Gemini confidence remain separate; HIGH is never converted into an invented percentage.

7. **OCR + Gemini consensus.** Matching STRONG OCR can support HIGH Gemini over uncertain ML. Matching WEAK OCR now also supplies positive support when the uncertain local top class differs, the prediction is valid, a note is present, quality is acceptable, there is no glare, and there is no reliable contradiction. This resolves SUCCESS_BY_MULTI_EVIDENCE with `OCR_GEMINI_WITH_UNCERTAIN_TFLITE`. Matching WEAK OCR plus the same local top class uses TFLite/Gemini consensus and is not mislabeled as independently strong three-way consensus.

8. **OCR NONE.** It supplies neither support nor a veto. Moderate TFLite500 plus Gemini500 HIGH resolves. When Gemini differs from uncertain TFLite and OCR is absent, the engine stays unresolved instead of inventing either a reliable contradiction or a second supporting source.

9. **OCR WEAK and conflicting.** It never vetoes a supported agreeing TFLite/Gemini result. The decision records `WEAK_OCR_NON_VETO_CONFLICT`. An unverified CONFLICTING label also cannot veto. OCR confidence is logged separately from its reliability classification.

10. **OCR STRONG and conflicting.** A proven different denomination can still produce MODEL_DISAGREEMENT, including when Gemini agrees with weak ML. Multiple reliably detected denominations remain a conflict. High local evidence cannot be overridden by matching OCR/Gemini of a different denomination. Existing reliable ₹2000 veto paths remain first priority and still return INVALID_CURRENCY_NOTE.

11. **Backend ANALYSIS_UNAVAILABLE causes.** The supplied device log does not show a failed security API call: security eligibility was false (`NO_DENOMINATION_RESOLVED`) and its stage was SKIPPED. Thus that scan's security-unavailable display was the unresolved denomination's unavailable security state. Recovery finished OK in 16,292 ms. No failing backend HTTP/error block was supplied, so the intermittent live API cause cannot be established. Confirmed code weaknesses were coarse failure labels, no server-owned vendor retry, strict JSON parsing rejecting complete fenced JSON, optional response arrays being required, and loss of a nested combined security result. These are repaired; they are not claimed as observed live vendor failures.

12. **Provider error classification.** Safe backend failure logs include scanId, requestId, operation, category, actual HTTP status or null, retryable, elapsedMs and retryCount. The later [quota correction](GEMINI_QUOTA_REPORT.md) supersedes the original status-only classifier: explicit exhausted quota is GEMINI_QUOTA_EXHAUSTED and is never retried, short-term throttling is GEMINI_RATE_LIMITED, and temporary service failures are GEMINI_TEMPORARILY_UNAVAILABLE. Provider status/reasons and structured quota details take precedence over a generic HTTP status. Timeout and network errors retain GEMINI_TIMEOUT and GEMINI_NETWORK_ERROR; existing auth, model, schema, invalid-response, request-validation, configuration and cancellation categories remain. Controlled tests exercise these paths without using live Gemini quota.

13. **Timeout review.** A device timeout was not demonstrated. The existing Gemini generation budgets remain 25 seconds for denomination and 30 seconds for security, with an 8-second capability probe. The mobile secondary request deadline changed from 45 to 75 seconds solely to accommodate one full retry: `8 + 30 + 0.35 + 30 = 68.35 seconds`, plus transport headroom. Keeping 45 seconds after moving retries to the backend could cut off a valid second attempt. This is an evidence-based budget correction, not a claim that the supplied 16.3-second recovery timed out. Mobile logs encodeMs, requestMs, parseMs and totalMs; backend logs requestMs, parseMs, totalMs and retryCount. Mobile parseMs measures client evidence validation; its requestMs includes the API client's response-body parsing. Backend parseMs includes reading/parsing vendor bodies, and totalMs includes backoff.

14. **Rate limiting.** No live 429 was supplied. Controlled 429 tests verify its category and one bounded vendor retry. The prior per-user request gate (40 calls/minute, four concurrent owned leases) remains unchanged. Deliberate local quota/busy failures never trigger mobile replay. A retry stays within its original request's lease.

15. **Schema failures.** Live schema failure was not observed. Malformed JSON and wrong generated enums are now differentiated as invalid response versus schema error, without retry. One complete optional JSON code fence and surrounding whitespace are normalized at the common server boundary. Optional security arrays may be omitted and default to []; wrong types and invalid elements still fail strict validation. Critical denomination, image-quality and assessment fields are never invented. Existing visual safety normalization remains centralized, including physical-feature limitations. Combined security assessments are also validated on the mobile boundary.

16. **Image size.** The supplied ROI was 2031×1155; the actual encoded length was not supplied. There is no evidence linking payload size to the intermittent failures. Existing upload encoding remains a separate high-resolution copy capped at a 2000-pixel long edge with JPEG quality 0.9, and the existing request-size bounds remain intact. New/existing client and backend logs report actual Base64 lengths and image count, never image contents. An earlier estimated length in a pre-encoding log was replaced with ROI dimensions so it cannot be mistaken for measured payload size.

17. **Retry policy.** The raw REST Gemini transport owns one retry for 429, 408, 502, 503, 504, network failures and attempt timeouts. It waits 350 ms and remains cancellable during backoff. Deterministic validation, auth, model, configuration, malformed-response and schema failures are not retried. The capability probe and generation share one retry budget. Google's [Gemini troubleshooting documentation](https://ai.google.dev/gemini-api/docs/troubleshooting) supports bounded retries for transient failures and avoiding client/auth errors; structured-output handling follows the [official structured output documentation](https://ai.google.dev/gemini-api/docs/structured-output).

18. **Maximum retry count.** One retry: at most two generation attempts. The mobile client makes exactly one HTTP request per secondary operation. It does not repeat a final backend 503 or an ambiguous network disconnect, preventing client/server retry multiplication. Including a capability probe, at most three vendor HTTP calls occur within this policy. An initial probe failure consumes the one retry; a subsequent generation failure does not start another loop.

19. **Scan isolation and concurrency.** scanId and requestId are retained across vendor retry logs. Every HTTP request owns its controller, attempt counter, body, parser variables, timeout signals and lease. Owner cancellation aborts upstream work and cancels backoff. Existing transaction ownership checks reject stale A responses after B commits. No scan-result cache, global retry counter, current-result variable or shared controller was added. Only the prior model-capability metadata cache is shared. Existing ten-scan, overlapping scan, disconnection and stale-response regressions pass.

20. **Valid-result preservation.** Successful local denomination remains resolved if security fails. Uncertain denomination with missing secondary evidence remains LOW_CONFIDENCE with SECONDARY_ANALYSIS_UNAVAILABLE and the technical category; technical failure does not invent conflicting evidence. A missing ROI still reports its separate processing/resource error. A current-scan combined definitive security assessment is reused with no dedicated call, including assessments nested inside denominationAssessment. An optional failure preserves a valid preliminary UNABLE_TO_VERIFY assessment. Existing VISUALLY_CONSISTENT→REAL, SUSPICIOUS→FAKE, UNABLE_TO_VERIFY→UNABLE TO VERIFY, technical failure→ANALYSIS UNAVAILABLE mappings and visual-assessment disclaimer are retained.

21. **₹500 regression.** TFLite500=0.62, OCR50 WEAK, Gemini500 HIGH resolves ₹500 SUCCESS_BY_MULTI_EVIDENCE. Both the direct fusion fixture and the actual client/pipeline regression pass. Matching WEAK OCR500 plus HIGH Gemini500 also resolves when an uncertain TFLite top class differs. An unverified multiple-numeral OCR label does not veto matching local/Gemini evidence.

22. **₹10 regression.** TFLite10=0.48, OCR20 WEAK, Gemini10 HIGH resolves ₹10 SUCCESS_BY_MULTI_EVIDENCE. Direct fusion and actual client/pipeline regressions pass, with valid note-presence evidence. The regression does not imply a new physical scan was performed.

23. **True conflict regression.** TFLite500=0.95, OCR500 STRONG, Gemini50 HIGH remains MODEL_DISAGREEMENT. Strong OCR500 versus Gemini50 matching weak ML also remains disagreement. Two independently reliable OCR denominations remain disagreement. Reliable ₹2000 still vetoes all supported recovery.

24. **Transient denomination Gemini regression.** The authenticated denomination route receives a controlled vendor 503 then a valid 200/HIGH500 response, returns denomination500, and records retryCount=1. HTTP 429/502/503/504 and network/timeout recovery tests also pass. The same request body is retained across fresh attempt signals.

25. **Permanent Gemini failure regression.** A vendor 400 produces GEMINI_REQUEST_VALIDATION_ERROR and no retry; 401/403/404 likewise stop immediately with their specific categories. Invalid generated JSON/schema also stops without retry. Route-level malformed inputs do not call Gemini. Retry logs omit API credentials, raw vendor messages and Base64.

26. **Security retry regression.** The authenticated security route receives a controlled vendor 503 then 200/VISUALLY_CONSISTENT500 and succeeds with retryCount=1. Two vendor 503s return a final categorized technical failure. The mobile pipeline regression verifies a final server failure preserves resolved ₹500 and shows security ANALYSIS_UNAVAILABLE. Valid inconclusive results remain inconclusive; nested definitive assessments avoid the redundant request.

27. **Mobile validation.** `npm run typecheck`, `npm run lint`, and `npm test` pass: **242 tests in 16 files**. Tests use mocked native services/network responses and real fusion, API and scan orchestration code; they do not verify live camera or live Gemini behavior.

28. **Server validation.** `npm run typecheck`, `npm run lint`, `npm test`, and `npm run build` pass: **66 tests in five files**. Authenticated route tests exercise actual Express handlers, validators, request leases and raw Gemini transport with controlled vendor responses.

29. **Files changed for this task.** Existing unrelated changes were not reverted. Paths below are limited to this task, rather than the whole pre-existing Git diff.

    | File                                                                                                                                    | Purpose                                                             |
    | --------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
    | [src/decision/EvidenceReliability.ts](D:/CurrencyAI-codex/CurrencyAI/src/decision/EvidenceReliability.ts)                               | Canonical reliable conflict helpers                                 |
    | [src/decision/CurrencyDecisionEngine.ts](D:/CurrencyAI-codex/CurrencyAI/src/decision/CurrencyDecisionEngine.ts)                         | Reliable fusion, secondary evidence retention, scan-correlated logs |
    | [src/decision/DenominationEvidence.ts](D:/CurrencyAI-codex/CurrencyAI/src/decision/DenominationEvidence.ts)                             | Combined security validation                                        |
    | [src/decision/DenominationClient.ts](D:/CurrencyAI-codex/CurrencyAI/src/decision/DenominationClient.ts)                                 | Preserve nested security, category propagation, timing              |
    | [src/types/recognition.ts](D:/CurrencyAI-codex/CurrencyAI/src/types/recognition.ts)                                                     | Correlation/status inputs and recovery method                       |
    | [src/security/VisualSecurityClient.ts](D:/CurrencyAI-codex/CurrencyAI/src/security/VisualSecurityClient.ts)                             | Timing and safe specific failures                                   |
    | [src/api/secondaryRequest.ts](D:/CurrencyAI-codex/CurrencyAI/src/api/secondaryRequest.ts)                                               | Single server retry ownership and outer deadline                    |
    | [src/scan/recognizeOnDevice.ts](D:/CurrencyAI-codex/CurrencyAI/src/scan/recognizeOnDevice.ts)                                           | Narrow recovery failure handling and correlation/logging            |
    | [SERVER/src/services/geminiFailure.ts](D:/CurrencyAI-codex/CurrencyAI/SERVER/src/services/geminiFailure.ts)                             | Safe canonical categories and failure log                           |
    | [SERVER/src/services/geminiResponseBoundary.ts](D:/CurrencyAI-codex/CurrencyAI/SERVER/src/services/geminiResponseBoundary.ts)           | One JSON formatting/security normalization boundary                 |
    | [SERVER/src/services/geminiStructuredEvidence.ts](D:/CurrencyAI-codex/CurrencyAI/SERVER/src/services/geminiStructuredEvidence.ts)       | Request-owned vendor retry, timing and parsing                      |
    | [SERVER/src/services/denominationEvidenceService.ts](D:/CurrencyAI-codex/CurrencyAI/SERVER/src/services/denominationEvidenceService.ts) | Canonical failure propagation and schema log                        |
    | [SERVER/src/services/visualSecurityService.ts](D:/CurrencyAI-codex/CurrencyAI/SERVER/src/services/visualSecurityService.ts)             | Central normalization and canonical failure propagation             |
    | [SERVER/src/validators/security.ts](D:/CurrencyAI-codex/CurrencyAI/SERVER/src/validators/security.ts)                                   | Optional arrays and reliability-aware request validation            |
    | [SERVER/src/routes/analysisRoutes.ts](D:/CurrencyAI-codex/CurrencyAI/SERVER/src/routes/analysisRoutes.ts)                               | Safe request-validation logs and final-retry metadata               |
    | [tests/reliable-conflicts.test.ts](D:/CurrencyAI-codex/CurrencyAI/tests/reliable-conflicts.test.ts)                                     | Requested fusion and real-conflict fixtures                         |
    | [tests/denomination-fusion.test.ts](D:/CurrencyAI-codex/CurrencyAI/tests/denomination-fusion.test.ts)                                   | Correct consensus/source expectations                               |
    | [tests/production-decision-pipeline.test.ts](D:/CurrencyAI-codex/CurrencyAI/tests/production-decision-pipeline.test.ts)                 | Uncertain-conflict policy and valid visual fixture                  |
    | [tests/secondary-reliability.test.ts](D:/CurrencyAI-codex/CurrencyAI/tests/secondary-reliability.test.ts)                               | Single retry owner and cancellation                                 |
    | [tests/repeated-scan-pipeline.test.ts](D:/CurrencyAI-codex/CurrencyAI/tests/repeated-scan-pipeline.test.ts)                             | Physical-style cases, unavailable evidence, result reuse            |
    | [SERVER/tests/gemini-reliability.test.ts](D:/CurrencyAI-codex/CurrencyAI/SERVER/tests/gemini-reliability.test.ts)                       | Retry categories, normalization and authenticated success           |
    | [SERVER/tests/repeated-analysis.test.ts](D:/CurrencyAI-codex/CurrencyAI/SERVER/tests/repeated-analysis.test.ts)                         | Categorized exhausted retries with preserved request isolation      |
    | [SERVER/tests/denomination.test.ts](D:/CurrencyAI-codex/CurrencyAI/SERVER/tests/denomination.test.ts)                                   | Invalid JSON/schema distinction                                     |
    | [This report](D:/CurrencyAI-codex/CurrencyAI/docs/GEMINI_RELIABILITY_REPORT.md)                                                         | Requested 31-point report                                           |

30. **Native rebuild.** None required by these JavaScript/TypeScript changes. No dependency, native module, camera capture, localization, perspective correction, multi-ROI selection, ImageManipulator lifecycle, RGB float32 0..255 preprocessing, model/class order, model asset or scanId lifecycle was changed. Restart/redeploy the backend and reload the app's JavaScript bundle to use both sides of the fix. The existing development-build requirement for the already installed native modules still applies.

31. **Exact logs to send after physical ₹500 and ₹10 scans.** Identify which physical note was scanned and include its scanId. Capture the following lines for each scan, including both the initial and post-recovery Fusion entries. Mobile request/timing logs require the usual development logging.

    ```text
    MOBILE
    [CurrencyAI Fusion]                       (complete evidence object, especially post-recovery)
    [CurrencyAI DenominationRecovery] start
    [CurrencyAI DenominationRecovery] eligibility
    [CurrencyAI DenominationRecovery] request  (actual imageBase64Length)
    [CurrencyAI DenominationRecovery] response
    [CurrencyAI DenominationRecovery] error    (if present)
    [CurrencyAI DenominationRecovery] timing
    [CurrencyAI DenominationRecovery] final
    [CurrencyAI PhysicalEvaluation]
    [CurrencyAI SecurityFlow] eligibility
    [CurrencyAI SecurityFlow] api-result
    [CurrencyAI Security] request-result       (if failure)
    [CurrencyAI Security] timing
    [CurrencyAI ScanTimeline]
    [CurrencyAI SecurityFlow] propagated

    BACKEND — same scanId, include both operations when run
    [CurrencyAI Server][scan=<scanId>] /denomination start / finish
    [CurrencyAI Server][scan=<scanId>] /security start / finish
    [CurrencyAI Gemini] request
    [CurrencyAI Gemini] failure                (all attempts, if any)
    [CurrencyAI Gemini] retry                  (if present)
    [CurrencyAI Gemini] timing
    [CurrencyAI Gemini Server] validated-structured-result
    [CurrencyAI Security Server] gemini-result
    ```

    A security SKIPPED timeline with eligibility=false means no security vendor failure occurred for that scan. A genuine intermittent vendor failure can now be identified from its backend category/status/retryCount instead of the generic UI label. Do not include tokens, API keys or image/Base64 contents.
