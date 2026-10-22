import '../../core/localization/app_strings.dart';

import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../../core/services/api_client.dart';
import '../../core/services/haptics_service.dart';
import '../../core/services/voice_service.dart';
import '../../core/profile_validation.dart';
import '../../core/theme/app_colors.dart';
import '../../core/widgets/custom_text_field.dart';
import '../../core/widgets/primary_button.dart';
import 'social_sign_in_buttons.dart';

class SignupScreen extends StatefulWidget {
  const SignupScreen({super.key});

  @override
  State<SignupScreen> createState() => _SignupScreenState();
}

class _SignupScreenState extends State<SignupScreen> {
  final _formKey = GlobalKey<FormState>();
  final _nameController = TextEditingController();
  final _emailController = TextEditingController();
  final _passwordController = TextEditingController();
  final _phoneController = TextEditingController();
  final _dobController = TextEditingController();

  bool _isLoading = false;
  String? _errorMessage;

  @override
  void initState() {
    super.initState();
    VoiceService.instance.speak(
      'Sign up. Enter your full name, email, password, Indian mobile number, and date of birth.',
    );
  }

  @override
  void dispose() {
    _nameController.dispose();
    _emailController.dispose();
    _passwordController.dispose();
    _phoneController.dispose();
    _dobController.dispose();
    super.dispose();
  }

  Future<void> _handleSignup() async {
    if (!_formKey.currentState!.validate()) {
      HapticsService.errorPattern();
      return;
    }

    setState(() {
      _isLoading = true;
      _errorMessage = null;
    });

    try {
      final challenge = await ApiClient.instance.signup(
        name: _nameController.text.trim(),
        email: _emailController.text.trim(),
        password: _passwordController.text,
        phoneNumber: ProfileValidation.normalizeIndianPhone(
          _phoneController.text,
        )!,
        dateOfBirth: _dobController.text.trim(),
      );

      HapticsService.light();
      if (!mounted) return;

      context.push(
        '/otp',
        extra: {
          'purpose': 'signup',
          'challengeId': challenge.challengeId,
          'emailHint': challenge.emailHint,
          'expiresInSeconds': challenge.expiresInSeconds,
        },
      );
    } on ApiException catch (e) {
      HapticsService.errorPattern();
      setState(() {
        _errorMessage = e.message;
      });
      VoiceService.instance.speak(e.message);
    } catch (e) {
      HapticsService.errorPattern();
      setState(() {
        _errorMessage = 'An error occurred during sign up.';
      });
    } finally {
      if (mounted) {
        setState(() {
          _isLoading = false;
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;

    return Scaffold(
      appBar: AppBar(title: Text(AppStrings.t('Create Account'))),
      body: SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 16),
          child: Form(
            key: _formKey,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  AppStrings.t('Join CurrencyAI'),
                  style: TextStyle(
                    fontSize: 28,
                    fontWeight: FontWeight.w800,
                    letterSpacing: -0.5,
                    color: isDark
                        ? AppColors.textPrimaryDark
                        : AppColors.textPrimaryLight,
                  ),
                ),
                SizedBox(height: 6),
                Text(
                  AppStrings.t(
                    'Set up your account to get real-time currency recognition and cloud scan history.',
                  ),
                  style: TextStyle(
                    fontSize: 14,
                    color: isDark
                        ? AppColors.textSecondaryDark
                        : AppColors.textSecondaryLight,
                  ),
                ),
                SizedBox(height: 24),

                // Error banner
                if (_errorMessage != null) ...[
                  Container(
                    padding: const EdgeInsets.all(14),
                    decoration: BoxDecoration(
                      color: AppColors.errorLight,
                      borderRadius: BorderRadius.circular(14),
                      border: Border.all(
                        color: AppColors.error.withOpacity(0.3),
                      ),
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
                  SizedBox(height: 18),
                ],

                // Full Name
                CustomTextField(
                  controller: _nameController,
                  label: AppStrings.t('Full Name'),
                  hint: AppStrings.t('Rahul Sharma'),
                  prefixIcon: Icons.person_outline_rounded,
                  validator: (val) {
                    if (val == null || val.trim().length < 2) {
                      return 'Enter at least 2 characters.';
                    }
                    return null;
                  },
                ),
                SizedBox(height: 16),

                // Email
                CustomTextField(
                  controller: _emailController,
                  label: AppStrings.t('Email Address'),
                  hint: AppStrings.t('rahul@example.com'),
                  prefixIcon: Icons.email_outlined,
                  keyboardType: TextInputType.emailAddress,
                  validator: (val) {
                    if (val == null ||
                        !RegExp(r'^[\w-\.]+@([\w-]+\.)+[\w-]{2,4}$')
                            .hasMatch(val.trim())) {
                      return 'Enter a valid email address.';
                    }
                    return null;
                  },
                ),
                SizedBox(height: 16),

                // Password
                CustomTextField(
                  controller: _passwordController,
                  label: AppStrings.t('Password'),
                  hint: AppStrings.t('At least 8 characters'),
                  prefixIcon: Icons.lock_outline_rounded,
                  isPassword: true,
                  validator: (val) {
                    if (val == null || val.length < 8) {
                      return 'Password must be at least 8 characters.';
                    }
                    return null;
                  },
                ),
                SizedBox(height: 16),

                // Mobile Number (Indian)
                CustomTextField(
                  controller: _phoneController,
                  label: AppStrings.t('Indian Mobile Number'),
                  hint: AppStrings.t('+919876543210'),
                  prefixIcon: Icons.phone_outlined,
                  keyboardType: TextInputType.phone,
                  helperText: AppStrings.t(
                    'Enter 10-digit number with or without +91',
                  ),
                  validator: (val) {
                    if (val == null || val.trim().isEmpty) {
                      return 'Mobile number is required.';
                    }
                    if (ProfileValidation.normalizeIndianPhone(val) == null) {
                      return 'Enter a valid Indian mobile number.';
                    }
                    return null;
                  },
                ),
                SizedBox(height: 16),

                // Date of Birth
                CustomTextField(
                  controller: _dobController,
                  label: AppStrings.t('Date of Birth (YYYY-MM-DD)'),
                  hint: AppStrings.t('1998-05-20'),
                  prefixIcon: Icons.calendar_today_outlined,
                  keyboardType: TextInputType.datetime,
                  helperText: AppStrings.t(
                    'Format: YYYY-MM-DD (e.g. 1998-05-20)',
                  ),
                  validator: (val) {
                    if (val == null ||
                        !ProfileValidation.isValidDateOfBirth(val)) {
                      return 'Enter a valid past date in YYYY-MM-DD format.';
                    }
                    return null;
                  },
                ),
                SizedBox(height: 28),

                // Sign Up Button
                PrimaryButton(
                  text: AppStrings.t('Create Account'),
                  isLoading: _isLoading,
                  onPressed: _handleSignup,
                  icon: Icons.person_add_alt_1_rounded,
                ),
                SizedBox(height: 18),
                const SocialSignInButtons(),
                SizedBox(height: 20),

                // Log In Redirect
                Row(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    Text(
                      AppStrings.t('Already have an account?'),
                      style: TextStyle(
                        color: isDark
                            ? AppColors.textSecondaryDark
                            : AppColors.textSecondaryLight,
                      ),
                    ),
                    TextButton(
                      onPressed: () => context.pushReplacement('/login'),
                      child: Text(
                        AppStrings.t('Log In'),
                        style: TextStyle(
                          fontWeight: FontWeight.w700,
                          color: AppColors.primary,
                        ),
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
