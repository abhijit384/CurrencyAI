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

class LoginScreen extends StatefulWidget {
  const LoginScreen({super.key});

  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
  final _formKey = GlobalKey<FormState>();
  final _emailController = TextEditingController();
  final _passwordController = TextEditingController();
  final _phoneController = TextEditingController();
  final _dobController = TextEditingController();

  bool _isLoading = false;
  bool _requiresProfileDetails = false;
  String? _errorMessage;

  @override
  void initState() {
    super.initState();
    VoiceService.instance.speak(
      'Log in. Enter your email address and password.',
    );
  }

  @override
  void dispose() {
    _emailController.dispose();
    _passwordController.dispose();
    _phoneController.dispose();
    _dobController.dispose();
    super.dispose();
  }

  Future<void> _handleLogin() async {
    if (!_formKey.currentState!.validate()) {
      HapticsService.errorPattern();
      return;
    }

    setState(() {
      _isLoading = true;
      _errorMessage = null;
    });

    try {
      final challenge = await ApiClient.instance.login(
        email: _emailController.text.trim(),
        password: _passwordController.text,
        phoneNumber: _requiresProfileDetails
            ? ProfileValidation.normalizeIndianPhone(_phoneController.text)
            : null,
        dateOfBirth: _requiresProfileDetails
            ? _dobController.text.trim()
            : null,
      );

      HapticsService.light();
      if (!mounted) return;

      context.push(
        '/otp',
        extra: {
          'purpose': 'login',
          'challengeId': challenge.challengeId,
          'emailHint': challenge.emailHint,
          'expiresInSeconds': challenge.expiresInSeconds,
        },
      );
    } on ApiException catch (e) {
      HapticsService.errorPattern();
      if (e.code == 'PROFILE_DETAILS_REQUIRED') {
        setState(() {
          _requiresProfileDetails = true;
          _errorMessage = 'Indian mobile number and date of birth required to complete login.';
        });
        VoiceService.instance.speak(_errorMessage!);
      } else {
        setState(() {
          _errorMessage = e.message;
        });
        VoiceService.instance.speak(e.message);
      }
    } catch (e) {
      HapticsService.errorPattern();
      setState(() {
        _errorMessage = 'An error occurred. Please try again.';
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
      appBar: AppBar(title: Text(AppStrings.t('Log In'))),
      body: SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 16),
          child: Form(
            key: _formKey,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  AppStrings.t('Welcome Back'),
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
                    'Sign in to access your scan history and personalized preferences.',
                  ),
                  style: TextStyle(
                    fontSize: 14,
                    color: isDark
                        ? AppColors.textSecondaryDark
                        : AppColors.textSecondaryLight,
                  ),
                ),
                SizedBox(height: 28),

                // Error Banner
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
                  SizedBox(height: 20),
                ],

                // Email
                CustomTextField(
                  controller: _emailController,
                  label: AppStrings.t('Email Address'),
                  hint: AppStrings.t('name@example.com'),
                  prefixIcon: Icons.email_outlined,
                  keyboardType: TextInputType.emailAddress,
                  validator: (value) {
                    if (value == null || value.trim().isEmpty) {
                      return 'Please enter your email.';
                    }
                    if (!RegExp(r'^[\w-\.]+@([\w-]+\.)+[\w-]{2,4}$')
                        .hasMatch(value.trim())) {
                      return 'Enter a valid email address.';
                    }
                    return null;
                  },
                ),
                SizedBox(height: 18),

                // Password
                CustomTextField(
                  controller: _passwordController,
                  label: AppStrings.t('Password'),
                  hint: AppStrings.t('••••••••'),
                  prefixIcon: Icons.lock_outline_rounded,
                  isPassword: true,
                  validator: (value) {
                    if (value == null || value.isEmpty) {
                      return 'Please enter your password.';
                    }
                    if (value.length < 8) {
                      return 'Password must be at least 8 characters.';
                    }
                    return null;
                  },
                ),
                SizedBox(height: 10),

                // Forgot Password Link
                Align(
                  alignment: Alignment.centerRight,
                  child: TextButton(
                    onPressed: () => context.push('/forgot-password'),
                    child: Text(
                      AppStrings.t('Forgot Password?'),
                      style: TextStyle(
                        fontSize: 14,
                        fontWeight: FontWeight.w600,
                        color: AppColors.primary,
                      ),
                    ),
                  ),
                ),

                // Conditional fields if server requires profile completion
                if (_requiresProfileDetails) ...[
                  SizedBox(height: 12),
                  CustomTextField(
                    controller: _phoneController,
                    label: AppStrings.t('Indian Mobile Number'),
                    hint: AppStrings.t('+919876543210'),
                    prefixIcon: Icons.phone_outlined,
                    keyboardType: TextInputType.phone,
                    validator: (val) {
                      if (val == null || val.trim().isEmpty)
                        return 'Mobile number required.';
                      return null;
                    },
                  ),
                  SizedBox(height: 18),
                  CustomTextField(
                    controller: _dobController,
                    label: AppStrings.t('Date of Birth (YYYY-MM-DD)'),
                    hint: AppStrings.t('1995-08-15'),
                    prefixIcon: Icons.calendar_today_outlined,
                    keyboardType: TextInputType.datetime,
                    validator: (val) {
                      if (val == null ||
                          !ProfileValidation.isValidDateOfBirth(val)) {
                        return 'Enter a valid past date in YYYY-MM-DD format.';
                      }
                      return null;
                    },
                  ),
                  SizedBox(height: 10),
                ],

                SizedBox(height: 24),
                // Login Button
                PrimaryButton(
                  text: AppStrings.t('Log In'),
                  isLoading: _isLoading,
                  onPressed: _handleLogin,
                  icon: Icons.login_rounded,
                ),

                SizedBox(height: 18),
                const SocialSignInButtons(),
                SizedBox(height: 24),
                // Signup redirect
                Row(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    Text(
                      AppStrings.t("Don't have an account?"),
                      style: TextStyle(
                        color: isDark
                            ? AppColors.textSecondaryDark
                            : AppColors.textSecondaryLight,
                      ),
                    ),
                    TextButton(
                      onPressed: () => context.pushReplacement('/signup'),
                      child: Text(
                        AppStrings.t('Sign Up'),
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
