# Repository guidance

CurrencyAI has one mobile application: the Flutter project in `mobile/`. The existing website in `web/` and API in `SERVER/` are separate products; do not edit them during a mobile-only task unless explicitly requested.

## Mobile commands

Run Flutter commands from `mobile/`:

```powershell
flutter pub get
flutter test
flutter run
flutter build apk --release
```

Keep Android signing files, local SDK configuration, API credentials, and `.env` files out of Git. Preserve the current package ID and supported denomination/model contracts unless the user explicitly requests a change.

## Boundaries

- Do not create another Expo/React Native app.
- Keep the Next.js website under `web/` independent from Flutter.
- Keep backend provider credentials and database secrets in `SERVER/.env` only.
- Run relevant Flutter tests after mobile code changes; validate web/backend from their own project directories when those areas are changed.