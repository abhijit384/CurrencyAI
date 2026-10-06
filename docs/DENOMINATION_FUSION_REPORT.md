# CurrencyAI denomination-fusion report

2026-10-02. Existing project and trained model retained. No retraining or model replacement.

## 1. Actual OCR verification

Before changing result behavior, the installed CurrencyOCR module was executed on saved high-resolution crops on the connected Vivo V2040. These are screen-image diagnostics, not physical-banknote validation. Initial inspector-driven calls timed out; a clean app-context single-call verification completed successfully. No native OCR fix was claimed from those timeouts.

Crop `6b958823-2157-4535-a189-f32e5bc659d2.jpg` returned this actual text:

```text
0
34C
2RGIRR ch eagu RESERVE BANK OF INDIA
3GN 836526
300
100
MAHATMA QANDHI
aUARANTEE EY THE CENTRAL GOVERN
100
3GN 836526
1009%
```

The two separate native `100` elements scored **0.4908854067325592** and **0.8333333134651184**. Issuing-bank context scored RESERVE 0.7979910969734192, BANK 0.8564453125, INDIA 0.7171875238418579. The recorded native output is preserved in `tests/fixtures/vivo-screen-ocr.ts`. Replaying that output through the new parser produces primaryDenomination 100, detectedDenominations [100], reliability STRONG, and the actual maximum native confidence 0.8333333134651184—not an invented probability.

Crop `f323ee8a-17e7-4443-8fd6-02b4ebe68d7f.jpg` returned:

```text
RGİR RyG S yea age RESERVE BANK OF INDIA
3GN 836526
300
00
MAHATMA GANDHI
AY THE EARER
HUNERE PUPEES
GoVERNOA
100
3GN 836526
```

Its single `100` element scored **0.78515625**. This remains WEAK; it does not qualify for consensus by itself. No fuzzy correction of “HUNERE PUPEES” is used to manufacture stronger evidence.

The newest cached crop, `c62a0342-39c7-4f72-8a3b-593267bf6ac7.jpg`, instead read “TEN RUPEES” and `10` at **0.380859375**. It must not be mislabeled as a verified ₹100 crop. The supplied TFLite test numbers were not definitively associated with individual cached filenames. Regression tests combine the supplied top scores with the verified OCR fixture; unspecified residual class scores are explicitly synthetic test data.

## 2. Consensus rules

- Preserve supported TFLite ≥0.90 → SUCCESS, subject to existing quality/veto/conflict rules.
- Supported TFLite ≥0.55 + strong independently derived OCR of the same denomination + margin ≥0.15 + acceptable quality/no known glare or multiple notes → SUCCESS_BY_CONSENSUS.
- No OCR, weak OCR, insufficient margin or insufficient score does not gain acceptance.
- Whole-token parsing and contextual filters reject serial groups, explicit years/dates, stock-image IDs, percentages, decimals and numeric substrings. Multiple reliable denomination readings cause disagreement. Ambiguous OCR is not forced into a candidate.
- Strong native OCR means either an actual ≥0.90 reading with explicit currency context, or two separate native numeral elements (strongest ≥0.80, corroborating ≥0.45) plus readable RESERVE/BANK/INDIA context (each ≥0.65). A single high-confidence unsupported 2000 token retains the conservative veto. These are provisional categorical evidence rules, not calibrated OCR probabilities.

## 3. Configurable thresholds

Mobile constants are in `src/constants/recognition.ts`: standalone 0.90; consensus ML minimum 0.55; minimum margin 0.15; single OCR reading 0.90; repeated OCR strongest 0.80/corroboration 0.45; issuing-bank context 0.65; secondary alternative score 0.20; minimum distinct secondary facts 2.

The decision-engine constructor also accepts overrides for fusion score, margin, alternative-score and fact-count settings. Invalid configurations are rejected. Server upload safeguards are named constants in `SERVER/src/config/evidencePolicy.ts`; a regression test ensures default alignment. Change both policies together when changing deployment defaults. None is a calibrated probability or a physical-accuracy measurement.

## 4. Top1/top2 separation

Ranking considers all eight model classes, with valid finite scores and the existing normalized-score contract. Development diagnostics show both classes/scores and their difference.

- Supplied test 1: 100 0.8140664697 minus 50 0.1690202802 = **0.6450461895**.
- Supplied test 2: 100 0.5900921822 minus 50 0.3579075933 = **0.2321845889**.
- Supplied test 3: 10 0.4747402072 minus 100 0.3273236454 = **0.1474165618**. Its top1 also fails the local 0.55 floor. With strong OCR 100 this is disagreement, not acceptance of either class.

## 5. Disagreement and result behavior

Reliable conflicting OCR is checked before accepting a supported denomination, even when the ML top1 is weak. Return MODEL_DISAGREEMENT; do not silently choose ML or OCR. Reliable conflicting secondary denomination evidence also causes disagreement.

SUCCESS_BY_CONSENSUS displays the normal amount/words and immediately speaks “100 rupees.” Technical consensus/source wording and score/margin/OCR/Gemini diagnostics are development-only. Security remains a separate result. Consensus successes support save/history and other-side scanning; an unusable reverse retains a successful first side, except for the priority 2000 veto.

## 6. Gemini tie-breaker

On a disagreement result, **Check denomination online (upload note crop)** explicitly requests optional secondary evidence. It is not an automatic upload and is never required for local consensus. The authenticated `/analysis/denomination` endpoint receives a separate high-resolution JPEG crop, all eight TFLite classes/scores, structured OCR and quality. API credentials stay server-side; configured model availability is checked before generation. Requests share the existing per-user rate/concurrency budget.

The response has a strict `denominationAssessment` containing detected denomination, HIGH/MEDIUM/LOW confidence, an exact visibleNumeral, and bounded visibleEvidence. The prompt requires independent inspection, not blind acceptance of ML/OCR suggestions. Security analysis remains the separate `/analysis/security` endpoint. This uses the documented [Gemini structured-output API](https://ai.google.dev/gemini-api/docs/structured-output) and the version-matched [Expo 57 image-manipulator API](https://docs.expo.dev/versions/v57.0.0/sdk/imagemanipulator/) for upload copies.

Explicit multi-evidence override: usable/no-glare image; supported ML top1 <0.90; strong OCR alternative; that alternative has ML score ≥0.20; Gemini HIGH for the same alternative; exact matching visible numeral; at least two distinct visible facts. Then SUCCESS_BY_CONSENSUS with source MULTI_EVIDENCE and reason OCR_GEMINI_OVERRIDE_WEAK_ML. It never rescues ML class 6/7 or missing ML, never overrides a ≥0.90 conflicting ML top1, and never accepts uncertain/inadequate secondary evidence.

Offline, unavailable, timed-out or malformed responses preserve the existing local result. Local consensus makes no Gemini call. HIGH is a model-reported category, not a calibrated probability. Server/schema behavior was tested with mocked responses; no live paid Gemini image generation or real-image tie-breaker accuracy is claimed for this task.

## 7. ₹2000 and security safety

ML UNSUPPORTED_2000 remains an unconditional priority veto. Reliable native OCR 2000 produces INVALID_CURRENCY_NOTE, including with supported or absent ML. Explicit reliable secondary denomination 2000 evidence also vetoes. An unrelated denomination guess inside the security response still cannot replace the denomination.

Denomination and security confidence remain independent. Existing visual-security consistency/suspicion requirements remain intact. Reproduction artifacts force UNABLE_TO_VERIFY and physical-note guidance, including for a consensus-success result. No screen image proves physical-note validity or authenticity.

Model SHA-256 remains `555AD2A57B52BCBF291EFAD65442A526A28A39033F8B25553C36115E98BC5920`.

## 8. Verification

- Mobile: npm run typecheck; npm run lint; npm test — 88 tests passed.
- Server: npm run typecheck; npm run lint; npm test — 25 tests passed; npm run build passed.
- Android Expo export passed, including the existing model asset.
- All ten requested behavioral cases are covered, along with weak/ambiguous/contextual OCR, margin/floor/quality checks, secondary override restrictions, malformed responses, request validation, authentication, policy alignment and reproduction safety.
- A concurrent server run hit existing authentication tests' five-second timeout under load; the lower-load rerun passed without changing authentication tests or their timeout.
- Recorded native OCR ran on the Vivo. New parser classification was verified by replaying that recorded native output in tests. A fresh end-to-end scan/result/TTS and live Gemini tie-breaker remain to be exercised with the finished changes.

## 9. Files changed for this task

Mobile: `src/constants/recognition.ts`, `src/types/recognition.ts`, `src/ocr/OCRService.ts`, `src/ocr/OnDeviceOCRService.ts`, `src/decision/CurrencyDecisionEngine.ts`, `src/decision/DenominationEvidence.ts`, `src/decision/DenominationClient.ts`, `src/security/EncodeNoteCrop.ts`, `src/security/VisualSecurityClient.ts`, `src/security/SecurityDecisionEngine.ts`, `src/ml/TFLiteDiagnostics.ts`, `src/app/scan/processing.tsx`, `src/app/scan/result.tsx`.

Server: `SERVER/src/config/evidencePolicy.ts`, `SERVER/src/routes/analysisRoutes.ts`, `SERVER/src/validators/security.ts`, `SERVER/src/validators/denomination.ts`, `SERVER/src/validators/denominationAssessment.ts`, `SERVER/src/services/geminiStructuredEvidence.ts`, `SERVER/src/services/denominationEvidenceService.ts`.

Tests/report: `tests/denomination-fusion.test.ts`, `tests/fixtures/vivo-screen-ocr.ts`, `tests/guide-quality.test.ts`, `tests/security-engine.test.ts`, `SERVER/tests/denomination.test.ts`, this report. Temporary startup/inspector probes were removed. Existing unrelated dirty changes were preserved. No dependencies, model, camera geometry, authentication or history schema were changed by this task.

## 10. Native rebuild and next physical test

No native rebuild is required for these JS/TypeScript-only changes on the connected Vivo: its installed build demonstrably contains CurrencyOCR. A different build missing that previously added native module still needs the earlier native rebuild. Reload the JS bundle; restart/rebuild the server for the new endpoint. Optional online checks require authenticated API access and configured server Gemini credentials/model.

The diagnostic Metro connection is on localhost port 8083 with ADB reverse. Redundant task-started servers on 8081/8082 were stopped. Normal development can use the project's usual start command after switching back.

Next validation must use actual physical ₹10/₹20/₹50/₹100/₹200/₹500 notes across lighting, distance, sides and devices. Record raw OCR, all scores, margin, decision/source and false accepts/rejects before adjusting provisional thresholds. No improved physical-note accuracy or authenticity performance is claimed.
