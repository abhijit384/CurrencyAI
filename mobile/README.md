# CurrencyAI Flutter

The single native mobile application for CurrencyAI, built with Flutter for Android and iOS.

## Local development

```powershell
flutter pub get
flutter test
flutter run
```

Android release builds:

```powershell
flutter build apk --release
```

The application package is `com.currencyai.mobile`. Keep permanent signing keys, credentials, and machine-specific SDK configuration outside this directory and out of source control.