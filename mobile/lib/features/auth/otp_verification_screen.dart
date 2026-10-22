import '../../core/localization/app_strings.dart';

import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/services/api_client.dart';
import '../../core/services/haptics_service.dart';
import '../../core/services/voice_service.dart';
import '../../core/theme/app_colors.dart';
import '../../core/widgets/primary_button.dart';
import 'auth_notifier.dart';

class OtpVerificationScreen extends ConsumerStatefulWidget {
  final String purpose; // 'signup' or 'login'
  final String challengeId;
  final String emailHint;
  final int expiresInSeconds;

  const OtpVerificationScreen({
    super.key,
    required this.purpose,
    required this.challengeId,
    required this.emailHint,
    this.expiresInSeconds = 300,
  });

  @override
  ConsumerState<OtpVerificationScreen> createState() =>
      _OtpVerificationScreenState();
}

class _OtpVerificationScreenState extends ConsumerState<OtpVerificationScreen> {
  final List<TextEditingController> _controllers = List.generate(
    6,
    (_) => TextEditingController(),
  );
  final List<FocusNode> _focusNodes = List.generate(6, (_) => FocusNode());

  late String _currentChallengeId;
  bool _isLoading = false;
  bool _isResending = false;
  String? _errorMessage;
  int _secondsRemaining = 60;
  Timer? _timer;

  @override
  void initState() {
    super.initState();
    _currentChallengeId = widget.challengeId;
    _startCooldownTimer();
    VoiceService.instance.speak(
      'Verification code sent. Enter the six digit code sent to your email ${widget.emailHint}.',
    );
  }

  void _startCooldownTimer() {
    _timer?.cancel();
    setState(() {
      _secondsRemaining = 60;
    });
    _timer = Timer.periodic(const Duration(seconds: 1), (timer) {
      if (_secondsRemaining > 0) {
        setState(() {
          _secondsRemaining--;
        });
      } else {
        timer.cancel();
      }
    });
  }

  @override
  void dispose() {
    _timer?.cancel();
    for (final c in _controllers) {
      c.dispose();
    }
    for (final f in _focusNodes) {
      f.dispose();
    }
    super.dispose();
  }

  String get _otpCode => _controllers.map((c) => c.text).join();

  Future<void> _handleVerify() async {
    final code = _otpCode;
    if (code.length != 6) {
      HapticsService.errorPattern();
      setState(() {
        _errorMessage = 'Please enter all 6 digits.';
      });
      return;
    }

    setState(() {
      _isLoading = true;
      _errorMessage = null;
    });

    try {
      final res = widget.purpose == 'signup'
          ? await ApiClient.instance.verifySignupOtp(
              challengeId: _currentChallengeId,
              code: code,
            )
          : await ApiClient.instance.verifyLoginOtp(
              challengeId: _currentChallengeId,
              code: code,
            );

      HapticsService.successPattern();
      ref.read(authProvider.notifier).setUserAfterLogin(res.user);
      VoiceService.instance.speak(
        'Verification successful. Welcome to CurrencyAI.',
      );

      if (!mounted) return;
      final user = res.user;
      final needsProfile = !user.hasRequiredProfileDetails;
      context.go(needsProfile ? '/profile/complete' : '/home');
    } on ApiException catch (e) {
      HapticsService.errorPattern();
      setState(() {
        _errorMessage = e.message;
      });
      VoiceService.instance.speak(e.message);
    } catch (_) {
      HapticsService.errorPattern();
      setState(() {
        _errorMessage = 'Failed to verify code. Please try again.';
      });
    } finally {
      if (mounted) {
        setState(() {
          _isLoading = false;
        });
      }
    }
  }

  Future<void> _handleResend() async {
    if (_secondsRemaining > 0 || _isResending) return;

    setState(() {
      _isResending = true;
      _errorMessage = null;
    });

    try {
      final res = await ApiClient.instance.resendOtp(_currentChallengeId);
      _currentChallengeId = res.challengeId;
      _startCooldownTimer();
      HapticsService.light();
      VoiceService.instance.speak(
        'A new six-digit verification code has been sent.',
      );
    } on ApiException catch (e) {
      HapticsService.errorPattern();
      setState(() {
        _errorMessage = e.message;
      });
      VoiceService.instance.speak(e.message);
    } catch (_) {
      HapticsService.errorPattern();
      setState(() {
        _errorMessage = 'Unable to resend verification code right now.';
      });
    } finally {
      if (mounted) {
        setState(() {
          _isResending = false;
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;

    return Scaffold(
      appBar: AppBar(title: Text(AppStrings.t('Verify Code'))),
      body: SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 16),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                AppStrings.t('Enter Verification Code'),
                style: TextStyle(
                  fontSize: 26,
                  fontWeight: FontWeight.w800,
                  letterSpacing: -0.5,
                  color: isDark
                      ? AppColors.textPrimaryDark
                      : AppColors.textPrimaryLight,
                ),
              ),
              SizedBox(height: 8),
              Text(
                'We sent a 6-digit one-time code to ${widget.emailHint}. Enter it below to proceed.',
                style: TextStyle(
                  fontSize: 14,
                  height: 1.5,
                  color: isDark
                      ? AppColors.textSecondaryDark
                      : AppColors.textSecondaryLight,
                ),
              ),
              SizedBox(height: 32),

              // Error banner
              if (_errorMessage != null) ...[
                Container(
                  padding: const EdgeInsets.all(14),
                  decoration: BoxDecoration(
                    color: AppColors.errorLight,
                    borderRadius: BorderRadius.circular(14),
                    border: Border.all(color: AppColors.error.withOpacity(0.3)),
                  ),
                  child: Row(
                    children: [
                      const Icon(
                        Icons.error_outline_rounded,
                        color: AppColors.error,
                        size: 22,
                      ),
                      SizedBox(width: 10),
                      Expanded(
                        child: Text(
                          _errorMessage!,
                          style: const TextStyle(
                            color: AppColors.error,
                            fontSize: 13,
                            fontWeight: FontWeight.w500,
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
                SizedBox(height: 24),
              ],

              // 6 PIN Input Boxes
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: List.generate(6, (index) {
                  return SizedBox(
                    width: 48,
                    height: 58,
                    child: TextField(
                      controller: _controllers[index],
                      focusNode: _focusNodes[index],
                      keyboardType: TextInputType.number,
                      textAlign: TextAlign.center,
                      maxLength: 1,
                      style: TextStyle(
                        fontSize: 22,
                        fontWeight: FontWeight.w700,
                        color: isDark
                            ? AppColors.textPrimaryDark
                            : AppColors.textPrimaryLight,
                      ),
                      decoration: InputDecoration(
                        counterText: '',
                        contentPadding: EdgeInsets.zero,
                        fillColor: isDark
                            ? AppColors.surfaceDark
                            : Colors.white,
                        focusedBorder: OutlineInputBorder(
                          borderRadius: BorderRadius.circular(14),
                          borderSide: const BorderSide(
                            color: AppColors.primary,
                            width: 2,
                          ),
                        ),
                        enabledBorder: OutlineInputBorder(
                          borderRadius: BorderRadius.circular(14),
                          borderSide: BorderSide(
                            color: isDark
                                ? AppColors.cardBorderDark
                                : AppColors.cardBorderLight,
                          ),
                        ),
                      ),
                      onChanged: (val) {
                        if (val.isNotEmpty && index < 5) {
                          _focusNodes[index + 1].requestFocus();
                        } else if (val.isEmpty && index > 0) {
                          _focusNodes[index - 1].requestFocus();
                        }
                        if (_otpCode.length == 6) {
                          _handleVerify();
                        }
                      },
                    ),
                  );
                }),
              ),
              SizedBox(height: 36),

              // Verify Button
              PrimaryButton(
                text: AppStrings.t('Verify & Continue'),
                isLoading: _isLoading,
                onPressed: _handleVerify,
                icon: Icons.check_circle_outline_rounded,
              ),
              SizedBox(height: 24),

              // Resend Action
              Center(
                child: _secondsRemaining > 0
                    ? Text(
                        'Resend code in ${_secondsRemaining}s',
                        style: TextStyle(
                          fontSize: 14,
                          fontWeight: FontWeight.w500,
                          color: isDark
                              ? AppColors.textMutedDark
                              : AppColors.textMutedLight,
                        ),
                      )
                    : TextButton.icon(
                        onPressed: _isResending ? null : _handleResend,
                        icon: const Icon(Icons.refresh_rounded, size: 18),
                        label: Text(
                          _isResending ? 'Sending...' : 'Resend Code',
                          style: const TextStyle(
                            fontSize: 15,
                            fontWeight: FontWeight.w700,
                            color: AppColors.primary,
                          ),
                        ),
                      ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
