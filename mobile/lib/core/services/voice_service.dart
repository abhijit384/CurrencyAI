import 'package:flutter/foundation.dart';
import 'package:flutter_tts/flutter_tts.dart';

import 'storage_service.dart';
import '../localization/app_strings.dart';

class VoiceService {
  static final VoiceService instance = VoiceService._();
  VoiceService._();

  final FlutterTts _tts = FlutterTts();
  bool _isSpeaking = false;
  bool _initialized = false;
  bool? _languageAvailable;
  int _requestGeneration = 0;
  Future<void> _queuedSpeech = Future<void>.value();

  Future<void> init() async {
    if (_initialized) return;
    try {
      _tts.setStartHandler(() {
        _isSpeaking = true;
      });
      _tts.setCompletionHandler(() {
        _isSpeaking = false;
      });
      _tts.setCancelHandler(() {
        _isSpeaking = false;
      });
      _tts.setErrorHandler((_) {
        _isSpeaking = false;
        debugPrint('[CurrencyAI Voice] TTS error');
      });

      // Make speak() complete only after the utterance finishes. This keeps
      // screen changes and microphone capture from cutting off spoken output.
      await _tts.awaitSpeakCompletion(true);
      await setLanguage(StorageService.instance.getAppLanguage());
      await _tts.setPitch(1.0);
      final rate = StorageService.instance.getSpeechRate();
      await _tts.setSpeechRate(rate);
      await _tts.setVolume(1.0);
      _initialized = true;
    } catch (e) {
      debugPrint('[CurrencyAI Voice] TTS initialization failed: $e');
    }
  }

  bool? get languageAvailable => _languageAvailable;

  Future<bool> setLanguage(String language) async {
    // Stop the previous utterance before changing the engine locale so queued
    // English prompts cannot continue after the user selects another language.
    await stop();
    final candidates = switch (language) {
      'hi' => const ['hi-IN', 'hi'],
      'bn' => const ['bn-IN', 'bn'],
      _ => const ['en-IN', 'en'],
    };
    for (final locale in candidates) {
      try {
        if (await _tts.isLanguageAvailable(locale) != true) continue;
        if (await _tts.setLanguage(locale) == 1) {
          _languageAvailable = true;
          debugPrint('[CurrencyAI Voice] selected speech locale applied');
          return true;
        }
      } catch (_) {
        // Try the language-only locale before reporting unavailable.
      }
    }
    _languageAvailable = false;
    debugPrint('[CurrencyAI Voice] selected speech locale unavailable');
    return false;
  }

  Future<void> setSpeechRate(double rate) async {
    try {
      await _tts.setSpeechRate(rate);
    } catch (_) {}
  }

  Future<void> speak(
    String text, {
    bool interrupt = true,
    bool force = false,
  }) async {
    if (!force && !StorageService.instance.isVoiceGuidanceEnabled()) return;
    text = AppStrings.t(text);
    if (text.trim().isEmpty) return;

    if (!interrupt) {
      final generation = _requestGeneration;
      final queued = _queuedSpeech.catchError((_) {}).then((_) async {
        if (generation != _requestGeneration) return;
        await _speakNow(text);
      });
      _queuedSpeech = queued;
      await queued;
      return;
    }

    final generation = ++_requestGeneration;
    try {
      await _tts.stop();
      if (generation != _requestGeneration) return;
      await _speakNow(text);
    } catch (e) {
      debugPrint('[CurrencyAI Voice] TTS playback failed: $e');
    }
  }

  Future<void> _speakNow(String text) async {
    try {
      await _tts.speak(text);
    } catch (e) {
      _isSpeaking = false;
      debugPrint('[CurrencyAI Voice] TTS playback failed: $e');
    }
  }

  Future<void> stop() async {
    _requestGeneration++;
    try {
      _isSpeaking = false;
      await _tts.stop();
    } catch (_) {}
  }

  bool get isSpeaking => _isSpeaking;
}
