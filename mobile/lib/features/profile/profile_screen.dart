import '../../core/localization/app_strings.dart';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/services/haptics_service.dart';
import '../../core/services/voice_service.dart';
import '../../core/theme/app_colors.dart';
import '../../core/profile_validation.dart';
import '../../core/widgets/custom_text_field.dart';
import '../../core/widgets/glass_card.dart';
import '../../core/widgets/primary_button.dart';
import '../auth/auth_notifier.dart';

class ProfileScreen extends ConsumerWidget {
  final bool embedded;

  const ProfileScreen({super.key, this.embedded = false});

  void _showEditProfileDialog(BuildContext context, WidgetRef ref) {
    final user = ref.read(authProvider).user;
    if (user == null) return;

    final nameController = TextEditingController(text: user.name);
    final phoneController = TextEditingController(text: user.phoneNumber ?? '');
    final dobController = TextEditingController(text: user.dateOfBirth ?? '');
    final formKey = GlobalKey<FormState>();

    showDialog(
      context: context,
      builder: (ctx) {
        bool isLoading = false;
        String? errorMsg;
        return StatefulBuilder(
          builder: (context, setState) {
            return AlertDialog(
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(20),
              ),
              title: Text(AppStrings.t('Update Profile')),
              content: SingleChildScrollView(
                child: Form(
                  key: formKey,
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      if (errorMsg != null)
                        Text(
                          errorMsg!,
                          style: const TextStyle(
                            color: AppColors.error,
                            fontSize: 12,
                          ),
                        ),
                      CustomTextField(
                        controller: nameController,
                        label: AppStrings.t('Full Name'),
                        validator: (v) => v == null || v.trim().length < 2
                            ? 'Enter a valid name.'
                            : null,
                      ),
                      SizedBox(height: 12),
                      CustomTextField(
                        controller: phoneController,
                        label: AppStrings.t('Mobile Number'),
                        keyboardType: TextInputType.phone,
                        validator: (v) =>
                            v == null ||
                                ProfileValidation.normalizeIndianPhone(v) ==
                                    null
                            ? 'Enter a valid Indian mobile number.'
                            : null,
                      ),
                      SizedBox(height: 12),
                      CustomTextField(
                        controller: dobController,
                        label: AppStrings.t('Date of Birth (YYYY-MM-DD)'),
                        validator: (v) =>
                            v == null ||
                                !ProfileValidation.isValidDateOfBirth(v)
                            ? 'Enter a valid past date in YYYY-MM-DD format.'
                            : null,
                      ),
                    ],
                  ),
                ),
              ),
              actions: [
                TextButton(
                  onPressed: () => Navigator.of(ctx).pop(),
                  child: Text(AppStrings.t('Cancel')),
                ),
                ElevatedButton(
                  onPressed: isLoading
                      ? null
                      : () async {
                          if (!formKey.currentState!.validate()) return;
                          setState(() => isLoading = true);
                          try {
                            await ref
                                .read(authProvider.notifier)
                                .updateProfile(
                                  name: nameController.text.trim(),
                                  phoneNumber:
                                      ProfileValidation.normalizeIndianPhone(
                                        phoneController.text,
                                      )!,
                                  dateOfBirth: dobController.text.trim(),
                                );
                            HapticsService.successPattern();
                            VoiceService.instance.speak(
                              'Profile updated successfully.',
                            );
                            if (ctx.mounted) Navigator.of(ctx).pop();
                          } catch (e) {
                            setState(() {
                              isLoading = false;
                              errorMsg = e.toString();
                            });
                          }
                        },
                  child: Text(AppStrings.t('Save')),
                ),
              ],
            );
          },
        );
      },
    );
  }

  void _showLogoutDialog(BuildContext context, WidgetRef ref) {
    showDialog(
      context: context,
      builder: (ctx) => AlertDialog(
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
        title: Text(AppStrings.t('Log Out')),
        content: Text(
          AppStrings.t('Are you sure you want to log out of CurrencyAI?'),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(ctx).pop(),
            child: Text(AppStrings.t('Cancel')),
          ),
          ElevatedButton(
            style: ElevatedButton.styleFrom(backgroundColor: AppColors.error),
            onPressed: () async {
              Navigator.of(ctx).pop();
              HapticsService.medium();
              await ref.read(authProvider.notifier).logout();
              VoiceService.instance.speak('You have been logged out.');
              if (context.mounted) context.go('/welcome');
            },
            child: Text(AppStrings.t('Log Out')),
          ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final user = ref.watch(authProvider).user;
    final isAuthenticated = ref.watch(authProvider).isAuthenticated;

    return Scaffold(
      appBar: AppBar(
        title: Text(AppStrings.t('My Profile')),
        automaticallyImplyLeading: !embedded,
      ),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 16),
          children: [
            // User Avatar Card
            Center(
              child: Column(
                children: [
                  Container(
                    width: 90,
                    height: 90,
                    decoration: BoxDecoration(
                      gradient: AppColors.primaryGradient,
                      shape: BoxShape.circle,
                      boxShadow: [
                        BoxShadow(
                          color: AppColors.primary.withOpacity(0.3),
                          blurRadius: 16,
                          offset: const Offset(0, 6),
                        ),
                      ],
                    ),
                    child: Center(
                      child: Text(
                        user != null && user.name.isNotEmpty
                            ? user.name[0].toUpperCase()
                            : 'G',
                        style: const TextStyle(
                          fontSize: 36,
                          fontWeight: FontWeight.w800,
                          color: Colors.white,
                        ),
                      ),
                    ),
                  ),
                  SizedBox(height: 14),
                  Text(
                    user?.name ?? 'CurrencyAI Account',
                    style: TextStyle(
                      fontSize: 22,
                      fontWeight: FontWeight.w800,
                      color: isDark
                          ? AppColors.textPrimaryDark
                          : AppColors.textPrimaryLight,
                    ),
                  ),
                  SizedBox(height: 4),
                  Text(
                    user?.email ?? 'Account details unavailable',
                    style: const TextStyle(
                      fontSize: 14,
                      color: AppColors.textMutedLight,
                    ),
                  ),
                ],
              ),
            ),
            SizedBox(height: 28),

            // User Details
            if (user != null) ...[
              GlassCard(
                child: Column(
                  children: [
                    _infoRow(
                      'Full Name',
                      user.name,
                      Icons.person_outline_rounded,
                    ),
                    const Divider(height: 24),
                    _infoRow('Email', user.email, Icons.email_outlined),
                    const Divider(height: 24),
                    _infoRow(
                      'Phone',
                      user.phoneNumber ?? 'Not set',
                      Icons.phone_outlined,
                    ),
                    const Divider(height: 24),
                    _infoRow(
                      'Date of Birth',
                      user.dateOfBirth ?? 'Not set',
                      Icons.cake_outlined,
                    ),
                  ],
                ),
              ),
              SizedBox(height: 20),
              PrimaryButton(
                text: AppStrings.t('Edit Profile Information'),
                isSecondary: true,
                onPressed: () => _showEditProfileDialog(context, ref),
                icon: Icons.edit_outlined,
              ),
            ],

            SizedBox(height: 24),

            PrimaryButton(
              text: AppStrings.t('Help & Support'),
              gradient: AppColors.violetGradient,
              icon: Icons.support_agent_rounded,
              onPressed: () => context.push('/support'),
            ),
            SizedBox(height: 14),

            // Logout Action
            if (isAuthenticated)
              PrimaryButton(
                text: AppStrings.t('Log Out of CurrencyAI'),
                isSecondary: true,
                onPressed: () => _showLogoutDialog(context, ref),
                icon: Icons.logout_rounded,
              ),

            SizedBox(height: 32),
          ],
        ),
      ),
    );
  }

  Widget _infoRow(String label, String value, IconData icon) {
    return Row(
      children: [
        Icon(icon, size: 20, color: AppColors.primary),
        SizedBox(width: 12),
        Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              label,
              style: const TextStyle(
                fontSize: 12,
                color: AppColors.textMutedLight,
              ),
            ),
            Text(
              value,
              style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w600),
            ),
          ],
        ),
      ],
    );
  }
}
