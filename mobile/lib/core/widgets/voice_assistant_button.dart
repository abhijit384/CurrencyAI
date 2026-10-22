import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../app/router.dart';
import '../localization/app_strings.dart';
import '../services/speech_command_service.dart';
import '../services/voice_command_parser.dart';
import '../services/storage_service.dart';
import '../services/voice_service.dart';
import '../theme/app_colors.dart';
import '../../features/settings/settings_notifier.dart';

class VoiceAssistantButton extends ConsumerStatefulWidget {
  const VoiceAssistantButton({super.key});

  @override
  ConsumerState<VoiceAssistantButton> createState() =>
      _VoiceAssistantButtonState();
}

class _VoiceAssistantButtonState extends ConsumerState<VoiceAssistantButton> {
  bool _listening = false;
  bool _cancelRequested = false;
  int _listenGeneration = 0;
  StreamSubscription<String>? _subscription;

  @override
  void initState() {
    super.initState();
    _subscription = SpeechCommandService.instance.commands.listen(_dispatch);
  }

  @override
  void dispose() {
    _subscription?.cancel();
    super.dispose();
  }

  Future<void> _listen() async {
    if (_listening) return;
    final generation = ++_listenGeneration;
    _cancelRequested = false;
    setState(() => _listening = true);
    try {
      // Wait for the prompt to finish before opening the microphone so speech
      // recognition cannot mistake the app's own voice for the user's command.
      await VoiceService.instance.speak(
        'Listening now. Say a CurrencyAI command.',
      );
      if (!mounted || generation != _listenGeneration) return;
      final lang = StorageService.instance.getAppLanguage();
      final localeId = switch (lang) {
        'hi' => 'hi_IN',
        'bn' => 'bn_IN',
        _ => 'en_IN',
      };
      final heard = await SpeechCommandService.instance.listenForCommand(
        localeId: localeId,
      );
      if (mounted && !_cancelRequested && !heard) {
        await VoiceService.instance.speak(
          'I did not hear a command. Tap the microphone and try again.',
        );
      }
    } catch (_) {
      if (mounted && !_cancelRequested) {
        await VoiceService.instance.speak(
          'Microphone unavailable. Check microphone permission and try again.',
        );
      }
    } finally {
      if (mounted && generation == _listenGeneration) {
        setState(() => _listening = false);
      }
    }
  }

  Future<void> _stopListening() async {
    if (!_listening) return;
    _cancelRequested = true;
    _listenGeneration++;
    await VoiceService.instance.stop();
    await SpeechCommandService.instance.stop();
    if (mounted) setState(() => _listening = false);
  }

  void _dispatch(String words) {
    final command = VoiceCommand.parse(words);
    if (command.route != null) {
      final announcement = switch (command.route) {
        '/scan' => 'Opening currency scanner.',
        '/history' => 'Opening history.',
        '/profile' => 'Opening profile.',
        '/settings' => 'Opening settings.',
        '/support' => 'Opening support.',
        '/home' => 'Opening home.',
        _ => 'Opening home.',
      };
      VoiceService.instance.speak(announcement);
      appRouter.go(command.route!);
      return;
    }
    if (const {
      'capture',
      'flash_on',
      'flash_off',
      'countdown',
    }.contains(command.action)) {
      _dispatchCamera(command.action);
      return;
    }
    VoiceService.instance.speak(
      'I did not recognize that command. Try saying scan currency, open history, or help and support.',
    );
  }

  void _dispatchCamera(String command) {
    final routerState = GoRouter.of(context)
        .routerDelegate
        .currentConfiguration;
    final current = routerState.last.matchedLocation;
    if (current != '/scan') {
      VoiceService.instance.speak('Open the currency scanner first.');
      return;
    }
    // Camera screen listens to this route-scoped notifier.
    cameraVoiceCommand.value = command;
  }

  @override
  Widget build(BuildContext context) {
    ref.watch(settingsProvider.select((settings) => settings.language));
    return Semantics(
      button: true,
      label: AppStrings.t(
        _listening
            ? 'Stop listening for a voice command'
            : 'Speak a CurrencyAI command',
      ),
      child: FloatingActionButton.small(
        heroTag: 'currencyai-global-voice-assistant',
        onPressed: _listening ? _stopListening : _listen,
        backgroundColor: _listening ? AppColors.coral : AppColors.violet,
        foregroundColor: Colors.white,
        tooltip: AppStrings.t(_listening ? 'Stop listening' : 'Voice commands'),
        child: Icon(
          _listening ? Icons.mic_off_rounded : Icons.mic_none_rounded,
        ),
      ),
    );
  }
}

/// The camera route consumes imperative voice commands without global camera state.
final ValueNotifier<String?> cameraVoiceCommand = ValueNotifier<String?>(null);
