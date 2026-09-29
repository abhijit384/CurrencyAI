# Native compatibility record (2026-09-29)

The project was generated with `create-expo-app@5.0.0`, then upgraded after Expo Doctor identified the SDK 56 Hermes memory regression. Resolved core versions are Expo 57.0.9, React Native 0.86.3, React 19.2.3 and Expo Router 57.0.24. SDK 57 uses the New Architecture.

## Selected

- Level-1 camera: `expo-camera` 57.0.6. It is SDK-matched, cross-platform and has a config plugin. It supports permission, preview, manual capture, torch and camera switching without VisionCamera frame-processor complexity.
- TFLite: `react-native-fast-tflite` 3.0.1 with `react-native-nitro-modules` 0.37.1. The adapter defaults to CPU. A current Android issue affects bundled `require()` asset loading in 3.0.1, so the initial adapter accepts a file/HTTP URL. A local-file copy or patched/newer release must be device-tested before offline release. Android GPU is disabled pending PowerVR lifecycle validation.
- Secure tokens: `expo-secure-store` 57.0.4.

## Deferred behind interfaces

- VisionCamera 5.2.3 now also requires Nitro Modules and Nitro Image. It is deferred until Level-1 capture is stable; it is the Level-2 candidate for frame guidance/auto-capture.
- The maintained Infinite Red ML Kit text-recognition 5.0.1 release documents Expo SDK 54 support, not SDK 57. The newer Nitro OCR package is still beta. `OCRService` remains swappable; backend returns an explicit unavailable status rather than fabricated OCR.
- `react-native-fast-opencv` 1.0.1 is still described by its maintainer as early-stage. The complete OpenCV quality/cropping pipeline is implemented in Python first. `MobileImageQualityAnalyzer` is the swap point after device-build validation.
- Skia was not added because it is not needed for the current accessible Level-1 flow.

Any added native module requires a new development build. TypeScript/JavaScript-only changes use the existing client and Fast Refresh.
