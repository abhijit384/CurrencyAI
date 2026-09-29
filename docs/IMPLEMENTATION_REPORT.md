# CurrencyAI implementation report

Date: 2026-09-29. This is a new project created from scratch; no previous CurrencyAI code was inspected or reused.

## 1–10: structure and technologies

The project structure is `src/app` routes; modular `src/api`, `components`, `constants`, `contexts`, `services`, `storage`, `theme`, `types`, `accessibility`, `i18n`, `ml`, `camera`, `decision`, and `ocr`; `SERVER/src` with app/config/routes/middleware/services/repositories/validators; `ml` with config/dataset/scripts/models/reports/tests; plus `assets`, `docs`, `scripts`, root configuration and tests. A full file list is available from `git ls-files`.

Expo SDK is 57.0.9; React Native is 0.86.3; React is 19.2.3; Expo Router is 57.0.24. Important native versions: expo-dev-client 57.0.19, expo-camera 57.0.6, expo-secure-store 57.0.4, expo-speech 57.0.3, expo-haptics 57.0.3, Reanimated 4.5.1, react-native-fast-tflite 3.0.1 and Nitro Modules 0.37.1.

The stable Level-1 camera is Expo Camera. TFLite uses a fast-tflite adapter, CPU-first, with backend and visibly labelled mock alternatives. OCR has a typed service and backend/unavailable implementation; no native OCR package was forced because the maintained ML Kit wrapper does not document SDK 57 and the Nitro alternative is beta. CV is a real Python/OpenCV pipeline first, with a mobile analyzer swap point. Backend is Express 5 + TypeScript + Zod + bcryptjs + JWT + Node 24 built-in SQLite; Gemini is optional and server-only.

## 11: commands executed

```text
npx create-expo-app@latest CurrencyAI --template default@sdk-56 --yes
EXPO_OFFLINE=1 npx expo install <Expo/native dependencies>
EXPO_OFFLINE=1 npx expo install --dev <quality/test dependencies>
npm install                                      (SERVER)
EXPO_OFFLINE=1 npx expo install expo@^57.0.9 --fix
EXPO_OFFLINE=1 npx expo install --dev eslint-config-expo
npm run typecheck
npm run lint
npm test
npx expo config --type public
EXPO_OFFLINE=1 npx expo export --platform android --output-dir dist-expo-check-57
EXPO_OFFLINE=1 npx expo-doctor
npm run typecheck && npm test && npm run build    (SERVER)
python3 -m compileall -q ml
```

SDK 56 was immediately upgraded because Expo Doctor identified its Hermes regression and recommended stable SDK 57. The final stack is SDK 57/RN 0.86.3.

## 12–18: run, build and environment

Mobile: `cd D:\CurrencyAI` then `npm run start:dev-client`. Backend: `cd D:\CurrencyAI\SERVER` then `npm run dev`. Development APK: `npx eas-cli@latest build --profile development-device --platform android`.

Install the APK using the EAS URL/QR on the Android phone. Launch it, select the Metro server or scan the QR from `npm run start:dev-client`; use `npx expo start --dev-client --tunnel` if LAN discovery is blocked. A native rebuild is required after native dependencies/config/SDK changes only. Normal TS/JS changes flow through Metro and Fast Refresh.

Run `scripts\setup-ml.ps1` to create `D:\CurrencyAI.venv`, `D:\CurrencyAI.tmp`, and `D:\CurrencyAI.pip-cache` and install `ml\requirements.txt`. Its environment-variable changes are process-local.

## 19–23: dataset, training and mobile model

Follow `ml\dataset\README.md`; add raw files and `manifest.csv` with `path,class_name,group_id`. Groups preserve physical-note/capture-session boundaries. Run `inspect_dataset.py`, `prepare_dataset.py`, `train_currency_model.py`, `fine_tune_currency_model.py`, `evaluate_model.py`, `export_tflite.py`, `benchmark_tflite.py`, then `verify_tflite.py`.

Training is two-stage MobileNetV3Small transfer learning. Evaluation creates accuracy, per-class metrics, confusion matrix and safety-focused confusions. Export produces float32 and float16; choose only after measuring both. Mobile uses `TFLiteCurrencyRecognitionModel`, the shared metadata contract and 224×224 RGB float32 `[0,255]` input. fast-tflite 3.0.1's current Android bundled-asset limitation requires testing a device-readable local URL before enabling on-device mode.

## 24–26: evidence and ₹2000 block

OCR extracts target numerals and an unsupported-2000 flag. The decision engine evaluates reliable ₹2000 evidence before quality, class agreement or confidence. ML `UNSUPPORTED_2000`, reliable OCR 2000, or reliable Gemini 2000 yields `INVALID_CURRENCY_NOTE`, null denomination, null confidence and no remapping. After that it checks multiple notes, image quality, model availability, non-currency, ML/OCR agreement and conservative thresholds. Gemini is schema-validated secondary evidence only.

## 27–30: dependencies, limitations and next steps

Real denomination recognition, metrics, calibration and final TFLite selection depend on a real grouped dataset. Optional visual cross-check depends on `SERVER/.env` containing `GEMINI_API_KEY`; no key is required for local primary recognition once a model exists.

Known native limitation: React Native Directory still labels fast-tflite untested on the New Architecture, so Expo Doctor passes 20/21 checks. The library itself is Nitro-based, but an EAS Android build and physical-device model-load test remain mandatory. Native OCR, fast OpenCV, VisionCamera frame guidance, auto-capture and iOS signing are deliberately deferred.

Next: place the project at `D:\CurrencyAI`; run setup scripts; set LAN URL and auth secret; create/install the EAS development APK; validate auth/camera/TTS; collect the grouped dataset; train/evaluate/export; verify TFLite on the Android phone; then add native OCR and Level-2 live guidance.
