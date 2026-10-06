# CurrencyAI specimen safeguard and security benchmark

The specimen safeguard is implemented. The Flash-Lite configuration is implemented and tested, but remains opt-in because the measured classification parity failed. Production retains the existing Flash model and original visual-assessment instructions, augmented with the required specimen rule.

Work was performed in the previously authorized existing checkout at D:/CurrencyAI; the original D:/CurrencyAI-codex/CurrencyAI path was unavailable. Existing unrelated changes were preserved. Images remain outside the production bundle.

## Requested implementation report

1. **Why specimen previously became REAL:** the result mapped VISUALLY_CONSISTENT to REAL without an independent non-circulating document classification. Local OCR had no specimen veto. Both direct security analysis and security evidence reused from denomination recovery could reach this mapping.
2. **Exact detection:** normalize Unicode with NFKC, uppercase, punctuation and whitespace. Match complete tokens for SPECIMEN, SAMPLE, NOT LEGAL TENDER, NOT VALID CURRENCY, PLAY MONEY, PROP MONEY, FOR MOTION PICTURE USE ONLY, REPRODUCTION, and COPY. Complete letter-spaced sequences also match. No fuzzy or substring matching. Read existing OCR candidates; no extra crop or inference. Weak markings are forwarded as evidence in the existing request.
3. **OCR reliability:** reuse the existing denomination OCR reliability thresholds: one marking reading >=0.90, or separate readings >=0.80 and >=0.45. Scores belong to the marking itself. Split phrases use their weakest participating element; a single element is not double-counted. Missing/weak confidence cannot trigger the local veto. Backend rechecks the visible raw wording and readings.
4. **Final mapping:** reliable OCR or validated Gemini documentType SPECIMEN_OR_SAMPLE gives distinct SPECIMEN_OR_SAMPLE security state and SPECIMEN / Not Valid Currency presentation. A later visually-consistent response cannot override it. Existing reliable ₹2000 invalid handling has priority. Preserve the normally resolved denomination; never manufacture one for an unresolved specimen. UNKNOWN cannot become REAL.
5. **Fast path:** reliable local specimen OCR bypasses both denomination recovery and security calls, including when local denomination remains unresolved. Backend also returns immediately when receiving reliable specimen evidence. Voice uses the existing ownership flow, for example: “500 rupees. Specimen note. This is not valid circulating currency.”
6. **Previous/current production model:** gemini-3.5-flash, with LOW thinking. Current production default remains this model because the user required output parity before keeping the optimization.
7. **Staged model:** optional GEMINI_SECURITY_MODEL=gemini-3.5-flash-lite selects only the optimized security path. Unset configuration falls back to existing GEMINI_MODEL; denomination recovery keeps its existing model. The production .env was not changed.
8. **Capability confirmed:** exact ID gemini-3.5-flash-lite accepted image input and the actual structured security schema in live backend HTTP 200 responses. The transport uses the existing v1beta generateContent REST API, not a TTS model. [Google model documentation](https://ai.google.dev/gemini-api/docs/models/gemini-3.5-flash-lite).
9. **Thinking:** optimized path uses generationConfig.thinkingConfig.thinkingLevel=MINIMAL; actual backend requests succeeded. The default Flash path retains LOW. [Google thinking documentation](https://ai.google.dev/gemini-api/docs/generate-content/thinking).
10. **Prompt/schema:** optimized prompt is 1,570 characters versus 2,768 previously (43.3% shorter). It covers expected denomination, visible specimen markings, visible consistency, concise evidence and limitations. Existing schema is extended with documentType; output remains capped at 3 observations, 3 suspicious observations, 2 limitations. No second reasons request. Existing output-token budget is retained to avoid cutting off complete sentences. Original prompt plus specimen priority remains the production default. Missing documentType invalidates direct security output without retry; optional combined security lacking it is discarded while successful denomination evidence is preserved.
11. **Images:** production encoding remains selected ROI, JPEG quality 0.9, maximum long edge 1,280 pixels, aspect ratio preserved. No TFLite 224x224 image is substituted for security. Benchmark crops use the same prepared bytes for both configurations. They are manual dataset crops, not measurements of native camera/ROI preprocessing.
12. **Old latency:** ten completed same-image pairs: median provider request 5,192.5 ms; average 5,603.8 ms; average backend analysis total 5,608.0 ms.
13. **New latency:** same ten pairs: median request 3,512.5 ms; average 3,656.1 ms; average backend total 3,663.5 ms. This sample has 32.4% lower median request latency and 34.8% lower average request latency. These compare model + prompt + thinking + schema configurations together, not an isolated model effect or device end-to-end scan latency.
14. **Normal calls:** strong local denomination -> zero denomination requests, one security generation request. Capability metadata probe is disabled for security. Tests verify one actual request and zero retries for valid results. Reused valid combined security does not cause a second security call. Existing denomination recovery can still require a capability check and generation; unchanged uncertain scans are not guaranteed one total request.
15. **Obvious locally detected specimen calls:** zero Gemini requests. Usage instrumentation is preserved. Valid HTTP 200 results are not retried. Known quota exhaustion is not retried; genuine transient failures remain bounded to at most one retry. No API keys or image Base64 are logged.
16. **Specimen regressions:** automated evidence, decision, actual result-component rendering, speech and scan-orchestrator tests pass, including reliable local veto, weak OCR forwarding, Gemini detecting a specimen missed by OCR, visually-consistent override prevention, unresolved denomination preservation and ₹2000 priority. These use controlled OCR/provider evidence. Actual marked specimen image: **Representative fixture pending**. No measured physical specimen detection accuracy is claimed.
17. **Normal-note regressions:** dataset from D:/archive.zip; selected 10 ₹10 and 10 ₹500 images, stored outside the app bundle. Ten ₹10 old/new pairs completed. Two ₹500 Flash-Lite responses completed (one visually consistent, one unable); their old counterparts failed with rate-limit/quota errors. ₹500 measured parity remains pending. Dataset labels are not independent forensic authenticity ground truth, and stock images/views may repeat.
18. **REAL/FAKE parity:** only 6/10 completed pairs matched. One ₹10 changed VISUALLY_CONSISTENT -> SUSPICIOUS (REAL -> FAKE presentation); three others changed REAL/UNABLE classification. Therefore Flash-Lite was not activated by default. UNABLE rate was 2/10 old versus 1/10 new; mean raw provider response size was 3,730.8 versus 1,806.7 bytes. Mock normal REAL/FAKE/UNABLE mappings remain passing, but measured behavioral equivalence is not established. Actual deliberately suspicious and blurry fixture categories: **Representative fixture pending**. No fake fixtures were fabricated and no counterfeit accuracy is claimed.
19. **Files changed:** listed below. Changes add evidence classification, propagate documentType, guard security reuse, present/speak specimen, add model configuration and timing, and add regressions/benchmark tooling. No TFLite weights, thresholds, class order, camera/localization or ROI algorithm, normal denomination fusion thresholds, authentication/OTP or history logic was changed. Scan ownership and repeated-scan isolation are retained.
20. **Validation:** backend typecheck, lint, 152 tests across 11 files, and build passed. Mobile typecheck, lint, and 411 tests across 28 files passed. Final lint had no warnings. No Android device end-to-end run was available.
21. **Native rebuild:** not required by these JavaScript/TypeScript/backend changes; no native dependency or native code changed. Restart backend and reload app to pick up changes.

## Same-image measured comparison

| Metric (10 paired ₹10 images) | Previous Flash / LOW | Flash-Lite / MINIMAL |
| --- | ---: | ---: |
| Median request | 5,192.5 ms | 3,512.5 ms |
| Mean request | 5,603.8 ms | 3,656.1 ms |
| Mean backend analysis total | 5,608.0 ms | 3,663.5 ms |
| Mean raw provider response | 3,730.8 bytes | 1,806.7 bytes |
| VISUALLY_CONSISTENT | 8/10 | 8/10 |
| SUSPICIOUS | 0/10 | 1/10 |
| UNABLE_TO_VERIFY | 2/10 | 1/10 |
| Assessment parity | — | 6/10 |

Important mismatch: Indian currency dataset v1/training/10/10__101.jpg changed from VISUALLY_CONSISTENT to SUSPICIOUS. Different counts of visually-consistent results do not imply identical images matched.

[Recorded measurements and source metadata](SPECIMEN_FLASH_LITE_BENCHMARK.json) include per-image outcomes, dimensions and SHA-256 of the exact prepared image bytes. Benchmark input JPEGs remain in C:/Users/Abhijit/AppData/Local/Temp/currencyai-security-benchmark. The comparison alternated request order, but network/provider variability and repeated stock imagery limit conclusions. Initial pilot results used the same optimized prompt/schema/thinking through the shared transport; later results used the production analyzer. Context metadata differs slightly. A benchmark-only resize issue was corrected before retaining additional pairs; an interrupted in-flight pilot request is not counted as a successful measurement. This is not a complete billing audit of benchmark attempts.

The benchmark stopped on GEMINI_QUOTA_EXHAUSTED. That final exhausted request made one actual request with zero retries. No further paid requests were made afterward. The runner refuses automatic restart after that recorded quota stop; resuming requires --resume-after-quota-reset after quota is actually restored. Do not activate the staged configuration until the REAL/FAKE mismatch is reviewed and the remaining fixture comparisons are completed.

## Task file list

- SERVER/.env.example
- SERVER/scripts/benchmarkVisualSecurity.ts
- SERVER/src/config/env.ts
- SERVER/src/routes/analysisRoutes.ts
- SERVER/src/services/denominationEvidenceService.ts
- SERVER/src/services/geminiStructuredEvidence.ts
- SERVER/src/services/securityDiagnostics.ts
- SERVER/src/services/visualSecurityService.ts
- SERVER/src/validators/denominationAssessment.ts
- SERVER/src/validators/security.ts
- SERVER/tests/gemini-reliability.test.ts
- SERVER/tests/gemini-usage.test.ts
- SERVER/tests/repeated-analysis.test.ts
- SERVER/tests/security.test.ts
- SERVER/tests/visual-security-pipeline.test.ts
- src/app/scan/result.tsx
- src/components/resultCopy.ts
- src/components/ScanResultSummary.tsx
- src/decision/CurrencyDecisionEngine.ts
- src/decision/DenominationClient.ts
- src/decision/DenominationEvidence.ts
- src/ocr/OCRService.ts
- src/scan/recognizeOnDevice.ts
- src/scan/ScanLifecycle.ts
- src/security/SecurityDecisionEngine.ts
- src/security/SecurityTypes.ts
- src/security/SecurityVoiceMessage.ts
- src/security/VisualSecurityClient.ts
- src/types/recognition.ts
- src/ocr/SpecimenEvidence.ts
- src/security/SpecimenDecision.ts
- src/services/SuspiciousNoteAnalysisService.ts
- SERVER/src/services/specimenEvidence.ts
- tests/specimen.test.ts
- tests/specimen-result.test.tsx
- tests/repeated-scan-pipeline.test.ts
- SERVER/tests/specimen.test.ts
- docs/SPECIMEN_FLASH_LITE_BENCHMARK.json
- docs/SPECIMEN_SECURITY_REPORT.md

## Configuration repair after device failure

The subsequent device scan logs showed GEMINI_CONFIGURATION_ERROR with zero provider requests, on both denomination recovery and security. The backend .env had an API key but no GEMINI_MODEL value. Restored GEMINI_MODEL=gemini-3.5-flash in SERVER/.env and supplied that explicit value in SERVER/.env.example; credentials and prompts were preserved. The backend is running again. One live security smoke test using an existing ₹500 dataset image succeeded with HTTP 200, NORMAL_BANKNOTE / VISUALLY_CONSISTENT, one generation request, zero retries, and 8,518 ms provider request time. This confirms the repaired backend path, not a completed physical-device scan.

## Children Bank classification correction

Device scan nc46lj3erd-muwc57et-3 reused a combined response whose description called the item a toy note, with no local specimen marking. The shared Gemini rule now requires explicit visible non-circulating marking evidence for SPECIMEN_OR_SAMPLE, distinguishes suspicious banknote form from genuineness, and specifically directs Children Bank of India / invented issuer text to NORMAL_BANKNOTE + SUSPICIOUS unless a separate specimen/sample marking is visible. The same rule is applied to default Flash, opt-in Flash-Lite, and denomination/security reuse. Generic specimen presentation no longer asserts that a visible marking was detected when none was supplied. No additional Gemini call was added. Automated regressions cover the request instructions and preservation of SUSPICIOUS; a physical rescan of the actual user note remains needed to verify model output.

The earlier prompt character counts and timing comparison describe the benchmark snapshot, before this later classification instruction was appended. They must not be treated as a measured latency comparison of the current revised prompt.
