import '../../core/localization/app_strings.dart';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/services/haptics_service.dart';
import '../../core/services/voice_service.dart';
import '../../core/theme/app_colors.dart';
import '../../core/widgets/glass_card.dart';
import '../auth/auth_notifier.dart';
import 'account_deletion_action.dart';
import 'settings_notifier.dart';

class SettingsScreen extends ConsumerWidget {
  final bool embedded;

  const SettingsScreen({super.key, this.embedded = false});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final settings = ref.watch(settingsProvider);
    final notifier = ref.read(settingsProvider.notifier);
    final isAuthenticated = ref.watch(
      authProvider.select((auth) => auth.isAuthenticated),
    );

    return Scaffold(
      appBar: AppBar(
        title: Text(AppStrings.t('Settings & Accessibility')),
        automaticallyImplyLeading: !embedded,
      ),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 12),
          children: [
            _sectionHeader(AppStrings.t('Support'), isDark),
            GlassCard(
              padding: const EdgeInsets.all(6),
              child: ListTile(
                leading: Container(
                  padding: const EdgeInsets.all(10),
                  decoration: BoxDecoration(
                    gradient: AppColors.violetGradient,
                    borderRadius: BorderRadius.circular(14),
                  ),
                  child: const Icon(
                    Icons.support_agent_rounded,
                    color: Colors.white,
                  ),
                ),
                title: Text(
                  AppStrings.t('Help & Support'),
                  style: TextStyle(fontWeight: FontWeight.w700),
                ),
                subtitle: Text(
                  AppStrings.t(
                    'Chat with CurrencyAI or review a support ticket.',
                  ),
                ),
                trailing: const Icon(Icons.arrow_forward_ios_rounded, size: 16),
                onTap: () => context.push('/support'),
              ),
            ),
            if (isAuthenticated) ...[
              SizedBox(height: 24),
              _sectionHeader(AppStrings.t('Account'), isDark),
              GlassCard(
                padding: const EdgeInsets.all(6),
                child: ListTile(
                  leading: Container(
                    padding: const EdgeInsets.all(10),
                    decoration: BoxDecoration(
                      color: AppColors.error.withOpacity(0.12),
                      borderRadius: BorderRadius.circular(14),
                    ),
                    child: const Icon(
                      Icons.delete_forever_rounded,
                      color: AppColors.error,
                    ),
                  ),
                  title: Text(
                    AppStrings.t('Delete Account'),
                    style: TextStyle(
                      color: AppColors.error,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                  subtitle: Text(
                    AppStrings.t(
                      'Permanently delete your account after email verification.',
                    ),
                  ),
                  onTap: () => deleteCurrencyAiAccount(context, ref),
                ),
              ),
            ],
            SizedBox(height: 24),
            // Voice Guidance Section
            _sectionHeader(AppStrings.t('Voice & Accessibility'), isDark),
            GlassCard(
              padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
              child: Column(
                children: [
                  SwitchListTile(
                    title: Text(
                      AppStrings.t('Spoken Voice Guidance'),
                      style: TextStyle(
                        fontWeight: FontWeight.w600,
                        fontSize: 15,
                      ),
                    ),
                    subtitle: Text(
                      AppStrings.t(
                        'Narrates recognized denominations and camera hints aloud.',
                      ),
                      style: TextStyle(
                        fontSize: 12,
                        color: AppColors.textMutedLight,
                      ),
                    ),
                    value: settings.voiceGuidance,
                    activeColor: AppColors.primary,
                    contentPadding: EdgeInsets.zero,
                    onChanged: (val) {
                      HapticsService.light();
                      notifier.toggleVoiceGuidance(val);
                    },
                  ),
                  const Divider(height: 20),
                  Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        mainAxisAlignment: MainAxisAlignment.spaceBetween,
                        children: [
                          Text(
                            AppStrings.t('Speech Speed'),
                            style: TextStyle(
                              fontWeight: FontWeight.w600,
                              fontSize: 15,
                            ),
                          ),
                          Text(
                            '${(settings.speechRate * 2).toStringAsFixed(1)}x',
                            style: const TextStyle(
                              fontWeight: FontWeight.w700,
                              color: AppColors.primary,
                            ),
                          ),
                        ],
                      ),
                      Slider(
                        value: settings.speechRate,
                        min: 0.25,
                        max: 0.8,
                        divisions: 11,
                        activeColor: AppColors.primary,
                        onChanged: (val) {
                          notifier.setSpeechRate(val);
                        },
                        onChangeEnd: (val) {
                          VoiceService.instance.speak('Speech speed set.');
                        },
                      ),
                    ],
                  ),
                  const Divider(height: 20),
                  SwitchListTile(
                    title: Text(
                      AppStrings.t('Haptic Feedback'),
                      style: TextStyle(
                        fontWeight: FontWeight.w600,
                        fontSize: 15,
                      ),
                    ),
                    subtitle: Text(
                      AppStrings.t(
                        'Vibrates on scan capture, success, and errors.',
                      ),
                      style: TextStyle(
                        fontSize: 12,
                        color: AppColors.textMutedLight,
                      ),
                    ),
                    value: settings.haptics,
                    activeColor: AppColors.primary,
                    contentPadding: EdgeInsets.zero,
                    onChanged: (val) {
                      notifier.toggleHaptics(val);
                      if (val) HapticsService.medium();
                    },
                  ),
                  const Divider(height: 20),
                  SwitchListTile(
                    title: Text(
                      AppStrings.t('Reduced Motion'),
                      style: TextStyle(
                        fontWeight: FontWeight.w600,
                        fontSize: 15,
                      ),
                    ),
                    subtitle: Text(
                      AppStrings.t(
                        'Minimizes sliding and scaling screen animations.',
                      ),
                      style: TextStyle(
                        fontSize: 12,
                        color: AppColors.textMutedLight,
                      ),
                    ),
                    value: settings.reducedMotion,
                    activeColor: AppColors.primary,
                    contentPadding: EdgeInsets.zero,
                    onChanged: (val) {
                      HapticsService.light();
                      notifier.toggleReducedMotion(val);
                    },
                  ),
                ],
              ),
            ),
            SizedBox(height: 24),

            _sectionHeader(AppStrings.t('Language'), isDark),
            GlassCard(
              padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
              child: DropdownButtonFormField<String>(
                key: ValueKey('app-language-${settings.language}'),
                initialValue: settings.language,
                decoration: InputDecoration(
                  labelText: AppStrings.t('App and voice language'),
                  helperText:
                      settings.voiceLanguageAvailable == false &&
                          settings.language != 'en'
                      ? AppStrings.t(
                          'Hindi or Bengali speech data is unavailable on this device. Install the selected language in Android Text-to-speech settings.',
                        )
                      : settings.voiceLanguageAvailable == true &&
                            settings.language != 'en'
                      ? AppStrings.t('Speech language ready.')
                      : null,
                ),
                items: [
                  DropdownMenuItem(
                    value: 'en',
                    child: Text(AppStrings.t('English')),
                  ),
                  DropdownMenuItem(
                    value: 'hi',
                    child: Text(AppStrings.t('हिन्दी')),
                  ),
                  DropdownMenuItem(
                    value: 'bn',
                    child: Text(AppStrings.t('বাংলা')),
                  ),
                ],
                onChanged: (value) {
                  if (value != null) notifier.setLanguage(value);
                },
              ),
            ),
            SizedBox(height: 24),

            // Appearance Section
            _sectionHeader(AppStrings.t('Appearance'), isDark),
            GlassCard(
              padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
              child: Column(
                children: [
                  RadioListTile<ThemeMode>(
                    title: Text(AppStrings.t('System Default')),
                    value: ThemeMode.system,
                    groupValue: settings.themeMode,
                    activeColor: AppColors.primary,
                    contentPadding: EdgeInsets.zero,
                    onChanged: (mode) {
                      if (mode != null) notifier.setThemeMode(mode);
                    },
                  ),
                  RadioListTile<ThemeMode>(
                    title: Text(AppStrings.t('Light Theme')),
                    value: ThemeMode.light,
                    groupValue: settings.themeMode,
                    activeColor: AppColors.primary,
                    contentPadding: EdgeInsets.zero,
                    onChanged: (mode) {
                      if (mode != null) notifier.setThemeMode(mode);
                    },
                  ),
                  RadioListTile<ThemeMode>(
                    title: Text(AppStrings.t('Dark Theme')),
                    value: ThemeMode.dark,
                    groupValue: settings.themeMode,
                    activeColor: AppColors.primary,
                    contentPadding: EdgeInsets.zero,
                    onChanged: (mode) {
                      if (mode != null) notifier.setThemeMode(mode);
                    },
                  ),
                ],
              ),
            ),
            SizedBox(height: 24),
          ],
        ),
      ),
    );
  }

  Widget _sectionHeader(String title, bool isDark) {
    return Padding(
      padding: const EdgeInsets.only(left: 4, bottom: 8),
      child: Text(
        title,
        style: TextStyle(
          fontSize: 16,
          fontWeight: FontWeight.w700,
          color: isDark
              ? AppColors.textPrimaryDark
              : AppColors.textPrimaryLight,
        ),
      ),
    );
  }
}
