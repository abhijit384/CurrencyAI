import '../../core/localization/app_strings.dart';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/services/api_client.dart';
import '../../core/services/voice_service.dart';
import '../../core/services/speech_command_service.dart';
import '../../core/services/storage_service.dart';
import '../../core/theme/app_colors.dart';
import '../../core/widgets/glass_card.dart';
import '../../core/widgets/primary_button.dart';
import '../auth/auth_notifier.dart';
import 'customer_care_faq.dart';

class CustomerCareScreen extends ConsumerStatefulWidget {
  const CustomerCareScreen({super.key});

  @override
  ConsumerState<CustomerCareScreen> createState() => _CustomerCareScreenState();
}

class _CustomerCareScreenState extends ConsumerState<CustomerCareScreen> {
  final _question = TextEditingController();
  final _name = TextEditingController();
  final _email = TextEditingController();
  final _scroll = ScrollController();
  final List<Map<String, String>> _messages = [];
  bool _busy = false;
  bool _ticketBusy = false;
  String? _error;
  String? _ticketError;
  String? _ticketSummary;
  String _ticketCategory = 'other';
  String? _caseId;

  @override
  void dispose() {
    _question.dispose();
    _name.dispose();
    _email.dispose();
    _scroll.dispose();
    super.dispose();
  }

  Future<void> _ask(String raw) async {
    final content = raw.trim();
    if (content.isEmpty || content.length > 1200 || _busy) return;
    final messages = [
      ..._messages,
      {'role': 'user', 'content': content},
    ].take(10).toList();
    setState(() {
      _messages
        ..clear()
        ..addAll(messages);
      _question.clear();
      _busy = true;
      _error = null;
      _ticketError = null;
      _ticketSummary = null;
      _caseId = null;
    });
    try {
      final language = StorageService.instance.getAppLanguage();
      final faqAnswer = CustomerCareFaq.answerFor(content, language: language);
      final answer = faqAnswer == null
          ? await ApiClient.instance.askCustomerCare(
              messages: messages,
              language: language,
            )
          : null;
      final text = faqAnswer ?? answer?['answer'] as String?;
      if (text == null || text.trim().isEmpty)
        throw ApiException('The help assistant returned an empty answer.');
      final resolved = faqAnswer != null || answer?['resolved'] == true;
      final userFacing = resolved
          ? text.trim()
          : '${text.trim()} Scroll down to review and create a customer care ticket if this does not solve your problem.';
      setState(() {
        _messages.add({'role': 'assistant', 'content': userFacing});
        if (!resolved) {
          final category = answer?['category'] as String? ?? 'other';
          _ticketCategory =
              const {
                'account',
                'scan',
                'accessibility',
                'privacy',
                'technical',
                'other',
              }.contains(category)
              ? category
              : 'other';
          final summary = answer?['ticketSummary'] as String? ?? content;
          _ticketSummary = summary.length >= 15
              ? summary
              : 'Customer needs help with: $content';
        }
      });
      VoiceService.instance.speak(userFacing);
      _scrollToEnd();
    } catch (e) {
      final message = e is ApiException
          ? e.message
          : 'Customer care is unavailable. Please try again shortly.';
      setState(() => _error = message);
      VoiceService.instance.speak(message);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _dictateQuestion() async {
    try {
      // Stop any spoken assistant reply before listening to avoid recording it.
      await VoiceService.instance.stop();
      final language = StorageService.instance.getAppLanguage();
      final localeId = language == 'hi'
          ? 'hi_IN'
          : language == 'bn'
          ? 'bn_IN'
          : 'en_IN';
      final transcript = await SpeechCommandService.instance.transcribeOnce(
        localeId: localeId,
      );
      if (transcript.isEmpty || !mounted) return;
      final existing = _question.text.trim();
      _question.text = existing.isEmpty ? transcript : '$existing $transcript';
      _question.selection = TextSelection.collapsed(
        offset: _question.text.length,
      );
      VoiceService.instance.speak(
        'Voice message added. Review it and send when ready.',
      );
    } catch (_) {
      if (!mounted) return;
      const message =
          'Speech input is unavailable. Check microphone permission and try again.';
      VoiceService.instance.speak(message);
      ScaffoldMessenger.of(context)
          .showSnackBar(SnackBar(content: Text(message)));
    }
  }

  Future<void> _createTicket() async {
    if (_ticketSummary == null || _ticketBusy) return;
    final user = ref.read(authProvider).user;
    final name = user?.name ?? _name.text.trim();
    final email = user?.email ?? _email.text.trim();
    if (name.length < 2 ||
        !RegExp(r'^[^\s@]+@[^\s@]+\.[^\s@]+$').hasMatch(email)) {
      setState(
        () => _ticketError =
            'Enter a name and valid reply email to create the ticket.',
      );
      return;
    }
    setState(() {
      _ticketBusy = true;
      _ticketError = null;
    });
    try {
      final result = await ApiClient.instance.createSupportTicket(
        name: name,
        email: email,
        category: _ticketCategory,
        message: _ticketSummary!,
      );
      final caseId = result['caseId'] as String?;
      if (caseId == null || caseId.isEmpty)
        throw ApiException('The ticket could not be confirmed.');
      final confirmation = result['customerConfirmationSent'] == true
          ? ' A confirmation was sent to your email.'
          : result['customerConfirmationSent'] == false
          ? ' The support team received it, but an email confirmation could not be sent.'
          : '';
      final response =
          'Your support case was received. Case ID: $caseId.$confirmation';
      setState(() {
        _caseId = caseId;
        _ticketSummary = null;
        _messages.add({'role': 'assistant', 'content': response});
      });
      VoiceService.instance.speak(response);
      _scrollToEnd();
    } catch (e) {
      setState(
        () => _ticketError = e is ApiException
            ? e.message
            : 'Could not create the support case. Try again shortly.',
      );
    } finally {
      if (mounted) setState(() => _ticketBusy = false);
    }
  }

  void _scrollToEnd() {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (_scroll.hasClients)
        _scroll.animateTo(
          _scroll.position.maxScrollExtent,
          duration: const Duration(milliseconds: 260),
          curve: Curves.easeOut,
        );
    });
  }

  @override
  Widget build(BuildContext context) {
    final user = ref.watch(authProvider).user;
    final isDark = Theme.of(context).brightness == Brightness.dark;
    return Scaffold(
      appBar: AppBar(title: Text(AppStrings.t('Help & Support'))),
      body: SafeArea(
        child: ListView(
          controller: _scroll,
          padding: const EdgeInsets.fromLTRB(20, 12, 20, 32),
          children: [
            GlassCard(
              backgroundColor: isDark
                  ? AppColors.cardDark
                  : const Color(0xFFF1F6FF),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    AppStrings.t('Ask CurrencyAI'),
                    style: TextStyle(fontSize: 25, fontWeight: FontWeight.w800),
                  ),
                  SizedBox(height: 8),
                  Text(
                    AppStrings.t(
                      'Chat with the CurrencyAI assistant. If it cannot resolve your issue, it will prepare a ticket for you to review.',
                    ),
                    style: TextStyle(
                      color: isDark
                          ? AppColors.textSecondaryDark
                          : AppColors.textSecondaryLight,
                      height: 1.45,
                    ),
                  ),
                  SizedBox(height: 16),
                  _ChatBubble(
                    role: 'assistant',
                    text: AppStrings.t(
                      'Hello. I can help with CurrencyAI scans, accounts, accessibility, and privacy. Do not send passwords or verification codes.',
                    ),
                  ),
                  ..._messages.map(
                    (message) => _ChatBubble(
                      role: message['role']!,
                      text: message['content']!,
                    ),
                  ),
                  if (_busy)
                    Padding(
                      padding: EdgeInsets.all(12),
                      child: LinearProgressIndicator(),
                    ),
                  if (_error != null)
                    Text(
                      _error!,
                      style: const TextStyle(color: AppColors.error),
                      semanticsLabel: 'Error: $_error',
                    ),
                  if (_caseId != null)
                    Text(
                      'Case received: $_caseId',
                      style: const TextStyle(
                        color: AppColors.success,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  SizedBox(height: 14),
                  TextField(
                    controller: _question,
                    maxLength: 1200,
                    minLines: 2,
                    maxLines: 5,
                    textInputAction: TextInputAction.newline,
                    decoration: InputDecoration(
                      labelText: AppStrings.t('Your question'),
                      hintText: AppStrings.t(
                        'Describe what you need help with',
                      ),
                      suffixIcon: IconButton(
                        tooltip: AppStrings.t('Dictate your question'),
                        icon: const Icon(Icons.mic_none_rounded),
                        onPressed: _busy ? null : _dictateQuestion,
                      ),
                    ),
                    onSubmitted: (value) => _ask(value),
                  ),
                  SizedBox(height: 10),
                  PrimaryButton(
                    text: _busy ? 'Thinking…' : 'Send question',
                    icon: Icons.send_rounded,
                    gradient: AppColors.violetGradient,
                    isLoading: _busy,
                    onPressed: _busy ? null : () => _ask(_question.text),
                  ),
                  SizedBox(height: 10),
                  Text(
                    AppStrings.t(
                      'Automated visual assessment is not a guarantee of authenticity. Never send passwords, one-time codes, API keys, or payment details.',
                    ),
                    style: TextStyle(fontSize: 12, height: 1.4),
                  ),
                ],
              ),
            ),
            if (_ticketSummary != null && _caseId == null) ...[
              SizedBox(height: 18),
              GlassCard(
                backgroundColor: isDark
                    ? AppColors.cardDark
                    : const Color(0xFFFFF3F0),
                border: Border.all(
                  color: AppColors.coral.withValues(alpha: 0.38),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      AppStrings.t('Review your support ticket'),
                      style: TextStyle(
                        fontSize: 20,
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                    SizedBox(height: 8),
                    Text(_ticketSummary!, style: const TextStyle(height: 1.45)),
                    if (user == null) ...[
                      SizedBox(height: 14),
                      TextField(
                        controller: _name,
                        decoration: InputDecoration(
                          labelText: AppStrings.t('Your name'),
                        ),
                      ),
                      SizedBox(height: 10),
                      TextField(
                        controller: _email,
                        keyboardType: TextInputType.emailAddress,
                        decoration: InputDecoration(
                          labelText: AppStrings.t('Reply email'),
                        ),
                      ),
                    ] else ...[
                      SizedBox(height: 12),
                      Text(
                        AppStrings.t('Reply will be sent to {email}.')
                            .replaceFirst('{email}', user.email),
                      ),
                    ],
                    SizedBox(height: 14),
                    PrimaryButton(
                      text: _ticketBusy
                          ? 'Creating case…'
                          : 'Create support case',
                      icon: Icons.support_agent_rounded,
                      gradient: AppColors.coralGradient,
                      isLoading: _ticketBusy,
                      onPressed: _ticketBusy ? null : _createTicket,
                    ),
                    TextButton(
                      onPressed: _ticketBusy
                          ? null
                          : () => setState(() => _ticketSummary = null),
                      child: Text(AppStrings.t('Keep chatting')),
                    ),
                    if (_ticketError != null)
                      Text(
                        _ticketError!,
                        style: const TextStyle(color: AppColors.error),
                      ),
                  ],
                ),
              ),
            ],
          ],
        ),
      ),
    );
  }
}

class _ChatBubble extends StatelessWidget {
  final String role;
  final String text;

  _ChatBubble({required this.role, required this.text});

  @override
  Widget build(BuildContext context) {
    final user = role == 'user';
    return Align(
      alignment: user ? Alignment.centerRight : Alignment.centerLeft,
      child: Container(
        margin: const EdgeInsets.only(top: 10),
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 11),
        constraints: const BoxConstraints(maxWidth: 420),
        decoration: BoxDecoration(
          gradient: user
              ? const LinearGradient(
                  colors: [Color(0xFFD8F6ED), Color(0xFFE2ECFF)],
                )
              : null,
          color: user ? null : Theme.of(context).colorScheme.surface,
          borderRadius: BorderRadius.circular(18),
          border: Border.all(
            color: user
                ? AppColors.sky.withValues(alpha: 0.25)
                : AppColors.cardBorderLight,
          ),
        ),
        child: Semantics(
          label: '${user ? 'You' : 'CurrencyAI'}: $text',
          child: SelectableText(text),
        ),
      ),
    );
  }
}
