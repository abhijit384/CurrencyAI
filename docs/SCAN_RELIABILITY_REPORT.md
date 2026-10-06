# CurrencyAI scan reliability audit — 3 October 2026

Implemented in the existing project. Mobile validation: **228 tests / 15 files passed**. Server validation: **46 tests / 4 files passed**. Both typechecks and linters passed; the server build passed. No native rebuild is required for these changes. The physical Vivo V20 stress test and live Gemini quota/latency verification remain manual; automated results do not establish real-device recognition accuracy.

## Evidence-based findings and implementation

1. **Exact reproducible cause.** Before this change, `SecurityRequestGate` allowed **five HTTP analysis calls per authenticated user per 60 seconds**, with one shared `pending` flag. `/analysis/denomination` and `/analysis/security` used the same gate. A recovered scan could consume two calls. For example, scan A security consumed call 1; scan B recovery/security consumed calls 2–3; scan C security consumed call 4; scan D recovery consumed call 5, and D security was rejected with HTTP 429. A subsequent recovery could also be rejected. Security rejection became unavailable; recovery rejection returned null and left the local uncertain decision visible. Window expiration explains why a later retry could work. The new authenticated-route regression submits ten recovery/security pairs within one window; it would fail against the original five-call gate. An old pending request also blocked a new scan's requests. These are verified code defects matching the symptom. Without the failing phone's original correlated logs, the contribution of each defect to each observed scan cannot be determined.

2. **Stale ScanContext state.** Setters accepted no scan identity and unconditionally updated the current context. Image reset cleared current evidence/decision/diagnostics, but a truthy new image preserved `firstSide` and `firstDecision` regardless of whether it was an independent note. Home navigation did not clear that context. Now fresh captures reset scan state; only an explicitly requested other-side capture retains the first side of the same note. There is no `RecognitionContext` in this project.

3. **Persistent refs.** Processing used `started = useRef(false)` with no per-capture reset. A changed capture in the same mounted component could not start another pipeline. Camera had capture/analysis guards; result had a denomination-request guard. The processing once flag and result-side recovery flag are removed. Camera guards represent only an active capture or a single Analyze tap and reset for each capture. Result's save/details state is keyed by scanId.

4. **Stale closures.** The module-global job retained callbacks from the mount that created it. Processing's `active` ref checked screen activity rather than scan ownership. Combined with the once flag, new capture dependencies could change without starting fresh work. The replacement job is provider scoped and scan scoped. Processing intentionally captures the immutable capture snapshot for its scanId; rerenders do not restart it. Screen cleanup detaches its navigation subscriber. It cannot cancel or revive another scan's job. Real-device closure contamination was not independently observed; the unsafe paths are removed.

5. **Old responses updating a new scan.** This was possible because setters and final navigation had no current-scan guard. URI checks protected only some job cache writes, not all context writes or finalization. Now transaction identity and its owned cancellation signal are checked before state updates, after awaited pipeline work, before parsing/using secondary results, before final commit, and before navigation. Tests deliberately deliver late success, technical error, and uncertain recovery after another complete scan.

6. **AbortController.** The API client already created a controller per HTTP request, so a reused global controller was not found. It nevertheless replaced/ignored `init.signal` with its timeout controller. The new scan controller owns cancellation for its transaction; each HTTP attempt gets a separate timeout controller forwarding only that owner's cancellation. Owner abort is `ABORTED`, not `TIMEOUT`. Listeners/timers are removed after each request. Starting a new independent scan retires the old owner. Backend requests have separate controllers composed with their own deadlines; closing an unfinished HTTP response aborts only that request.

7. **Effect cleanup.** Old processing cleanup changed a shared screen ref and did not cancel its asynchronous job. The new provider owns the promise through processing unmount/remount and effect replay; a screen cleanup only removes that screen's navigation subscription. Camera cleanup cancels only an unfinished capture using its captured transaction. No old cleanup can abort a new controller. No processing cleanup deletes ROI files.

8. **ROI lifetime.** The existing preprocessor already crossed asynchronous boundaries using saved URI/dimension primitives and fresh manipulation contexts. That working approach is preserved. Captures, candidate crops, resized previews, localization thumbnails, encoded uploads and diagnostic copies now register with their owning transaction. They remain available through recovery, security, result display and an explicitly requested other side. Retirement cleans only that owner's resources once its outstanding work settles.

9. **Early file deletion.** No existing delete/release operation was found that deleted the selected ROI immediately after inference. This was not established as the original intermittent failure. Fixed-name asynchronous debug copies could overlap between scans; their names now include scanId and copies are awaited. Cleanup also waits for native OCR still running after its visible timeout. Secondary clients stat the ROI before encoding, reject missing/empty/directory resources as `SCAN_RESOURCE_MISSING`, and then read it through encoding; missing resources cannot silently become denomination uncertainty.

10. **Denomination leakage.** The global completed job, unguarded setters and unconditional first-side retention were unsafe. The other-side fallback could preserve an earlier note's denomination if unrelated scans reached it with retained first-side state. Independent scans now discard it. Candidate selection, OCR, Gemini evidence and recovery flags remain invocation-local, with a unique job per scan. There is no global candidate cache in the recognition pipeline.

11. **Security leakage.** Context decision carried security with no scan identity guard. Recovery on the result screen could replace that decision separately. Security now starts `NOT_STARTED` for every transaction, transitions explicitly, and is committed with denomination in the same final object. Valid current-scan preliminary evidence survives an optional dedicated failure. Finalized state rejects further transaction updates or commits.

12. **Navigation timing.** The main original pipeline already awaited its automatic recovery/security calls; it did not routinely navigate before they returned. The result screen had an additional recovery path that changed denomination without running dedicated security. That competing path is removed. Automatic recovery remains in processing, followed by security eligibility/analysis, one commit, and guarded navigation. Pending result state shows the current stage and is never inferred to mean unavailable.

13. **Multiple finalizers.** Processing and result-screen recovery could both write a final denomination. Now `ScanTransaction.commit` owns finalization exactly once. Provider-owned `runScan` reuses only that transaction's promise on remount/effect replay. The result screen renders the committed object and can start a new scan or explicit reverse; it does not run a second denomination finalizer.

14. **Backend global state.** Shared mutable request quota/pending state was found in the original gate. No shared current image, decision, assessment or Gemini response was found. The replacement keeps a bounded per-user cost quota and tracks active requests with unique lease IDs; releasing A's lease cannot release B's lease. Disconnected HTTP requests now abort only their own Gemini calls and release only their own leases immediately; four active calls per user bound legitimate overlaps. Forty analysis attempts per 60 seconds accommodate ten two-call scans plus at most one retry for each call. The remaining model-capability cache contains only model/configuration capability metadata with a five-minute TTL; it never contains scan images, evidence or errors. Credentials never enter logs.

15. **Transient Gemini/API failures.** Both transports previously collapsed multiple HTTP/schema/timeout outcomes into null or broad unavailable codes, and had no bounded transient retry. Server failures now preserve configuration, capability, schema, timeout and upstream HTTP categories. Recovery technical failure produces `PROCESSING_ERROR` with the current failure reason, rather than leaving the local uncertain text as if recovery had completed successfully. Valid inconclusive security remains `UNABLE_TO_VERIFY`. Actual production upstream 429 frequency is unverified; injected 429/502/503 tests establish the new behavior.

16. **scanId architecture.** Capture button press creates a session-qualified monotonically unique ID before `takePictureAsync`. `ScanLifecycle` is owned by `ScanProvider`; `ScanTransaction` owns the ID, controller, job, timeline and resources. Phases are IDLE, CAPTURING, PREPROCESSING, RECOGNIZING, DENOMINATION_RECOVERY, DENOMINATION_RESOLVED, SECURITY_ANALYZING, COMPLETED and FAILED. Denomination/security have separate explicit statuses. Final decisions are stamped with scanId. Requests carry validated correlation metadata in `X-Scan-Id`; server logs also carry a separate request UUID. Neither ID grants authorization or changes quotas.

17. **Stale-response guards.** `ScanLifecycle.accepts` checks the exact transaction object and its cancellation signal, rather than a screen boolean or reused URI. It logs `stale-response-ignored` with responseScanId/currentScanId/stage. `work` checks before and after awaiting; clients check before using response data; commit/navigation check again. A callback that ignores cancellation is still prevented from updating B.

18. **Reset implementation.** `freshScanState` clears image/geometry, decision, evidence, diagnostics, errors within diagnostics, first side, and statuses. Capture starts from that snapshot. Home and Scan Again reset the prior transaction. Retake retains only explicitly linked first-side resources, not abandoned reverse captures. Persistent user settings are untouched. The reset log includes the new/previous scan IDs and both NOT_STARTED statuses.

19. **Atomic final result.** The pipeline builds a local decision throughout bounded recognition/recovery/security. Commit stamps it with scanId and publishes it together with final phase, denominationStatus and securityStatus in one store snapshot. The subscriber then navigates only if its scan still owns the result. Duplicate commit and post-final updates are ignored.

20. **Retry behavior.** Secondary HTTP clients allow initial attempt plus **one** retry after **350 ms** for network failures, timeouts and appropriate HTTP 429/502/503/504. Each attempt uses a new request timeout controller but the same owned scan signal/body. Backoff is cancellable. Validation, deterministic schema/configuration/capability failures, non-429 upstream 4xx and the deliberate local quota do not retry. Server code does not add a second retry layer. Security generation retains its 30-second deadline; denomination generation retains 25 seconds; model probing is bounded at 8 seconds. No random TFLite retry is added.

21. **Denomination recovery preserved.** Multi-ROI selection, current OCR, recovery eligibility, Gemini evidence, fusion and the ₹2000 veto continue to run fresh. Denomination thresholds, tensor range/channel order, class order and model files are unchanged by this task. A valid but unresolved recovery can produce final uncertainty; a failed recovery transport/resource/schema produces a technical failure.

22. **Authenticity preserved.** `isSuccessfulSupportedDenomination` remains the single eligibility helper, including recovered successes. Definitive current-scan combined evidence can satisfy security; missing/inconclusive preliminary evidence runs dedicated analysis. VISUALLY_CONSISTENT → REAL; SUSPICIOUS → FAKE; UNABLE_TO_VERIFY → UNABLE TO VERIFY; genuine current technical failure → ANALYSIS UNAVAILABLE; invalid/no supported note → INVALID. Optional failure cannot replace valid current evidence with unavailable.

23. **Repeated-scan regressions.** Added provider transaction tests, real API-client cancellation/retry tests, actual recognition/recovery/fusion/security pipeline tests, and authenticated Express-route tests. Native/model/OCR and external Gemini boundaries are simulated; the production transaction owner, request clients, fusion, security decisions, server routes, gate and validators are exercised. Coverage includes A500 → recovered B20 → C100; A's five-second delayed response; old errors/uncertain decisions; full A/B pipeline overlap even when fetch ignores cancellation; remount/effect replay; double finalization; controller ownership; HTTP-disconnect cancellation and lease release; resource lifetime; optional security failure; missing ROI; transient timeouts/HTTP/network failures; no retry of invalid input.

24. **Ten-scan result.** All pass: ten transaction scans; ten complete mobile pipelines over 20/50/100/200/500 twice, with each 20 independently recovered; ten native-preprocessor simulations generating twenty distinct durable ROI candidates; ten authenticated denomination/security pairs (twenty analysis calls) within one quota window. The hardware camera, native interpreter and external service were not exercised on a phone in this environment.

25. **Files changed by this task.** Listed below. The workspace already contained extensive uncommitted changes; unrelated work was preserved. This list records this task's edits, not all dirty paths shown by Git.

26. **Mobile validation.** `npm run typecheck` passed; `npm run lint` passed with zero warnings/errors; `npm test -- --reporter=dot --silent=true` passed **228 tests in 15 files**. Reporter/quiet flags do not filter tests. The initial suite after implementation had 194 tests; the final suite includes 34 added regression cases.

27. **Server validation.** `npm run typecheck`, `npm run lint`, `npm test -- --reporter=dot --silent=true`, and `npm run build` passed. **46 tests in 4 files**, including eight new repeated-request cases. The existing gate test was updated to assert owned leases and the explicit bounded budget.

28. **Native rebuild.** **No native rebuild required for this task.** Only JS/TS/tests/documentation changed; no package, native module, Expo config, model binary, native project or EAS configuration was changed by this task. Use the existing development build that already contains this project's TFLite/OCR native modules. Load the updated Metro bundle and restart the backend once to apply these edits; then the ten-scan stress test requires no restart between scans.

29. **Exact Vivo V20 retest commands.** Use the USB steps below. The installed adb path and Expo CLI options were verified locally. The phone must be connected with USB debugging authorized and the existing CurrencyAI development build installed. Backend Gemini/auth configuration remains in the existing SERVER `.env`.

30. **Exact logs to return if a repeated scan fails.** Send the failing scanId and the complete preceding successful scan's timeline, plus the correlated groups listed below. Report the note denomination, scan order, lighting/side, UI text, elapsed time, and whether another capture started before the first finished. Do not send tokens, Gemini keys, Base64 bodies, SMTP credentials or unrelated environment contents.

## Files edited or added

```text
src/api/client.ts
src/api/secondaryRequest.ts                            (new)
src/app/(tabs)/home.tsx
src/app/scan/camera.tsx
src/app/scan/processing.tsx
src/app/scan/result.tsx
src/camera/BanknoteLocalizationService.ts              (metadata/ownership only)
src/contexts/ScanContext.tsx
src/decision/DenominationClient.ts
src/ml/CurrencyImagePreprocessor.ts
src/ml/TFLiteDiagnostics.ts
src/ocr/OnDeviceOCRService.ts
src/scan/ScanLifecycle.ts                              (new)
src/scan/ScanResource.ts                               (new)
src/scan/recognizeOnDevice.ts                          (extracted pipeline, new file)
src/security/EncodeNoteCrop.ts
src/security/SecurityDecisionEngine.ts
src/security/VisualSecurityClient.ts
src/types/recognition.ts
tests/denomination-client-contract.test.ts
tests/image-preprocessor-lifecycle.test.ts
tests/repeated-scan-pipeline.test.ts                    (new)
tests/scan-lifecycle.test.ts                           (new)
tests/secondary-reliability.test.ts                    (new)
SERVER/src/routes/analysisRoutes.ts
SERVER/src/services/denominationEvidenceService.ts
SERVER/src/services/geminiStructuredEvidence.ts
SERVER/src/services/securityRequestGate.ts
SERVER/src/services/visualSecurityService.ts
SERVER/tests/repeated-analysis.test.ts                 (new)
SERVER/tests/security.test.ts
docs/SCAN_RELIABILITY_REPORT.md                        (new)
```

## Vivo V20 USB retest

PowerShell terminal 1, backend:

```powershell
Set-Location 'D:\CurrencyAI-codex\CurrencyAI\SERVER'
npm run dev 2>&1 | Tee-Object -FilePath .\reliability-server.log
```

PowerShell terminal 2, mobile:

```powershell
Set-Location 'D:\CurrencyAI-codex\CurrencyAI'
& 'E:\Android\Sdk\platform-tools\adb.exe' devices
& 'E:\Android\Sdk\platform-tools\adb.exe' reverse tcp:5000 tcp:5000
& 'E:\Android\Sdk\platform-tools\adb.exe' reverse tcp:8081 tcp:8081
$env:EXPO_PUBLIC_API_BASE_URL = 'http://127.0.0.1:5000'
$env:EXPO_PUBLIC_RECOGNITION_MODE = 'on-device'
npm run start:dev-client -- --localhost --port 8081 --android
```

Use Scan Again for separate notes. Capture and Analyze 20 → 50 → 100 → 200 → 500, then repeat, without restarting app/Metro/backend. Also reproduce 500 → 20 → 100 → 50. Every capture should emit a different scanId and start both statuses at NOT_STARTED. Use Scan Other Side only for the same physical note. A result may still be independently uncertain/inconclusive because of current evidence; the stress criterion is that earlier scans do not change it or block its independent requests.

Save Metro console output. If Metro does not display phone logs, an optional third terminal can capture the Android stream:

```powershell
Set-Location 'D:\CurrencyAI-codex\CurrencyAI'
& 'E:\Android\Sdk\platform-tools\adb.exe' logcat 'ReactNativeJS:V' '*:S' 2>&1 | Tee-Object -FilePath .\reliability-mobile.log
```

The Metro console is preferred when the installed React Native development build routes console output there instead of logcat.

## Diagnostic groups to send

```text
[CurrencyAI ScanLifecycle] reset
[CurrencyAI Capture]                         with scanId
[CurrencyAI TFLite]                          with scanId
[CurrencyAI RecognitionCandidate]            with scanId
[CurrencyAI RecognitionSelection]            with scanId
[CurrencyAI OCR] / [CurrencyAI OCR Recovery]  with scanId
[CurrencyAI DenominationRecovery]            eligibility/request/response/error/final
[CurrencyAI ScanResource]                    denominationRecovery/security checks and cleanup-failed
[CurrencyAI Secondary] transient-retry       with scanId, stage and attempt
[CurrencyAI API]                             HTTP status, category and serverCode
[CurrencyAI SecurityFlow] / [CurrencyAI Authenticity]
[CurrencyAI ScanLifecycle] stale-response-ignored
[CurrencyAI ScanLifecycle] final-commit
[CurrencyAI ScanTimeline]
[CurrencyAI Server][scan=...]                start/finish, requestId and HTTP status
[CurrencyAI Gemini Server]                  correlated HTTP/schema/timeout category and duration
[CurrencyAI Security Server]                correlated result or schema failure
```

Development API logs include scanId. Upstream error bodies/credentials/Base64 are not logged. The result's diagnostic panel also exposes current reason codes in development. If a file fails, retain the `SCAN_RESOURCE_MISSING` record rather than labeling it an ML failure.

Expo SDK 57 documentation was checked before editing native API boundaries: [SDK reference](https://docs.expo.dev/versions/v57.0.0/), [FileSystem legacy](https://docs.expo.dev/versions/v57.0.0/sdk/filesystem-legacy/), [ImageManipulator](https://docs.expo.dev/versions/v57.0.0/sdk/imagemanipulator/), [Camera](https://docs.expo.dev/versions/v57.0.0/sdk/camera/) and [Router](https://docs.expo.dev/versions/v57.0.0/sdk/router/). Localization mathematics and RGB float32 0..255 packing remain unchanged.

Backend request/deadline composition was verified against [Node.js AbortSignal documentation](https://nodejs.org/docs/latest/api/globals.html#static-method-abortsignalanysignals).
