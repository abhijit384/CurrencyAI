import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'app/router.dart';
import 'core/services/storage_service.dart';
import 'core/services/voice_service.dart';
import 'core/services/oauth_link_service.dart';
import 'core/widgets/voice_assistant_button.dart';
import 'features/auth/auth_notifier.dart';
import 'core/theme/app_theme.dart';
import 'features/settings/settings_notifier.dart';
import 'services/tflite/tflite_service.dart';

void main() async {
  WidgetsFlutterBinding.ensureInitialized();

  // Set system UI overlay style
  SystemChrome.setSystemUIOverlayStyle(
    const SystemUiOverlayStyle(
      statusBarColor: Colors.transparent,
      statusBarIconBrightness: Brightness.light,
      systemNavigationBarColor: Colors.transparent,
      systemNavigationBarIconBrightness: Brightness.dark,
    ),
  );

  // Initialize Core Services
  await StorageService.instance.init();
  await VoiceService.instance.init();
  await OAuthLinkService.instance.initialize();

  // Preload TFLite model in background for fast instant scanning
  TFLiteService.instance.loadModel();

  runApp(const ProviderScope(child: CurrencyAIApp()));
}

class CurrencyAIApp extends ConsumerWidget {
  const CurrencyAIApp({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final settings = ref.watch(settingsProvider);

    return MaterialApp.router(
      title: 'CurrencyAI',
      debugShowCheckedModeBanner: false,
      theme: AppTheme.lightTheme,
      darkTheme: AppTheme.darkTheme,
      themeMode: settings.themeMode,
      locale: Locale(settings.language),
      supportedLocales: const [Locale('en'), Locale('hi'), Locale('bn')],
      localizationsDelegates: GlobalMaterialLocalizations.delegates,
      routerConfig: appRouter,
      builder: (context, child) => Stack(
        fit: StackFit.expand,
        clipBehavior: Clip.none,
        children: [
          if (child != null) Positioned.fill(child: child),
          if (ref.watch(authProvider).isAuthenticated)
            const Positioned(
              right: 18,
              bottom: 94,
              child: HeroMode(enabled: false, child: VoiceAssistantButton()),
            ),
        ],
      ),
    );
  }
}
