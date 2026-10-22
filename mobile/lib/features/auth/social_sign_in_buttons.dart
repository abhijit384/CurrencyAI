import '../../core/localization/app_strings.dart';

import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../core/constants/api_constants.dart';
import '../../core/services/voice_service.dart';
import '../../core/theme/app_colors.dart';

class SocialSignInButtons extends StatefulWidget {
  const SocialSignInButtons({super.key});

  @override
  State<SocialSignInButtons> createState() => _SocialSignInButtonsState();
}

class _SocialSignInButtonsState extends State<SocialSignInButtons> {
  String? _busyProvider;
  String? _error;

  Future<void> _openProvider(String provider) async {
    if (_busyProvider != null) return;
    setState(() {
      _busyProvider = provider;
      _error = null;
    });
    try {
      final uri = Uri.parse(
        '${ApiConstants.baseUrl}/auth/oauth/$provider/start',
      ).replace(queryParameters: const {'client': 'mobile'});
      final opened = await launchUrl(uri, mode: LaunchMode.externalApplication);
      if (!opened) throw StateError('Could not open sign-in page.');
    } catch (_) {
      if (!mounted) return;
      setState(
        () => _error = 'Secure sign-in could not be opened. Try email sign-in.',
      );
      VoiceService.instance.speak(_error!);
    } finally {
      if (mounted) setState(() => _busyProvider = null);
    }
  }

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      Row(
        children: [
          Expanded(child: Divider()),
          Padding(
            padding: EdgeInsets.symmetric(horizontal: 12),
            child: Text(AppStrings.t('OR CONTINUE WITH')),
          ),
          Expanded(child: Divider()),
        ],
      ),
      SizedBox(height: 12),
      OutlinedButton.icon(
        onPressed: _busyProvider == null ? () => _openProvider('google') : null,
        icon: Text(
          AppStrings.t('G'),
          style: TextStyle(fontSize: 19, fontWeight: FontWeight.w800),
        ),
        label: Text(
          _busyProvider == 'google'
              ? 'Opening Google…'
              : 'Continue with Google',
        ),
        style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(52)),
      ),
      SizedBox(height: 10),
      OutlinedButton.icon(
        onPressed: _busyProvider == null
            ? () => _openProvider('microsoft')
            : null,
        icon: const Icon(Icons.window_rounded, color: AppColors.blue),
        label: Text(
          _busyProvider == 'microsoft'
              ? 'Opening Microsoft…'
              : 'Continue with Microsoft',
        ),
        style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(52)),
      ),
      if (_error != null) ...[
        SizedBox(height: 8),
        Text(
          _error!,
          style: const TextStyle(color: AppColors.error),
          textAlign: TextAlign.center,
        ),
      ],
    ],
  );
}
