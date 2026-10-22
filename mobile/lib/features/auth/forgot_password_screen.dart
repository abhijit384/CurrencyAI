import '../../core/localization/app_strings.dart';

import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../../core/services/api_client.dart';
import '../../core/services/haptics_service.dart';
import '../../core/services/voice_service.dart';
import '../../core/theme/app_colors.dart';
import '../../core/widgets/custom_text_field.dart';
import '../../core/widgets/primary_button.dart';

class ForgotPasswordScreen extends StatefulWidget {
  const ForgotPasswordScreen({super.key});

  @override
  State<ForgotPasswordScreen> createState() => _ForgotPasswordScreenState();
}

class _ForgotPasswordScreenState extends State<ForgotPasswordScreen> {
  final _emailController = TextEditingController();
  final _otpController = TextEditingController();

  bool _isLoading = false;
  bool _codeSent = false;
  String? _challengeId;
  String? _errorMessage;

  @override
  void initState() {
    super.initState();
    VoiceService.instance.speak(
      'Forgot password. Enter your registered email address to receive a recovery code.',
    );
  }

  @override
  void dispose() {
    _emailController.dispose();
    _otpController.dispose();
    super.dispose();
  }

  Future<void> _handleRequestOtp() async {
    final email = _emailController.text.trim();
    if (email.isEmpty ||
        !RegExp(r'^[\w-\.]+@([\w-]+\.)+[\w-]{2,4}$').hasMatch(email)) {
      HapticsService.errorPattern();
      setState(() {
        _errorMessage = 'Please enter a valid email address.';
      });
      return;
    }

    setState(() {
      _isLoading = true;
      _errorMessage = null;
    });

    try {
      final challenge = await ApiClient.instance.forgotPassword(email);
      HapticsService.light();
      setState(() {
        _codeSent = true;
        _challengeId = challenge.challengeId;
      });
      VoiceService.instance.speak(
        'Recovery code sent. Enter the six-digit code.',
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
        _errorMessage = 'Failed to request password reset.';
      });
    } finally {
      if (mounted) setState(() => _isLoading = false);
    }
  }

  Future<void> _handleVerifyResetCode() async {
    final code = _otpController.text.trim();
    if (code.length != 6) {
      HapticsService.errorPattern();
      setState(() {
        _errorMessage = 'Enter the 6-digit code received in your email.';
      });
      return;
    }

    setState(() {
      _isLoading = true;
      _errorMessage = null;
    });

    try {
      final resetToken = await ApiClient.instance.verifyPasswordOtp(
        challengeId: _challengeId!,
        code: code,
      );
      HapticsService.successPattern();
      if (!mounted) return;
      context.push('/reset-password', extra: {'resetToken': resetToken});
    } on ApiException catch (e) {
      HapticsService.errorPattern();
      setState(() {
        _errorMessage = e.message;
      });
      VoiceService.instance.speak(e.message);
    } catch (_) {
      HapticsService.errorPattern();
      setState(() {
        _errorMessage = 'Failed to verify reset code.';
      });
    } finally {
      if (mounted) setState(() => _isLoading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;

    return Scaffold(
      appBar: AppBar(title: Text(AppStrings.t('Reset Password'))),
      body: SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 16),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                _codeSent ? 'Enter Recovery Code' : 'Forgot Password?',
                style: TextStyle(
                  fontSize: 28,
                  fontWeight: FontWeight.w800,
                  letterSpacing: -0.5,
                  color: isDark
                      ? AppColors.textPrimaryDark
                      : AppColors.textPrimaryLight,
                ),
              ),
              SizedBox(height: 8),
              Text(
                _codeSent
                    ? 'Enter the 6-digit code sent to your email to verify your identity.'
                    : 'Enter the email address associated with your account, and we will send you a verification code.',
                style: TextStyle(
                  fontSize: 14,
                  height: 1.5,
                  color: isDark
                      ? AppColors.textSecondaryDark
                      : AppColors.textSecondaryLight,
                ),
              ),
              SizedBox(height: 28),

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
                SizedBox(height: 20),
              ],

              if (!_codeSent) ...[
                CustomTextField(
                  controller: _emailController,
                  label: AppStrings.t('Registered Email'),
                  hint: AppStrings.t('name@example.com'),
                  prefixIcon: Icons.email_outlined,
                  keyboardType: TextInputType.emailAddress,
                ),
                SizedBox(height: 28),
                PrimaryButton(
                  text: AppStrings.t('Send Reset Code'),
                  isLoading: _isLoading,
                  onPressed: _handleRequestOtp,
                  icon: Icons.send_rounded,
                ),
              ] else ...[
                CustomTextField(
                  controller: _otpController,
                  label: AppStrings.t('6-Digit Reset Code'),
                  hint: AppStrings.t('123456'),
                  prefixIcon: Icons.pin_outlined,
                  keyboardType: TextInputType.number,
                ),
                SizedBox(height: 28),
                PrimaryButton(
                  text: AppStrings.t('Verify Code'),
                  isLoading: _isLoading,
                  onPressed: _handleVerifyResetCode,
                  icon: Icons.check_circle_outline_rounded,
                ),
                SizedBox(height: 16),
                Center(
                  child: TextButton(
                    onPressed: () {
                      setState(() {
                        _codeSent = false;
                        _errorMessage = null;
                      });
                    },
                    child: Text(AppStrings.t('Change email address')),
                  ),
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }
}
