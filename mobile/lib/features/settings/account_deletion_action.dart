import '../../core/localization/app_strings.dart';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/services/api_client.dart';
import '../../core/services/haptics_service.dart';
import '../../core/services/voice_service.dart';
import '../../core/theme/app_colors.dart';
import '../auth/auth_notifier.dart';

Future<void> deleteCurrencyAiAccount(
  BuildContext context,
  WidgetRef ref,
) async {
  final confirm = await showDialog<bool>(
    context: context,
    builder: (dialogContext) => AlertDialog(
      title: Text(AppStrings.t('Delete CurrencyAI account?')),
      content: const Text(
        'This permanently deletes your account and associated scan history. '
        'We will email a verification code before deletion.',
      ),
      actions: [
        TextButton(
          onPressed: () => Navigator.pop(dialogContext, false),
          child: Text(AppStrings.t('Cancel')),
        ),
        FilledButton.tonal(
          style: FilledButton.styleFrom(foregroundColor: AppColors.error),
          onPressed: () => Navigator.pop(dialogContext, true),
          child: Text(AppStrings.t('Continue')),
        ),
      ],
    ),
  );
  if (confirm != true || !context.mounted) return;

  try {
    final challenge = await ApiClient.instance.requestAccountDeletion();
    if (!context.mounted) return;
    final codeController = TextEditingController();
    final code = await showDialog<String>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: Text(AppStrings.t('Confirm account deletion')),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              AppStrings.t('Enter the email code sent to {email}.')
                  .replaceFirst('{email}', challenge.emailHint),
            ),
            SizedBox(height: 12),
            TextField(
              controller: codeController,
              keyboardType: TextInputType.number,
              maxLength: 6,
              autofocus: true,
              decoration: InputDecoration(
                labelText: AppStrings.t('Six-digit email code'),
              ),
            ),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(dialogContext),
            child: Text(AppStrings.t('Cancel')),
          ),
          FilledButton.tonal(
            style: FilledButton.styleFrom(foregroundColor: AppColors.error),
            onPressed: () =>
                Navigator.pop(dialogContext, codeController.text.trim()),
            child: Text(AppStrings.t('Delete permanently')),
          ),
        ],
      ),
    );
    codeController.dispose();
    if (code == null || code.length != 6 || !context.mounted) return;

    await ApiClient.instance.confirmAccountDeletion(
      challengeId: challenge.challengeId,
      code: code,
    );
    await ref.read(authProvider.notifier).logout();
    HapticsService.successPattern();
    VoiceService.instance.speak(
      'Your CurrencyAI account and scan history were deleted.',
    );
    if (context.mounted) context.go('/welcome');
  } catch (error) {
    if (!context.mounted) return;
    HapticsService.errorPattern();
    final message = error is ApiException
        ? error.message
        : 'Could not complete account deletion. Please try again.';
    VoiceService.instance.speak(message);
    ScaffoldMessenger.of(context)
        .showSnackBar(SnackBar(content: Text(message)));
  }
}
