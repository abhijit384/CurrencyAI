# Architecture

Mobile follows Expo Router routes in `src/app`, with modular services in `src`. The evidence path is camera → quality gate → primary ML → OCR → conservative decision engine → result. Gemini is optional, server-side, schema validated and secondary only.

The decision engine short-circuits reliable ₹2000 evidence before any supported denomination decision. `UNSUPPORTED_2000` produces `INVALID_CURRENCY_NOTE`, a null denomination and no confidence. History validation also requires null denomination for invalid currency.

Version 1 uses stable manual capture. `CurrencyNoteDetector`, `ImageQualityAnalyzer`, `OCRService` and `CurrencyRecognitionModel` interfaces preserve swappability for Level-2 frame guidance, auto-capture and native CV/OCR.
