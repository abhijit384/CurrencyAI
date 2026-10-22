import '../../core/localization/app_strings.dart';

import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../../core/services/api_client.dart';
import '../../core/theme/app_colors.dart';

class OAuthCallbackScreen extends StatefulWidget {
  final String? code;
  final String? error;

  const OAuthCallbackScreen({super.key, this.code, this.error});

  @override
  State<OAuthCallbackScreen> createState() => _OAuthCallbackScreenState();
}

class _OAuthCallbackScreenState extends State<OAuthCallbackScreen> {
  String? _message;
  bool _started = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (!_started) {
      _started = true;
      WidgetsBinding.instance.addPostFrameCallback((_) => _complete());
    }
  }

  Future<void> _complete() async {
    if (!mounted) return;
    if (widget.error != null) {
      setState(() => _message = _safeError(widget.error!));
      return;
    }
    final code = widget.code;
    if (code == null || code.isEmpty || code.length > 256) {
      setState(
        () =>
            _message = 'The sign-in response was incomplete. Please try again.',
      );
      return;
    }
    try {
      final challenge = await ApiClient.instance.exchangeOAuthCode(code);
      if (!mounted) return;
      context.go(
        '/otp',
        extra: {
          'purpose': 'login',
          'challengeId': challenge.challengeId,
          'emailHint': challenge.emailHint,
          'expiresInSeconds': challenge.expiresInSeconds,
          'firstLogin': challenge.firstLogin,
        },
      );
    } on ApiException catch (error) {
      if (mounted) setState(() => _message = _safeError(error.code ?? ''));
    } catch (_) {
      if (mounted)
        setState(
          () => _message =
              'Secure sign-in could not be completed. Try again or use email.',
        );
    }
  }

  String _safeError(String code) => switch (code) {
    'ACCOUNT_LINK_REQUIRED' =>
      'An account already uses this email. Sign in with that account first.',
    'OAUTH_STATE_INVALID' => 'This sign-in link expired. Please start again.',
    'OAUTH_IDENTITY_INVALID' =>
      'The provider could not verify your sign-in. Try again or use email.',
    'OAUTH_PROVIDER_UNAVAILABLE' =>
      'Social sign-in is temporarily unavailable. Try email sign-in.',
    _ => 'Secure sign-in could not be completed. Please try again.',
  };

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: Text(AppStrings.t('Secure sign-in'))),
    body: Center(
      child: Padding(
        padding: const EdgeInsets.all(28),
        child: _message == null
            ? Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  CircularProgressIndicator(color: AppColors.primaryLight),
                  SizedBox(height: 18),
                  Text(AppStrings.t('Completing secure sign-in…')),
                ],
              )
            : Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  const Icon(
                    Icons.info_outline_rounded,
                    size: 48,
                    color: AppColors.coral,
                  ),
                  SizedBox(height: 16),
                  Text(_message!, textAlign: TextAlign.center),
                  SizedBox(height: 18),
                  FilledButton(
                    onPressed: () => context.go('/login'),
                    child: Text(AppStrings.t('Continue to login')),
                  ),
                ],
              ),
      ),
    ),
  );
}
