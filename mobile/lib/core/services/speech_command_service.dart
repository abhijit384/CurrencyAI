import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:speech_to_text/speech_recognition_result.dart';
import 'package:speech_to_text/speech_to_text.dart';

class SpeechCommandService {
  SpeechCommandService._();
  static final SpeechCommandService instance = SpeechCommandService._();

  final SpeechToText _speech = SpeechToText();
  final StreamController<String> _commands =
      StreamController<String>.broadcast();
  bool _initialized = false;
  bool _captureActive = false;
  bool _captureStarted = false;
  bool _captureListening = false;
  bool _listenRequestInProgress = false;
  Completer<String>? _activeCapture;
  Timer? _finalResultGraceTimer;
  String _latestWords = '';
  String _captureLocaleId = 'en_IN';
  ListenMode _captureMode = ListenMode.confirmation;

  static const _finalResultGrace = Duration(milliseconds: 1400);
  static const _silenceRestartDelay = Duration(milliseconds: 350);
  static const _captureLimit = Duration(seconds: 90);
  static const _listenWindow = Duration(seconds: 30);

  Stream<String> get commands => _commands.stream;
  bool get isListening => _speech.isListening;

  Future<bool> listenForCommand({String localeId = 'en_IN'}) async {
    if (_captureActive) return false;
    _captureActive = true;
    final resultCompleter = Completer<String>();
    _activeCapture = resultCompleter;
    _captureLocaleId = localeId;
    _captureMode = ListenMode.confirmation;
    _resetCaptureResult();
    try {
      if (!await _ensureInitialized()) {
        throw StateError('SPEECH_RECOGNITION_UNAVAILABLE');
      }
      if (_speech.isListening) await _speech.stop();
      await _startListening(resultCompleter);
      final finalWords = await resultCompleter.future.timeout(
        _captureLimit,
        onTimeout: () => _latestWords,
      );
      if (finalWords.isNotEmpty) _commands.add(finalWords);
      return finalWords.isNotEmpty;
    } finally {
      await _stopCapture();
    }
  }

  Future<String> transcribeOnce({String localeId = 'en_IN'}) async {
    if (_captureActive) throw StateError('SPEECH_CAPTURE_ALREADY_ACTIVE');
    _captureActive = true;
    final completer = Completer<String>();
    _activeCapture = completer;
    _captureLocaleId = localeId;
    _captureMode = ListenMode.dictation;
    _resetCaptureResult();
    try {
      if (!await _ensureInitialized()) {
        throw StateError('SPEECH_RECOGNITION_UNAVAILABLE');
      }
      if (_speech.isListening) await _speech.stop();
      await _startListening(completer);
      return await completer.future.timeout(
        _captureLimit,
        onTimeout: () => _latestWords,
      );
    } finally {
      await _stopCapture();
    }
  }

  Future<bool> _ensureInitialized() async {
    if (_initialized) return true;
    _initialized = await _speech.initialize(
      onStatus: (status) {
        final capture = _activeCapture;
        if (!_captureStarted || capture == null || capture.isCompleted) return;
        if (status == 'listening') {
          _captureListening = true;
          _finalResultGraceTimer?.cancel();
          return;
        }
        if (_captureListening &&
            (status == 'done' || status == 'notListening')) {
          _captureListening = false;
          if (_latestWords.trim().isEmpty) {
            // Android ends a recognition window after silence. Silence is not
            // a completed voice command: reopen the recognizer and keep
            // waiting until words arrive or the overall capture limit ends.
            _scheduleSilenceRestart(capture);
          } else {
            _completeAfterFinalGrace(capture);
          }
        }
      },
      onError: (error) {
        final capture = _activeCapture;
        if (capture == null || capture.isCompleted) return;
        if (_latestWords.trim().isNotEmpty) {
          _completeAfterFinalGrace(capture);
        } else if (!error.permanent) {
          // No-match and silence timeouts are recoverable. Do not tell the
          // user the command ended just because the recognizer paused.
          _captureListening = false;
          _scheduleSilenceRestart(capture);
        } else {
          debugPrint('[CurrencyAI Voice] speech-recognition unavailable');
          capture.completeError(StateError('SPEECH_RECOGNITION_FAILED'));
        }
      },
      debugLogging: false,
    );
    return _initialized;
  }

  Future<void> _startListening(Completer<String> capture) async {
    if (!identical(_activeCapture, capture) ||
        capture.isCompleted ||
        _listenRequestInProgress) {
      return;
    }
    _captureStarted = true;
    _listenRequestInProgress = true;
    try {
      await _speech.listen(
        listenOptions: SpeechListenOptions(
          localeId: _captureLocaleId,
          listenFor: _listenWindow,
          pauseFor: const Duration(seconds: 5),
          listenMode: _captureMode,
          partialResults: true,
        ),
        onResult: (result) => _handleResult(capture, result),
      );
    } finally {
      _listenRequestInProgress = false;
    }
  }

  void _completeAfterFinalGrace(Completer<String> capture) {
    // Android can report done before delivering its final recognition result.
    _finalResultGraceTimer?.cancel();
    _finalResultGraceTimer = Timer(_finalResultGrace, () {
      if (identical(_activeCapture, capture) && !capture.isCompleted) {
        capture.complete(_latestWords);
      }
    });
  }

  void _scheduleSilenceRestart(Completer<String> capture) {
    _finalResultGraceTimer?.cancel();
    _finalResultGraceTimer = Timer(_silenceRestartDelay, () async {
      if (!identical(_activeCapture, capture) ||
          capture.isCompleted ||
          _latestWords.trim().isNotEmpty) {
        return;
      }
      if (_listenRequestInProgress) {
        _scheduleSilenceRestart(capture);
        return;
      }
      try {
        await _startListening(capture);
      } catch (_) {
        if (identical(_activeCapture, capture) && !capture.isCompleted) {
          _scheduleSilenceRestart(capture);
        }
      }
    });
  }

  void _resetCaptureResult() {
    _finalResultGraceTimer?.cancel();
    _finalResultGraceTimer = null;
    _latestWords = '';
    _captureListening = false;
  }

  void _handleResult(
    Completer<String> capture,
    SpeechRecognitionResult result,
  ) {
    if (!identical(_activeCapture, capture) || capture.isCompleted) return;
    final words = result.recognizedWords.trim();
    if (words.isNotEmpty) _latestWords = words;
    if (result.finalResult) {
      _finalResultGraceTimer?.cancel();
      capture.complete(_latestWords);
    }
  }

  Future<void> _stopCapture() async {
    try {
      if (_speech.isListening) await _speech.stop();
    } catch (error) {
      debugPrint('[CurrencyAI Voice] speech-stop failed: $error');
    } finally {
      _finalResultGraceTimer?.cancel();
      _finalResultGraceTimer = null;
      _activeCapture = null;
      _captureStarted = false;
      _captureListening = false;
      _listenRequestInProgress = false;
      _latestWords = '';
      _captureActive = false;
    }
  }

  Future<void> stop() async {
    final capture = _activeCapture;
    if (capture != null && !capture.isCompleted) {
      capture.complete('');
    }
    await _stopCapture();
  }
}
