import '../../core/localization/app_strings.dart';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/profile_validation.dart';
import '../../core/services/voice_service.dart';
import '../../core/theme/app_colors.dart';
import '../../core/widgets/primary_button.dart';
import 'auth_notifier.dart';

class ProfileCompletionScreen extends ConsumerStatefulWidget {
  const ProfileCompletionScreen({super.key});

  @override
  ConsumerState<ProfileCompletionScreen> createState() =>
      _ProfileCompletionScreenState();
}

class _ProfileCompletionScreenState
    extends ConsumerState<ProfileCompletionScreen> {
  final _formKey = GlobalKey<FormState>();
  final _phone = TextEditingController();
  final _dob = TextEditingController();
  bool _saving = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    final user = ref.read(authProvider).user;
    _phone.text = user?.phoneNumber ?? '';
    _dob.text = user?.dateOfBirth ?? '';
    VoiceService.instance.speak(
      'Complete your required profile details before using CurrencyAI. Enter your Indian mobile number and date of birth.',
    );
  }

  @override
  void dispose() {
    _phone.dispose();
    _dob.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    if (!_formKey.currentState!.validate()) return;
    final user = ref.read(authProvider).user;
    if (user == null) {
      context.go('/welcome');
      return;
    }
    setState(() {
      _saving = true;
      _error = null;
    });
    try {
      await ref
          .read(authProvider.notifier)
          .updateProfile(
            name: user.name,
            phoneNumber: ProfileValidation.normalizeIndianPhone(_phone.text)!,
            dateOfBirth: _dob.text.trim(),
          );
      VoiceService.instance.speak(
        'Profile details saved. CurrencyAI is ready.',
      );
      if (mounted) context.go('/home');
    } catch (error) {
      final message = error.toString();
      setState(
        () => _error = message.contains('PHONE_IN_USE')
            ? 'This mobile number is already linked to another account.'
            : 'Your details could not be saved. Please check your connection and try again.',
      );
      VoiceService.instance.speak(_error!);
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) => PopScope(
    canPop: false,
    child: Scaffold(
      appBar: AppBar(
        automaticallyImplyLeading: false,
        title: Text(AppStrings.t('Complete your profile')),
      ),
      body: SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(24),
          child: Form(
            key: _formKey,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                const Icon(
                  Icons.verified_user_outlined,
                  size: 56,
                  color: AppColors.primary,
                ),
                SizedBox(height: 16),
                Text(
                  AppStrings.t('A couple of details are required'),
                  textAlign: TextAlign.center,
                  style: TextStyle(fontSize: 24, fontWeight: FontWeight.w800),
                ),
                SizedBox(height: 10),
                Text(
                  AppStrings.t(
                    'Add your Indian mobile number and date of birth to continue. No phone OTP will be sent.',
                  ),
                  textAlign: TextAlign.center,
                ),
                SizedBox(height: 24),
                TextFormField(
                  controller: _phone,
                  keyboardType: TextInputType.phone,
                  decoration: InputDecoration(
                    labelText: AppStrings.t('Indian mobile number'),
                    hintText: AppStrings.t('+91 98765 43210'),
                  ),
                  validator: (value) =>
                      ProfileValidation.normalizeIndianPhone(value ?? '') ==
                          null
                      ? 'Enter a valid Indian mobile number.'
                      : null,
                ),
                SizedBox(height: 16),
                TextFormField(
                  controller: _dob,
                  keyboardType: TextInputType.datetime,
                  decoration: InputDecoration(
                    labelText: AppStrings.t('Date of birth (YYYY-MM-DD)'),
                    hintText: AppStrings.t('1995-08-15'),
                  ),
                  validator: (value) =>
                      ProfileValidation.isValidDateOfBirth(value ?? '')
                      ? null
                      : 'Enter a valid past date in YYYY-MM-DD format.',
                ),
                if (_error != null) ...[
                  SizedBox(height: 12),
                  Text(
                    _error!,
                    style: const TextStyle(color: AppColors.error),
                    textAlign: TextAlign.center,
                  ),
                ],
                SizedBox(height: 24),
                PrimaryButton(
                  text: AppStrings.t('Save and continue'),
                  isLoading: _saving,
                  onPressed: _save,
                  icon: Icons.check_circle_outline_rounded,
                ),
              ],
            ),
          ),
        ),
      ),
    ),
  );
}
