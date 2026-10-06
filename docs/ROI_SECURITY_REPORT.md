# CurrencyAI ROI and secondary-security engineering report

Existing project: `D:\CurrencyAI-codex\CurrencyAI`. No new application was created. No model training, model replacement, class-order change, threshold reduction, authentication rewrite, or new mock prediction was performed. Existing unrelated worktree changes were preserved.

## 1. Files changed in this task

Mobile changes:

- `src/app/scan/camera.tsx`, `processing.tsx`, `result.tsx`
- `src/contexts/ScanContext.tsx`
- `src/camera/GuideGeometry.ts`, `CropQuality.ts`, `QualityGuidance.ts`, `BanknoteGuidanceService.ts`
- `src/ml/CurrencyImagePreprocessor.ts`, `TFLiteDiagnostics.ts`
- `src/ocr/OCRService.ts`, `OnDeviceOCRService.ts`
- `src/security/SecurityTypes.ts`, `SecurityDecisionEngine.ts`, `VisualSecurityClient.ts`
- `src/decision/CurrencyDecisionEngine.ts`, `src/types/recognition.ts`
- `src/accessibility/VoiceAssistantService.ts`, `src/api/client.ts`
- `modules/currency-ocr/expo-module.config.json`
- `modules/currency-ocr/android/build.gradle`, `android/src/main/AndroidManifest.xml`, `android/src/main/java/expo/modules/currencyocr/CurrencyOCRModule.kt`
- `modules/currency-ocr/ios/CurrencyOCR.podspec`, `ios/CurrencyOCRModule.swift`
- `.gitignore`

Server changes:

- `SERVER/src/routes/analysisRoutes.ts`
- `SERVER/src/validators/security.ts`
- `SERVER/src/services/visualSecurityService.ts`, `securityRequestGate.ts`
- `SERVER/src/services/geminiService.ts` (legacy integration: header-based key transport; missing model returns unavailable)
- `SERVER/src/config/env.ts`, `SERVER/.env.example`

Tests/documentation:

- `tests/guide-quality.test.ts`, `tests/security-engine.test.ts`, `tests/decision-engine.test.ts`
- `SERVER/tests/security.test.ts`
- This report.

This is a task-specific inventory, not a claim of ownership of every change shown by `git diff` in the already-dirty checkout.

## 2. Camera ROI

Rear-camera-only capture avoids front-preview mirroring ambiguity. The measured camera container supplies the coordinate origin; there is no global-screen-coordinate assumption. A centered landscape guide has aspect ratio 2.15:1 and width `min(0.90 * previewWidth, 0.60 * previewHeight * 2.15)`. It therefore uses 90% of portrait preview width, not the previous tiny scanning rectangle.

The guide is manual alignment, NOT an automatic banknote boundary detector. The note must be placed entirely inside it. The instruction is: “Place the entire note inside the frame.”

Android uses `ratio="4:3"`, an available high-resolution 4:3 picture size when supplied by the device, and native FIT_CENTER. iOS retains its centered fill preview. The guide geometry is snapshotted at capture time, not re-read from a differently sized processing screen.

## 3. Exact preview-to-JPEG mapping

Let upright image size be `(Iw,Ih)` and preview size `(Pw,Ph)`.

For cover/aspect-fill: `s = max(Pw/Iw, Ph/Ih)`.

For contain/aspect-fit: `s = min(Pw/Iw, Ph/Ih)`.

Centered offsets: `ox = (Pw - s*Iw)/2`, `oy = (Ph - s*Ih)/2`.

Inverse transform: `ix = (px - ox)/s`, `iy = (py - oy)/s`.

Map all four guide corners. Unmirror in upright image coordinates when requested, then invert the supplied clockwise raw-image rotation:

- 0°: `(ix,iy)`
- 90°: `(iy, rawHeight-ix)`
- 180°: `(rawWidth-ix, rawHeight-iy)`
- 270°: `(rawWidth-iy, ix)`

Take the bounding rectangle, floor its origin, ceil its far edges, clamp to actual image bounds, and report clipping. Reject non-finite, non-positive or wholly outside geometry. `coverage` is the ROI's fraction of captured image area; it is explicitly NOT detected banknote coverage.

Important SDK-specific finding: installed Expo Camera 57 Android `ResolveTakenPicture.kt` decodes raw pixels when `exif:true`; physical rotation is performed by its non-EXIF path. Capture now uses `exif:false`, `skipProcessing:false`. Native ImageManipulator decoded dimensions, rather than old RAW dimensions such as 3648×2736, drive cropping. No guessed extra 90° rotation is applied. The utility's explicit raw-rotation path is tested; normal capture uses already-upright pixels with rotation 0°.

Geometry tests prove the math, not camera hardware field-of-view correspondence. Verify guide-to-crop correspondence on Vivo V20 after rebuilding.

## 4. Cropping

Native ImageManipulator renders the original upright image, crops the mapped ROI in original-resolution coordinates, and only THEN creates the 224×224 input. The complete scene is no longer the on-device classifier input. Rectangular ROI margins/background can remain if the note is not aligned tightly.

## 5. Automatic rectangle detection

Not implemented. Current dependencies supply image decode/manipulation, not a validated banknote quadrilateral detector. No OpenCV package was installed and no corners or “entire note detected” events are invented.

## 6. Perspective correction

Not implemented because reliable corners are unavailable. The guide crop is used without a fabricated homography. Perspective severity remains unknown rather than being claimed acceptable.

## 7. Quality checks

Conservative RGB luminance statistics from the crop-derived classifier image reject:

- Severe darkness: mean luminance <18 AND >80% of samples below 12.
- Severe overexposure: mean >245 AND >85% of samples above 248.
- Essentially absent visible detail: luminance standard deviation <2.
- Extracted minimum dimension <224 pixels.
- Mapped guide clipping outside image bounds.

Failures become `INSUFFICIENT_IMAGE` before inference. Spoken/read-result instructions distinguish more light, glare, entire-note framing, move closer, and steady/focus remediation.

These are conservative engineering gates, not physically calibrated blur/glare/note-localization measurements. Actual note clipping, banknote occupancy, multiple notes, extreme perspective, and calibrated severe motion blur are not reliably measured by this implementation. `noteCoverage`, `perspectiveAcceptable` and `blurScore` remain null. `glareDetected:false` is not a guarantee that glare is absent. Do not describe this quality gate as a complete CV detector.

## 8. High-resolution note handling

The native crop is saved separately at its original cropped dimensions as a high-quality JPEG (0.95). It is retained in scan state as a URI, not permanently copied into history or automatically uploaded. OCR receives this high-resolution crop.

An explicitly requested security check makes a separate JPEG upload copy, preserving aspect ratio and limiting the longest edge to 2000 pixels only when necessary. Compression is 0.90. The original high-resolution crop remains intact. Neither OCR nor Gemini receives the 224×224 tensor preview as its analysis image.

The first crop can be retained while “Scan other side” captures another. An unusable/mismatched reverse does not erase first-side denomination success and is not attached to the security request. Reliable reverse-side ₹2000 evidence remains a veto. “Retake other side” retains the original first crop. Physical same-note identity cannot be proved by denomination matching alone.

## 9. Exact TFLite preprocessing

Original upright image → mapped ROI → native crop → direct 224×224 resize → lossless PNG readback → explicit Skia RGBA_8888 bytes → RGB Float32 packing, discarding alpha.

Contract remains `[1,224,224,3]`, float32, RGB, 0..255, 150,528 elements, 602,112 bytes. There is NO `/255` normalization. Output remains `[1,8]` float32 with validated finite probabilities and softmax sum.

Class order is unchanged: 10,20,50,100,200,500,UNSUPPORTED_2000,OTHER_INVALID. No second-best-class substitution occurs.

Model SHA-256: `555AD2A57B52BCBF291EFAD65442A526A28A39033F8B25553C36115E98BC5920`. The exported Android asset has the same SHA-256. Model/metadata were not edited in this task.

## 10. Threshold

`RECOGNITION_THRESHOLDS.mlAcceptance` remains **0.90**. Supported classes below it remain LOW_CONFIDENCE. Class 6 remains INVALID_CURRENCY_NOTE with null denomination; class 7 remains NO_CURRENCY_DETECTED with null denomination. Gather new physical-note evidence before calibration.

## 11. OCR implementation/status

Local Expo Modules API implementation, not an abandoned React Native bridge package:

- Android: bundled official ML Kit Latin text recognition 16.0.1; no first-run model download required. Module compiled successfully with this project's SDK/native dependencies, RN 0.86.3, New Architecture enabled and Android minSdk 24.
- iOS: Apple Vision accurate text recognition with language correction disabled. Autolinking resolves the pod/module. Compilation/runtime were NOT tested on Windows.
- Missing native module, recognition failure or 5-second timeout produces unavailable secondary evidence, not a fabricated OCR result or failed denomination.

Whole numeral tokens are parsed; serial-number substrings such as AB120005 or 120000 do not become 2000 evidence. Devanagari/Bengali digit normalization is supported by the parser when text is returned; the Android Latin recognizer is not a full Hindi/Bengali OCR model.

Only a standalone 2000 token with actual native confidence >=0.90 sets reliable unsupported evidence. Unknown confidence is never converted to 1.0. Ordinary supported OCR tokens remain secondary with unknown aggregate confidence and cannot automatically override the classifier. Existing explicit reliable-OCR disagreement rules remain intact. Native OCR confidence and false-veto rates still require physical-note calibration.

## 12. Gemini server architecture

Mobile optional button → existing authenticated `POST /analysis/security` → server official Gemini REST API.

Input validation, JPEG signature/base64 and payload-size bounds, one active request per user, five requests/minute/user per process, bounded map size, metadata timeout and generation timeout are implemented. Mobile security timeout is 45 seconds; unrelated API requests keep the existing 15-second timeout. No images, OCR text or API keys are intentionally logged by this path.

Keys remain SERVER-side; header-based `x-goog-api-key` is used rather than query-string keys. `/analysis/image` still correctly reports the absent backend primary classifier and never substitutes Gemini for it. Auth/history routes were not replaced.

## 13. Model/configuration

Existing SERVER environment selects `gemini-3.5-flash`. A read-only account metadata request actually returned HTTP 200 and `generateContent` support. No image-generation/content request was made for this account check, and the key was not printed.

`GEMINI_MODEL` remains configurable. There is no newly invented fallback identifier: missing configuration or an unavailable model yields ANALYSIS_UNAVAILABLE. Each security request checks account-accessible model metadata before generation. `.env.example` leaves model selection blank with instructions to select an account-accessible model. The user's actual `.env` was not rewritten.

## 14. JSON schema

Server Zod strict-object validation and structured JSON generation specify:

```json
{
  "denomination": "10|20|50|100|200|500|2000 as a number, or null",
  "imageQuality": "GOOD|MARGINAL|POOR",
  "securityAssessment": "VISUALLY_CONSISTENT|SUSPICIOUS|UNABLE_TO_VERIFY",
  "observations": [{
    "feature": "one of the bounded feature identifiers",
    "status": "PRESENT|ABSENT|UNCLEAR|NOT_TESTABLE_FROM_IMAGE",
    "reason": "bounded factual text"
  }],
  "denominationEvidence": [],
  "suspiciousEvidence": [],
  "warnings": []
}
```

The example documents types/enums; actual output uses a numeric denomination and individual enum strings. Extra keys, unknown enums/features, oversized arrays/text, duplicate features, malformed JSON and authoritative authenticity prose are rejected. Tactile, UV, transmitted watermark and color-shift/tilt observations cannot claim PRESENT/ABSENT. The mobile also validates response structure before applying evidence.

The request includes TFLite denomination/confidence, OCR evidence, crop-derived quality and one or two high-resolution JPEGs. Side labels are user-supplied, not automatically verified.

## 15. Security decision logic

Denomination and security are separate. Secondary evidence cannot upgrade LOW_CONFIDENCE, turn classes 6/7 into supported notes, select another denomination, or replace the primary classifier. Reliable local ₹2000 evidence is checked before announcing success. Gemini-only denomination guesses have no calibrated reliability and therefore cannot change the committed denomination.

VISUALLY_CONSISTENT requires GOOD quality, matching denomination, no suspicious evidence and at least three present non-microtext design observations. SUSPICIOUS requires explicit suspicious evidence and an absent visual feature, with quality not POOR. Otherwise the assessment is UNABLE_TO_VERIFY. Definite reproduction evidence always prevents a physical-note visual-security assessment and supplies “Please scan the physical banknote directly.”

Existing history-compatible visual status values are retained internally with the new independent assessment field displayed in the result. Warnings appear as limitations. No genuine/counterfeit authority is asserted. Model prose is evidence, not executable app-state instructions.

## 16. Offline behavior

Camera, native crop, TFLite, bundled OCR (when rebuilt), denomination decision, TTS and haptics do not require Gemini or network. OCR errors preserve ML recognition. Gemini is user-triggered AFTER result presentation. Its failure only changes the visual-security section to ANALYSIS_UNAVAILABLE.

An existing authenticated session/app entry flow is assumed; authentication itself remains the existing server-backed workflow. Offline denomination success is not a claim that first-time account creation works offline.

## 17. Accessibility

Large landscape guide; white high-contrast border; labeled manual capture, flash and read-guidance controls; large capture target; spoken framing and completion; preference-respecting capture/result haptics; existing reduced-motion processing ring and result settings.

The guidance dispatcher supports closer/farther/left/right/up/down/steady/detected/complete events with repeat throttling. Unmeasured directional/detected events are explicitly suppressed. A real future detector can supply measured events; this implementation does not promise live directional guidance without measurements.

Successful denomination is read on result arrival after bounded local OCR safety checks, without waiting for Gemini. Security speech queues separately instead of interrupting denomination speech. Read Result includes both sections. Scan Other Side/Retake Other Side, Scan Again, Save and Home remain available. Processing stages name actual work, with no fake percentages.

New guidance/security text is English. Existing language settings/translation behavior remains intact, but comprehensive translation of these new strings and physical TalkBack focus/navigation testing are still outstanding. No new explicit native focus API was claimed/tested.

## 18. Development diagnostics

Original capture dimensions, measured preview and guide, fit mode, mapped ROI, area fraction, clipping, extracted dimensions, quality reason codes, OCR status/text/evidence, Gemini status, model load/preprocessing/inference state, all eight scores, top confidence, tensor min/max/mean and errors.

Previews: original image; high-resolution ROI/OCR/security source; exact lossless 224×224 classifier input; actual JPEG security-upload copy with dimensions. Perspective/refinement is explicitly labeled NOT_IMPLEMENTED_NO_RELIABLE_CORNERS. There is no invented rectification preview. Diagnostics remain development-only.

## 19. Tests and results

- Mobile: 59 tests pass across 7 files; typecheck and Expo lint pass.
- SERVER: 16 tests pass across 2 files; typecheck, lint and build pass.
- Android export passes; TFLite asset is included and hash-matches the source model.
- Android native `:currency-ocr:compileDebugKotlin` succeeds. Initial offline attempt correctly failed because ML Kit was not cached; the network-enabled compile fetched the official dependency and passed.
- Android and Apple autolinking resolve the local module.

Coverage includes portrait/landscape fit/fill mapping, raw rotations, mirroring, clipping, invalid ROIs, severe pixel-quality failures, whole-token OCR and native-confidence vetoes, unchanged threshold/class rules, malformed secondary evidence, independent security/unavailability, reproduction handling, untestable-feature rejection, server model checks, payload validation and cost guard. Existing OTP/auth API tests pass.

These are automated/native-compilation results. No improved physical banknote accuracy, iOS build, TalkBack hardware test or end-to-end Gemini image analysis is claimed.

## 20. Expo Doctor

20/21 checks pass. Remaining React Native Directory check reports:

- `react-native-fast-tflite`: untested on New Architecture.
- `currency-ocr`: no registry metadata (local source module).

Warnings are not suppressed. The new local-module packaging check passes after anchoring root native-folder ignores. This is not a fully green Doctor result.

## 21. Dependencies

No new npm dependency was added in this task. Existing Expo Camera/ImageManipulator/Skia handle capture/crop/decode. The local Android module adds official Gradle dependency `com.google.mlkit:text-recognition:16.0.1`, with bundled Latin recognition data. iOS uses the system Vision framework. No OpenCV package or Gemini mobile SDK/key was added.

## 22. Native rebuild

A NEW Android development build is REQUIRED to include CurrencyOCR. A Metro refresh/OTA update does not add native code. The old client will report OCR unavailable rather than fabricating it; the crop/TFLite path can still use its existing native modules. iOS likewise needs a new native build for the Vision module.

## 23. Exact commands

From the existing mobile project, using npm rather than Bun (no bun.lock):

```powershell
Set-Location 'D:\CurrencyAI-codex\CurrencyAI'
npm run typecheck
npm run lint
npm run test
npx expo-doctor
npx eas-cli@latest build --platform android --profile development-device
npx expo start --dev-client --clear
```

Install the resulting development APK on Vivo V20. The EAS command is provided for you; no cloud build was submitted in this task. With the existing Android SDK/Gradle environment, `npx expo run:android` is a local rebuild alternative.

In a separate terminal for OPTIONAL online security:

```powershell
Set-Location 'D:\CurrencyAI-codex\CurrencyAI\SERVER'
npm run typecheck
npm run lint
npm run test
npm run build
npm run dev
```

Keep `GEMINI_API_KEY` and `GEMINI_MODEL` in `SERVER/.env` only. Existing configured model was verified; no model rename is needed. Ensure the phone can reach the existing EXPO_PUBLIC_API_BASE_URL/server address. Do not put a Gemini key in EXPO_PUBLIC variables.

## 24. Remaining limitations and physical acceptance test

This is an implemented ROI-first pipeline plus optional visual-security architecture, NOT a certification that the application is production-ready or a banknote authentication system.

Required next validation: rebuilt Vivo V20, real physical ₹10/20/50/100/200/500 notes on both sides, ₹2000 veto examples, other/non-currency scenes, poor lighting, white/black/obstructed captures, and airplane mode. Compare guide placement with the original and ROI previews, then inspect the exact 224×224 preview and all eight scores. Record crop occupancy and confidence before threshold calibration; the threshold remains 0.90.

Automatic corners, perspective correction, reliable live directional guidance, physical clipping/coverage/blur calibration, same-note identity, robust local screen/print reproduction detection, full multilingual new-copy translation, device focus/TalkBack QA, iOS native execution, distributed server rate limiting, and real-image Gemini structured-output behavior remain unverified or unimplemented as detailed above. Secondary RGB inspection cannot verify tactile, UV, transmitted-light or tilt-dependent features. Even VISUALLY_CONSISTENT does not confirm authenticity.

Implementation references: [Expo SDK 57 Camera](https://docs.expo.dev/versions/v57.0.0/sdk/camera/), [ImageManipulator](https://docs.expo.dev/versions/v57.0.0/sdk/imagemanipulator/), [local Expo modules/rebuilds](https://docs.expo.dev/modules/get-started/), [official bundled Android ML Kit OCR](https://developers.google.com/ml-kit/vision/text-recognition/v2/android), [Gemini model metadata](https://ai.google.dev/api/models), [structured output](https://ai.google.dev/gemini-api/docs/structured-output). Note-design context and photo-only security limitations were checked against [RBI's Indian Currency FAQ](https://www.rbi.org.in/commonperson/English/Scripts/FAQs.aspx?Id=3158); ₹2000 is unsupported by this app, not asserted to be non-legal-tender.
