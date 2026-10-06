# Physical-note denomination recovery

## Findings and implementation (30 requested items)

1. **Root cause:** The supplied physical ₹20 prediction is ambiguous (20: 0.3738918006, 10: 0.3257335722; margin: 0.0481582284). It cannot pass standalone or local consensus. The current checkout already had a low-confidence trigger, so the historical 0.55 floor is NOT sufficient to explain its current terminal uncertainty. Confirmed implementation defects were OCR reuse across different crops, insufficient low-confidence fusion guards, and secondary errors silently returning null. The exact on-phone failing request remains unverified without fresh device logs.
2. **Files/functions:** `recognizeOnDevice` in `src/app/scan/processing.tsx`; `denominationPresence` / `recoveryEligibility` in `src/decision/DenominationRecovery.ts`; `CurrencyDecisionEngine.decide`; `requestDenominationEvidence`; server `analyzeDenominationEvidence`.
3. **Old thresholds:** Standalone 0.90; local consensus 0.55 plus 0.15 margin; near-threshold trigger 0.85 plus 0.30 margin. These values remain unchanged. Before this edit the current checkout also contained a 0.60 supported-mass recovery trigger; the provided distribution would already pass that trigger on a usable crop.
4. **Why ₹20 fails locally:** Top confidence 0.3739 and margin 0.0482 are below those local-denomination cutoffs. Broad supported-class mass is evidence for eligibility, not certainty of ₹20.
5. **New dedicated path:** `LOW_CONFIDENCE_DENOMINATION_RECOVERY`, with eligibility reason `LOW_CONFIDENCE_SUPPORTED_NOTE`. It is separate from existing consensus thresholds, not a lower standalone threshold.
6. **Presence guards:** Valid eight-score distribution, supported top class, supported mass ≥0.65, invalid mass <0.15, durable plausible ROI, crop dimensions, acceptable quality, no multiple notes/glare/failed perspective, and no reliable 2000 evidence. Independent localization or strong contextual OCR corroborates presence. Without those, guide-only recovery additionally requires supported mass ≥0.90 and invalid mass <0.02. Guide confidence is explicitly NOT treated as a detector probability. These are deterministic heuristics, not calibrated presence confidence; unusual false positives remain possible.
7. **OCR:** Each viable candidate is read from its own high-resolution URI. Selected OCR is logged with detected denominations, primary, actual confidence, reliability, relevant text, and unsupported evidence. Parser covers 20/₹20/Rs20/TWENTY/TWENTYRUPEES/बीस/२०. Ambiguous R20 requires currency context; serials and years remain filtered.
8. **Multi-ROI:** Existing automatic, expanded-guide and guide candidates are preserved. At most two viable alternatives are inferred and at most three crop-specific OCR readings are attempted. Selection combines quality, localization, ML confidence/margin, OCR corroboration/conflicts and reliable unsupported vetoes; it does not choose the largest softmax alone. No native image handles cross awaits.
9. **Trigger:** Strong local success skips denomination Gemini. Unresolved supported predictions on plausible usable crops can use existing moderate/disagreement triggers or the dedicated presence guard. OTHER_INVALID top class never triggers recovery.
10. **Request image:** Existing authenticated POST `/analysis/denomination` receives cleaned JPEG base64 from the selected durable URI through `encodeNoteCrop`.
11. **Resolution:** The upload retains high-resolution crop dimensions (bounded longest side 2000), not the 224×224 classifier tensor. Logs report actual encoded resolution eligibility, not a hard-coded true value.
12. **Schema:** Existing canonical `denominationAssessment` wrapper and HIGH/MEDIUM/LOW enum remain. No second response schema was added. Conflicting denomination/detected aliases and visible numerals are rejected on both boundaries. Gemini now receives the image and quality, not TFLite/OCR suggested denominations.
13. **Fusion:** Weak matching ML + strong OCR + matching independent HIGH secondary evidence gives `SUCCESS_BY_MULTI_EVIDENCE` / `LOW_CONFIDENCE_MULTI_EVIDENCE` for the ₹20 fixture. HIGH requires at least two distinct visible evidence facts; schema-valid output alone is not success.
14. **ML + Gemini:** Weak supported ML + matching HIGH Gemini on eligible note evidence can resolve with NONE/WEAK non-conflicting OCR: `LOW_CONFIDENCE_TFLITE_GEMINI_CONSENSUS`. No fabricated numeric confidence is reported; categorical confidence remains MODERATE.
15. **OCR + Gemini:** Strong OCR500 + HIGH500 may override weak ML50. The existing successful override status/source are retained; the explicit recovery resolution method is attached.
16. **Conflicts:** Strong OCR500 + HIGH50 stays `MODEL_DISAGREEMENT`. Weak OCR is not incorrectly promoted to strong disagreement. Duplicate facts, malformed outputs and poor-quality crops cannot recover.
17. **₹2000:** Class 6 and reliable OCR/secondary unsupported evidence remain vetoes. Reliable unsupported evidence in a viable alternative cannot be discarded by crop ranking.
18. **Random images:** Dominant class 7 stays `NO_CURRENCY_DETECTED`; no automatic recovery. A mere weak OCR numeral is not sufficient for the dedicated presence path. Quality and guide geometry alone are not proof of currency.
19. **Stale decisions:** The selected crop's evidence is used consistently. Secondary request completion is awaited, then the decision is recomputed from that response. Failure category is attached to the final local decision. Final recovery logs retain the actual secondary response even when another decision branch does not copy it.
20. **Navigation:** Processing does not navigate to result while its denomination request is pending; existing job completion and active-capture guards remain. No new navigation route was introduced.
21. **Context/UI:** The final decision is passed through the existing ScanContext. Pending stage is “Identifying denomination…”. Recovered success uses the existing success renderer; final uncertain text is displayed only after completion and distinguishes presence-supported uncertainty from generic identification failure. Unresolved supported-note scans show UNCERTAIN rather than falsely INVALID. Consensus confidence is categorical; the former invented 90/75/60 percentage fallbacks were removed. Raw classifier percentages remain in development diagnostics. Device UI/navigation behavior still needs physical retest.
22. **Security continuation:** Existing canonical `isSuccessfulSupportedDenomination` already includes recovered success and automatically continues security analysis. Server security validation accepts the recovered ₹20 fixture but now rejects invalid class tops, malformed distributions and strong OCR conflicts. Security is visual-only, not physical authentication. An absent service yields analysis unavailable without erasing the recovered denomination.
23. **Exact ₹20 result:** Fixture + strong OCR20 + mocked HIGH20 → supported ₹20 multi-evidence success. Fixture + no OCR + mocked HIGH20 → supported ₹20 TFLite/Gemini recovery. The local fixture alone remains LOW_CONFIDENCE. These are regression outcomes, NOT a new physical scan or a real Gemini response.
24. **₹500 result:** Synthetic weak-ML50 distribution `[.05,.05,.42,.10,.05,.28,.03,.02]` + strong OCR500 + mocked HIGH500 → ₹500; HIGH50 instead → disagreement. This vector is explicitly synthetic, not a supplied measured ₹500 distribution.
25. **Mobile checks:** 194 tests pass across 12 files; typecheck and Expo lint pass. Added tests cover exact distribution, crop/presence guards, OCR alternatives, strong conflicts, 2000, class 7, unavailable/malformed secondary, transport pending completion and failure categories. No new physical-device result is claimed.
26. **Server checks:** 38 tests pass across 3 files; typecheck, lint and build pass. Independent prompt test verifies suggested ML/OCR values are absent; canonical schema tests reject conflicts; recovered ₹20 is accepted for automatic security.
27. **Changed in this task:** `src/decision/DenominationRecovery.ts`, `DenominationClient.ts`, `DenominationEvidence.ts`, `CurrencyDecisionEngine.ts`; `src/app/scan/processing.tsx`, `result.tsx`; `src/types/recognition.ts`; `src/security/SecurityTypes.ts`; `src/ocr/OCRService.ts`; `SERVER/src/services/denominationEvidenceService.ts`, `geminiStructuredEvidence.ts`; `SERVER/src/routes/analysisRoutes.ts`; `SERVER/src/validators/denominationAssessment.ts`, `security.ts`; `tests/denomination-recovery.test.ts`, `denomination-client-contract.test.ts`; `SERVER/tests/denomination.test.ts`; this report. Other pre-existing dirty changes were preserved.
28. **Rebuild/model:** No native dependency or native source changed; no native rebuild is needed. Restart backend and reload the JS bundle. Model SHA256 remains `555AD2A57B52BCBF291EFAD65442A526A28A39033F8B25553C36115E98BC5920`. Float32 RGB `[1,224,224,3]`, 0..255 input and ordered eight classes remain untouched. Software fusion does not improve raw model confidence. If repeated labelled physical scans remain this weak, separately evaluate physical-note data fine-tuning; no retraining was performed.
29. **Vivo retest commands:** See below. At verification time ADB listed no connected device, so physical retesting is outstanding.
30. **Logs to return:** For BOTH a physical ₹20 and a physical ₹500 return the full object for each of the exact log prefixes listed below, plus backend request result/errors. Never send base64, authorization tokens or API keys.

## Retest (PowerShell)

Connect the unlocked Vivo with USB debugging, keep CurrencyAI open, and stay signed in. Verify serial with:

```powershell
& 'E:\Android\Sdk\platform-tools\adb.exe' devices -l
```

Use the actual listed serial if it differs from `a85dcdb0`. In the backend terminal:

```powershell
Set-Location 'D:\CurrencyAI-codex\CurrencyAI\SERVER'
npm run dev
```

In a second terminal, use the project's existing port or start a fresh development bundle on 8083:

```powershell
Set-Location 'D:\CurrencyAI-codex\CurrencyAI'
npm run start:dev-client -- --localhost --port 8083
```

Ensure the app's API base URL is `http://127.0.0.1:5000` for USB reverse (otherwise retain the correctly reachable configured LAN URL). Establish USB forwarding:

```powershell
& 'E:\Android\Sdk\platform-tools\adb.exe' -s a85dcdb0 reverse tcp:5000 tcp:5000
& 'E:\Android\Sdk\platform-tools\adb.exe' -s a85dcdb0 reverse tcp:8083 tcp:8083
```

Load/reload that bundle in the existing development client. Scan ONE physical ₹20, then ONE physical ₹500 in even lighting, flat and filling the guide. Wait for denomination identification and visual-security completion. Confirm the displayed denomination matches final recovery logs. Do not classify a network/schema failure as a model-accuracy result.

Collect the Metro and backend logs directly, or save device JS logs:

```powershell
& 'E:\Android\Sdk\platform-tools\adb.exe' -s a85dcdb0 logcat -v time ReactNativeJS:V '*:S'
```

## Exact prefixes to return for each physical denomination

```text
[CurrencyAI RecognitionCandidate]
[CurrencyAI RecognitionSelection]
[CurrencyAI OCR Recovery]
[CurrencyAI DenominationRecovery] eligibility
[CurrencyAI DenominationRecovery] request
[CurrencyAI DenominationRecovery] response
[CurrencyAI DenominationRecovery] error   (if present)
[CurrencyAI DenominationRecovery] final
[CurrencyAI SecurityFlow] eligibility
[CurrencyAI SecurityFlow] request-prepared
[CurrencyAI SecurityFlow] api-result
[CurrencyAI Authenticity] final
[CurrencyAI Denomination API] request-valid
[CurrencyAI Denomination API] validation-failed   (if present)
[CurrencyAI Gemini Server] request-failed   (if present)
[CurrencyAI Gemini Server] validated-structured-result
```

Safe denomination failure categories: `DENOMINATION_SECONDARY_NETWORK_ERROR`, `DENOMINATION_SECONDARY_HTTP_ERROR`, `DENOMINATION_SECONDARY_GEMINI_ERROR`, `DENOMINATION_SECONDARY_SCHEMA_ERROR`, `DENOMINATION_SECONDARY_TIMEOUT`. Backend malformed Gemini JSON/schema and upstream timeout now propagate separate schema/timeout categories; missing configuration and unavailable Gemini propagate the Gemini category. Client-network failure is distinct from upstream Gemini failure. No image data or keys are logged.
