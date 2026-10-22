# CurrencyAI

CurrencyAI is a mobile currency-assistance app for blind and visually impaired people, with a separate web experience and API service.

## Project layout

- `mobile/` — the single Flutter Android/iOS application (`com.currencyai.mobile`).
- `web/` — the existing Next.js website. It remains a separate web product and is not part of the mobile app.
- `SERVER/` — the API backend used by the app and website.
- `ml/` — model development and dataset tooling.

The app supports Indian banknote denominations ₹10, ₹20, ₹50, ₹100, ₹200 and ₹500. ₹2000 is an unsupported denomination. Visual analysis is automated and cannot guarantee authenticity.

## Mobile development

Install Flutter and the Android SDK, then run:

```powershell
cd D:\CurrencyAI\mobile
flutter pub get
flutter test
flutter run
```

Build a release APK with:

```powershell
flutter build apk --release
```

Signing credentials and local SDK paths must stay outside source control. Do not add keystores, `.env` files, `local.properties`, or signing passwords to Git.

## Backend and website development

Install dependencies from each project directory and use that project's own scripts:

```powershell
cd D:\CurrencyAI\SERVER
npm install
npm run dev
```

The existing website is in `web/`; its dependencies and scripts are defined there. The API and website can be developed independently from the Flutter app.

## Machine-learning tooling

Follow `ml/dataset/README.md` for dataset handling. Keep private credentials in local ignored environment files; backend secrets belong in `SERVER/.env` and must never be bundled into the app or website.