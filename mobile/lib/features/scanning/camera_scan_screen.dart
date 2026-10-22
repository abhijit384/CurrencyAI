import '../../core/localization/app_strings.dart';

import 'dart:async';

import 'package:camera/camera.dart';
import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../../core/services/haptics_service.dart';
import '../../core/services/voice_service.dart';
import '../../core/theme/app_colors.dart';
import '../../core/widgets/voice_assistant_button.dart';
import '../../services/image/scan_file_importer.dart';

class CameraScanScreen extends StatefulWidget {
  const CameraScanScreen({super.key});

  @override
  State<CameraScanScreen> createState() => _CameraScanScreenState();
}

class _CameraScanScreenState extends State<CameraScanScreen>
    with WidgetsBindingObserver {
  CameraController? _cameraController;
  List<CameraDescription> _cameras = [];
  bool _isCameraInitialized = false;
  bool _isTorchOn = false;
  bool _isCapturing = false;
  String? _errorMessage;

  // Hands-free countdown
  bool _isCountingDown = false;
  int _countdownSeconds = 5;
  Timer? _countdownTimer;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    cameraVoiceCommand.addListener(_onVoiceCommand);
    _initializeCamera();
    VoiceService.instance.speak(
      'Currency scanner ready. Hold one currency note in front of the rear camera. Choose Capture note or Hands-free countdown.',
    );
  }

  Future<void> _initializeCamera() async {
    try {
      _cameras = await availableCameras();
      if (_cameras.isEmpty) {
        setState(() {
          _errorMessage = 'No camera available on this device.';
        });
        VoiceService.instance.speak(_errorMessage!);
        return;
      }

      // Find back camera
      final backCamera = _cameras.firstWhere(
        (c) => c.lensDirection == CameraLensDirection.back,
        orElse: () => _cameras.first,
      );

      _cameraController = CameraController(
        backCamera,
        ResolutionPreset.high,
        enableAudio: false,
        imageFormatGroup: ImageFormatGroup.jpeg,
      );

      await _cameraController!.initialize();
      if (!mounted) return;

      setState(() {
        _isCameraInitialized = true;
      });
    } catch (e) {
      debugPrint('[CameraScanScreen] Camera error: $e');
      setState(() {
        _errorMessage = 'Camera permission required or camera in use.';
      });
      VoiceService.instance.speak('Camera access is needed to scan currency.');
    }
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (_cameraController == null || !_cameraController!.value.isInitialized) {
      return;
    }
    if (state == AppLifecycleState.inactive) {
      _cameraController?.dispose();
    } else if (state == AppLifecycleState.resumed) {
      _initializeCamera();
    }
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    cameraVoiceCommand.removeListener(_onVoiceCommand);
    _countdownTimer?.cancel();
    _cameraController?.dispose();
    super.dispose();
  }

  Future<void> _toggleTorch() async {
    if (_cameraController == null || !_isCameraInitialized) return;
    try {
      _isTorchOn = !_isTorchOn;
      await _cameraController!.setFlashMode(
        _isTorchOn ? FlashMode.torch : FlashMode.off,
      );
      setState(() {});
      HapticsService.light();
      VoiceService.instance.speak(
        _isTorchOn ? 'Flashlight on' : 'Flashlight off',
      );
    } catch (_) {}
  }

  void _startHandsFreeCountdown() {
    if (_isCountingDown || _isCapturing) return;

    setState(() {
      _isCountingDown = true;
      _countdownSeconds = 5;
    });

    HapticsService.medium();
    VoiceService.instance.speak('Hold steady. Capture in five seconds.');

    _countdownTimer?.cancel();
    _countdownTimer = Timer.periodic(const Duration(seconds: 1), (timer) {
      if (_countdownSeconds > 1) {
        setState(() {
          _countdownSeconds--;
        });
        VoiceService.instance.speak('$_countdownSeconds', interrupt: false);
      } else {
        timer.cancel();
        setState(() {
          _isCountingDown = false;
        });
        _captureNote();
      }
    });
  }

  void _cancelHandsFreeCountdown() {
    _countdownTimer?.cancel();
    setState(() {
      _isCountingDown = false;
      _countdownSeconds = 5;
    });
    HapticsService.light();
    VoiceService.instance.speak('Countdown cancelled.');
  }

  void _onVoiceCommand() {
    final command = cameraVoiceCommand.value;
    if (command == null || !mounted) return;
    cameraVoiceCommand.value = null;
    switch (command) {
      case 'capture':
        unawaited(_captureNote());
        break;
      case 'flash_on':
        if (!_isTorchOn) unawaited(_toggleTorch());
        break;
      case 'flash_off':
        if (_isTorchOn) unawaited(_toggleTorch());
        break;
      case 'countdown':
        _startHandsFreeCountdown();
        break;
    }
  }

  Future<void> _pickImageOrPdf() async {
    if (_isCapturing) return;
    try {
      final path = await ScanFileImporter.pickAndPrepare();
      if (path == null || !mounted) return;
      VoiceService.instance.speak('Image selected. Analyzing the note.');
      context.push('/scan/result', extra: {'imagePath': path});
    } on ScanImportException catch (error) {
      if (!mounted) return;
      VoiceService.instance.speak(error.message);
      ScaffoldMessenger.of(context)
          .showSnackBar(SnackBar(content: Text(error.message)));
    } catch (_) {
      if (!mounted) return;
      const message =
          'The selected file could not be opened. Choose an image or one-page PDF under 12 megabytes.';
      VoiceService.instance.speak(message);
      ScaffoldMessenger.of(context)
          .showSnackBar(const SnackBar(content: Text(message)));
    }
  }

  Future<void> _captureNote() async {
    if (_cameraController == null || !_isCameraInitialized || _isCapturing)
      return;

    setState(() {
      _isCapturing = true;
    });

    HapticsService.heavy();
    VoiceService.instance.speak('Capturing note. Analyzing now.');

    try {
      final xFile = await _cameraController!.takePicture();
      if (!mounted) return;

      // Navigate to results screen with captured image path
      context.push('/scan/result', extra: {'imagePath': xFile.path});
    } catch (e) {
      debugPrint('[CameraScanScreen] Capture error: $e');
      VoiceService.instance.speak(
        'Failed to capture picture. Please try again.',
      );
    } finally {
      if (mounted) {
        setState(() {
          _isCapturing = false;
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_errorMessage != null) {
      return Scaffold(
        appBar: AppBar(title: Text(AppStrings.t('Camera Scanner'))),
        body: Center(
          child: Padding(
            padding: const EdgeInsets.all(28),
            child: Column(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                const Icon(
                  Icons.videocam_off_rounded,
                  size: 64,
                  color: AppColors.error,
                ),
                SizedBox(height: 18),
                Text(
                  _errorMessage!,
                  textAlign: TextAlign.center,
                  style: const TextStyle(
                    fontSize: 16,
                    fontWeight: FontWeight.w600,
                  ),
                ),
                SizedBox(height: 24),
                ElevatedButton.icon(
                  onPressed: _initializeCamera,
                  icon: const Icon(Icons.refresh_rounded),
                  label: Text(AppStrings.t('Retry Permission')),
                ),
              ],
            ),
          ),
        ),
      );
    }

    if (!_isCameraInitialized || _cameraController == null) {
      return Scaffold(
        backgroundColor: Colors.black,
        body: Center(
          child: CircularProgressIndicator(color: AppColors.primaryLight),
        ),
      );
    }

    return Scaffold(
      backgroundColor: Colors.black,
      body: Stack(
        fit: StackFit.expand,
        children: [
          // Camera Preview
          CameraPreview(_cameraController!),

          // Viewfinder Guide Overlay
          Center(
            child: Container(
              width: MediaQuery.of(context).size.width * 0.88,
              height:
                  MediaQuery.of(context).size.width *
                  0.88 *
                  0.55, // Note aspect ratio
              decoration: BoxDecoration(
                borderRadius: BorderRadius.circular(20),
                border: Border.all(
                  color: _isCountingDown
                      ? AppColors.accent
                      : Colors.white.withOpacity(0.8),
                  width: 2.5,
                ),
              ),
              child: Stack(
                children: [
                  // Corner accent marks
                  ..._buildGuideCorners(),
                  if (_isCountingDown)
                    Center(
                      child: GestureDetector(
                        onTap: _cancelHandsFreeCountdown,
                        child: Container(
                          width: 86,
                          height: 86,
                          decoration: BoxDecoration(
                            color: Colors.black87,
                            shape: BoxShape.circle,
                            border: Border.all(
                              color: AppColors.accent,
                              width: 2.5,
                            ),
                          ),
                          child: Column(
                            mainAxisAlignment: MainAxisAlignment.center,
                            children: [
                              Text(
                                '$_countdownSeconds',
                                style: const TextStyle(
                                  fontSize: 36,
                                  fontWeight: FontWeight.w800,
                                  color: AppColors.accent,
                                  height: 1.0,
                                ),
                              ),
                              SizedBox(height: 2),
                              Text(
                                AppStrings.t('Tap to cancel'),
                                style: TextStyle(
                                  fontSize: 9,
                                  color: Colors.white70,
                                  fontWeight: FontWeight.w500,
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                    ),
                ],
              ),
            ),
          ),

          // Top Header Controls
          SafeArea(
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
              child: Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  IconButton(
                    onPressed: () {
                      _countdownTimer?.cancel();
                      context.pop();
                    },
                    icon: const Icon(
                      Icons.arrow_back_ios_new_rounded,
                      color: Colors.white,
                    ),
                    tooltip: AppStrings.t('Back to home'),
                  ),
                  Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 14,
                      vertical: 6,
                    ),
                    decoration: BoxDecoration(
                      color: Colors.black45,
                      borderRadius: BorderRadius.circular(20),
                    ),
                    child: Text(
                      AppStrings.t('Hold note horizontal'),
                      style: TextStyle(
                        color: Colors.white,
                        fontSize: 13,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ),
                  IconButton(
                    onPressed: _toggleTorch,
                    icon: Icon(
                      _isTorchOn
                          ? Icons.flash_on_rounded
                          : Icons.flash_off_rounded,
                      color: _isTorchOn ? AppColors.accent : Colors.white,
                    ),
                    tooltip: _isTorchOn
                        ? 'Turn flashlight off'
                        : 'Turn flashlight on',
                  ),
                ],
              ),
            ),
          ),

          // Bottom Controls
          Positioned(
            bottom: 32,
            left: 0,
            right: 0,
            child: SafeArea(
              child: Column(
                children: [
                  TextButton.icon(
                    onPressed: _isCapturing || _isCountingDown
                        ? null
                        : _pickImageOrPdf,
                    icon: const Icon(
                      Icons.upload_file_rounded,
                      color: Colors.white,
                    ),
                    label: Text(
                      AppStrings.t('Choose image or one-page PDF'),
                      style: TextStyle(color: Colors.white),
                    ),
                  ),
                  // Hands-Free Trigger Button
                  Container(
                    margin: const EdgeInsets.only(bottom: 18),
                    child: ElevatedButton.icon(
                      onPressed: _isCapturing
                          ? null
                          : (_isCountingDown
                                ? _cancelHandsFreeCountdown
                                : _startHandsFreeCountdown),
                      style: ElevatedButton.styleFrom(
                        backgroundColor: _isCountingDown
                            ? Colors.red.withOpacity(0.3)
                            : Colors.black54,
                        foregroundColor: Colors.white,
                        padding: const EdgeInsets.symmetric(
                          horizontal: 18,
                          vertical: 10,
                        ),
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(20),
                          side: BorderSide(
                            color: _isCountingDown
                                ? Colors.redAccent
                                : Colors.white30,
                          ),
                        ),
                      ),
                      icon: Icon(
                        _isCountingDown
                            ? Icons.close_rounded
                            : Icons.timer_outlined,
                        size: 18,
                        color: _isCountingDown
                            ? Colors.redAccent
                            : Colors.white,
                      ),
                      label: Text(
                        _isCountingDown
                            ? 'Cancel Countdown ($_countdownSeconds s)'
                            : '5s Hands-Free Countdown',
                        style: const TextStyle(
                          fontSize: 13,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                    ),
                  ),

                  // Big Shutter Button
                  Semantics(
                    button: true,
                    label: AppStrings.t('Capture banknote now'),
                    child: GestureDetector(
                      onTap: _isCapturing || _isCountingDown
                          ? null
                          : _captureNote,
                      child: Container(
                        width: 78,
                        height: 78,
                        decoration: BoxDecoration(
                          shape: BoxShape.circle,
                          border: Border.all(color: Colors.white, width: 4),
                        ),
                        padding: const EdgeInsets.all(6),
                        child: Container(
                          decoration: BoxDecoration(
                            gradient: AppColors.primaryGradient,
                            shape: BoxShape.circle,
                          ),
                          child: Center(
                            child: _isCapturing
                                ? SizedBox(
                                    width: 28,
                                    height: 28,
                                    child: CircularProgressIndicator(
                                      color: Colors.white,
                                      strokeWidth: 3,
                                    ),
                                  )
                                : const Icon(
                                    Icons.camera_alt_rounded,
                                    color: Colors.white,
                                    size: 32,
                                  ),
                          ),
                        ),
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }

  List<Widget> _buildGuideCorners() {
    return [
      Positioned(
        top: -3,
        left: -3,
        child: Container(
          width: 22,
          height: 22,
          decoration: const BoxDecoration(
            border: Border(
              top: BorderSide(color: AppColors.accent, width: 4),
              left: BorderSide(color: AppColors.accent, width: 4),
            ),
          ),
        ),
      ),
      Positioned(
        top: -3,
        right: -3,
        child: Container(
          width: 22,
          height: 22,
          decoration: const BoxDecoration(
            border: Border(
              top: BorderSide(color: AppColors.accent, width: 4),
              right: BorderSide(color: AppColors.accent, width: 4),
            ),
          ),
        ),
      ),
      Positioned(
        bottom: -3,
        left: -3,
        child: Container(
          width: 22,
          height: 22,
          decoration: const BoxDecoration(
            border: Border(
              bottom: BorderSide(color: AppColors.accent, width: 4),
              left: BorderSide(color: AppColors.accent, width: 4),
            ),
          ),
        ),
      ),
      Positioned(
        bottom: -3,
        right: -3,
        child: Container(
          width: 22,
          height: 22,
          decoration: const BoxDecoration(
            border: Border(
              bottom: BorderSide(color: AppColors.accent, width: 4),
              right: BorderSide(color: AppColors.accent, width: 4),
            ),
          ),
        ),
      ),
    ];
  }
}
