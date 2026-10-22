import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/services/storage_service.dart';
import '../../core/localization/app_strings.dart';
import '../../core/services/voice_service.dart';

class SettingsState {
  final ThemeMode themeMode;
  final bool voiceGuidance;
  final double speechRate;
  final bool haptics;
  final bool reducedMotion;
  final String language;
  final bool? voiceLanguageAvailable;

  const SettingsState({
    required this.themeMode,
    required this.voiceGuidance,
    required this.speechRate,
    required this.haptics,
    required this.reducedMotion,
    required this.language,
    this.voiceLanguageAvailable,
  });

  SettingsState copyWith({
    ThemeMode? themeMode,
    bool? voiceGuidance,
    double? speechRate,
    bool? haptics,
    bool? reducedMotion,
    String? language,
    bool? voiceLanguageAvailable,
  }) {
    return SettingsState(
      themeMode: themeMode ?? this.themeMode,
      voiceGuidance: voiceGuidance ?? this.voiceGuidance,
      speechRate: speechRate ?? this.speechRate,
      haptics: haptics ?? this.haptics,
      reducedMotion: reducedMotion ?? this.reducedMotion,
      language: language ?? this.language,
      voiceLanguageAvailable:
          voiceLanguageAvailable ?? this.voiceLanguageAvailable,
    );
  }
}

class SettingsNotifier extends StateNotifier<SettingsState> {
  SettingsNotifier()
    : super(
        SettingsState(
          themeMode: _parseThemeMode(StorageService.instance.getThemeMode()),
          voiceGuidance: StorageService.instance.isVoiceGuidanceEnabled(),
          speechRate: StorageService.instance.getSpeechRate(),
          haptics: StorageService.instance.isHapticsEnabled(),
          reducedMotion: StorageService.instance.isReducedMotionEnabled(),
          language: StorageService.instance.getAppLanguage(),
          voiceLanguageAvailable: VoiceService.instance.languageAvailable,
        ),
      ) {
    AppStrings.updateLanguage(state.language);
  }
  static ThemeMode _parseThemeMode(String mode) {
    switch (mode) {
      case 'light':
        return ThemeMode.light;
      case 'dark':
        return ThemeMode.dark;
      default:
        return ThemeMode.system;
    }
  }

  Future<void> setThemeMode(ThemeMode mode) async {
    state = state.copyWith(themeMode: mode);
    final str = mode == ThemeMode.light
        ? 'light'
        : mode == ThemeMode.dark
        ? 'dark'
        : 'system';
    await StorageService.instance.setThemeMode(str);
  }

  Future<void> toggleVoiceGuidance(bool enabled) async {
    state = state.copyWith(voiceGuidance: enabled);
    await StorageService.instance.setVoiceGuidanceEnabled(enabled);
    if (!enabled) {
      await VoiceService.instance.stop();
    } else {
      VoiceService.instance.speak('Voice guidance enabled.');
    }
  }

  Future<void> setSpeechRate(double rate) async {
    state = state.copyWith(speechRate: rate);
    await StorageService.instance.setSpeechRate(rate);
    await VoiceService.instance.setSpeechRate(rate);
  }

  Future<void> toggleHaptics(bool enabled) async {
    state = state.copyWith(haptics: enabled);
    await StorageService.instance.setHapticsEnabled(enabled);
  }

  Future<void> setLanguage(String language) async {
    if (!const {'en', 'hi', 'bn'}.contains(language)) return;
    AppStrings.updateLanguage(language);
    state = state.copyWith(language: language);
    await StorageService.instance.setAppLanguage(language);
    final available = await VoiceService.instance.setLanguage(language);
    state = state.copyWith(voiceLanguageAvailable: available);
    if (available) {
      final confirmation = switch (language) {
        'hi' => 'Language changed to Hindi.',
        'bn' => 'Language changed to Bengali.',
        _ => 'Language changed to English.',
      };
      await VoiceService.instance.speak(confirmation);
    }
  }

  Future<void> toggleReducedMotion(bool enabled) async {
    state = state.copyWith(reducedMotion: enabled);
    await StorageService.instance.setReducedMotionEnabled(enabled);
  }
}

final settingsProvider = StateNotifierProvider<SettingsNotifier, SettingsState>(
  (ref) {
    return SettingsNotifier();
  },
);
