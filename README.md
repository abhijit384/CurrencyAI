# CurrencyAI

AI-Powered Indian Currency Recognition & Assistance — a new Android/iOS Expo Development Build project designed for blind and visually impaired users.

Supported user-facing notes: ₹10, ₹20, ₹50, ₹100, ₹200 and ₹500. ₹2000 is a rejection-only ML class and can never be reported as a supported denomination. The app never declares a note real, fake, genuine or counterfeit.

## Stack

- Expo SDK 57.0.9, React Native 0.86.3, React 19.2.3, Expo Router 57.0.24, strict TypeScript
- Expo Development Client, CNG/config plugins, EAS cloud Android development APK
- Stable Level-1 camera with expo-camera 57.0.6
- TFLite adapter using react-native-fast-tflite 3.0.1 + Nitro Modules 0.37.1 (CPU-first)
- Express 5 TypeScript API, Zod validation, bcryptjs password hashing, signed access tokens
- Node 24 built-in SQLite (`node:sqlite`), avoiding native database compilation and a large ORM
- TensorFlow/Keras MobileNetV3Small and Python/OpenCV training/quality pipeline

Read `docs/NATIVE_COMPATIBILITY.md` before enabling Level-2 native packages.

## Install on Windows (D drive)

Extract/copy this folder to `D:\CurrencyAI`, install Node.js 24 LTS or newer, then:

```powershell
cd D:\CurrencyAI
powershell -ExecutionPolicy Bypass -File .\scripts\setup-windows.ps1
Copy-Item .env.example .env
Copy-Item SERVER\.env.example SERVER\.env
```

Edit `.env`: replace `YOUR_PC_LAN_IP` with the PC's IPv4 address from `ipconfig`. Phone and PC must be on the same Wi-Fi. Set a random 32+ character `AUTH_SECRET` in `SERVER\.env`.

## Start development

Terminal 1:

```powershell
cd D:\CurrencyAI\SERVER
npm run dev
```

Terminal 2:

```powershell
cd D:\CurrencyAI
npm run start:dev-client
```

## EAS development build (Android)

```powershell
cd D:\CurrencyAI
npx eas-cli@latest login
npx eas-cli@latest build:configure
npx eas-cli@latest build --profile development-device --platform android
```

Open the EAS build link/QR on the Android phone and install the APK (allow installation from that browser if Android asks). Launch CurrencyAI, choose the Metro server shown by the development client, or scan the QR printed by `npm run start:dev-client`. If LAN discovery fails, run `npx expo start --dev-client --tunnel`.

Rebuild the development client only after native dependency/config/Expo SDK changes. For ordinary `.ts`/`.tsx` edits, save the file: Metro sends the new bundle and Fast Refresh updates the running screen while usually preserving component state.

## Recognition modes

`EXPO_PUBLIC_RECOGNITION_MODE=backend` is the safe initial default. `mock` is development-only and every mock result is visibly labelled “Demo prediction.” `on-device` requires a real exported model and tested pixel preprocessing. Until the dataset exists, real denomination output remains unavailable by design.

The model contract is 224×224 RGB float32 in `[0,255]`; MobileNetV3Small contains its own preprocessing. Class order comes from machine-readable metadata, not a separately invented mobile list.

## ML environment and dataset

```powershell
cd D:\CurrencyAI
powershell -ExecutionPolicy Bypass -File .\scripts\setup-ml.ps1
& D:\CurrencyAI.venv\Scripts\Activate.ps1
```

This creates `D:\CurrencyAI.venv`, `D:\CurrencyAI.tmp` and `D:\CurrencyAI.pip-cache`. TEMP/TMP/PIP cache changes apply only to that PowerShell process and do not alter global Windows settings.

Follow `ml\dataset\README.md`. Add images under `ml\dataset\raw`, create `manifest.csv` with `path,class_name,group_id`, and ensure all near-duplicates from a physical-note capture session share one group.

```powershell
python ml\scripts\inspect_dataset.py
python ml\scripts\prepare_dataset.py
python ml\scripts\train_currency_model.py
python ml\scripts\fine_tune_currency_model.py
python ml\scripts\evaluate_model.py
python ml\scripts\export_tflite.py
python ml\scripts\benchmark_tflite.py ml\models\currencyai_mobilenetv3_float32.tflite
python ml\scripts\benchmark_tflite.py ml\models\currencyai_mobilenetv3_float16.tflite
python ml\tests\verify_tflite.py ml\models\currencyai_mobilenetv3_float32.tflite
```

Evaluation writes a classification report, confusion matrix and dedicated safety-confusion report to `ml\reports`. No metric is present until real test data exists. Select float16 only if its measured accuracy and safety are acceptable.

For mobile, copy the chosen model to `assets\models`, update both metadata JSON files, and point the adapter to a device-readable local file URL. Because fast-tflite 3.0.1 has a current Android bundled-asset issue, verify loading on the actual development APK before changing the default from backend. Never let mobile preprocessing diverge from the metadata contract.

## CV, OCR and decision flow

`ml\scripts\cv_pipeline.py` performs EXIF correction, decode, resize, blur/brightness/contrast/glare measurements, edges, contours, rectangular-region estimation, perspective crop, coverage and multi-note heuristics. It is the initial backend/reference CV implementation.

OCR produces raw text, detected numerals, a supported candidate, confidence and `unsupported2000Evidence`. A reliable `2000` flag short-circuits the decision. Gemini is called only by the server when `GEMINI_API_KEY` is set; its strict JSON is validated and it is never the sole denomination classifier.

The decision engine first blocks ₹2000, then multiple/poor images, unavailable primary ML and non-currency, then checks ML/OCR agreement and conservative thresholds. Numeric probabilities remain internal; users see High/Moderate/Low confidence only.

## Quality checks

```powershell
cd D:\CurrencyAI
npm run typecheck
npm run lint
npm test
npx expo-doctor
cd SERVER
npm run typecheck
npm test
npm run build
```

## Status and next personal steps

Implemented: project/navigation/design system, accessibility settings, TTS/haptics, email/password auth, secure token storage, Level-1 capture, safe result screens, history/API schemas, SQLite backend, optional validated Gemini call, CV/training/evaluation/export scripts, tests and EAS development profile.

Requires your real dataset: model training, evaluation numbers, exported TFLite, real denomination recognition and final threshold calibration. Requires a Gemini key: optional secondary visual cross-check only. Requires device testing before activation: fast-tflite file loading, future native OCR, fast OpenCV, VisionCamera frame processing and auto-capture. iOS should be addressed after Android works; EAS iOS device builds also require Apple signing credentials.

Your next steps are: extract to `D:\CurrencyAI`; set `.env`/server secret and LAN IP; create the EAS development APK; confirm signup/login/camera/TTS on your Android phone; collect the grouped dataset; train/evaluate; then integrate the verified model asset and only afterward add native OCR and Level-2 live guidance.
