import '../../core/localization/app_strings.dart';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:flutter_animate/flutter_animate.dart';

import '../../core/models/history_model.dart';
import '../../core/services/voice_service.dart';
import '../../core/theme/app_colors.dart';
import '../../core/widgets/currency_badge.dart';
import '../../core/widgets/glass_card.dart';
import '../auth/auth_notifier.dart';
import '../history/history_notifier.dart';
import '../history/history_screen.dart';
import '../profile/profile_screen.dart';
import '../settings/settings_screen.dart';
import '../settings/settings_notifier.dart';

class HomeScreen extends ConsumerStatefulWidget {
  const HomeScreen({super.key});

  @override
  ConsumerState<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends ConsumerState<HomeScreen> {
  int _currentIndex = 0;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      ref.read(historyProvider.notifier).loadHistory();
      _announceHomeGreeting();
    });
  }

  Future<void> _announceHomeGreeting() async {
    // Let the Home route settle before speaking. Its sibling tabs are mounted
    // together in an IndexedStack and must never interrupt the greeting.
    await Future<void>.delayed(const Duration(milliseconds: 350));
    if (!mounted || _currentIndex != 0) return;

    final name = ref.read(authProvider).user?.name.trim();
    final firstName = name == null || name.isEmpty
        ? null
        : name.split(RegExp(r'\s+')).first;
    final hour = DateTime.now().hour;
    final greeting = hour < 12
        ? 'Good morning'
        : hour < 17
        ? 'Good afternoon'
        : 'Good evening';
    final accountGreeting = firstName == null
        ? '$greeting. Welcome back to CurrencyAI.'
        : '$greeting, $firstName. Welcome back to CurrencyAI.';
    await VoiceService.instance.speak(
      '$accountGreeting Choose Scan Currency to identify a banknote. With TalkBack, double tap to activate.',
    );
  }

  String _getGreeting() {
    final hour = DateTime.now().hour;
    if (hour < 12) return AppStrings.t('Good Morning');
    if (hour < 17) return AppStrings.t('Good Afternoon');
    return AppStrings.t('Good Evening');
  }

  @override
  Widget build(BuildContext context) {
    ref.watch(settingsProvider.select((value) => value.language));
    final isDark = Theme.of(context).brightness == Brightness.dark;

    final List<Widget> pages = [
      _HomeTabContent(
        greeting: _getGreeting(),
        onViewHistory: () => setState(() => _currentIndex = 1),
      ),
      const HistoryScreen(embedded: true),
      const SettingsScreen(embedded: true),
      const ProfileScreen(embedded: true),
    ];

    return Scaffold(
      body: IndexedStack(index: _currentIndex, children: pages),
      bottomNavigationBar: Container(
        decoration: BoxDecoration(
          color: isDark ? AppColors.surfaceDark : Colors.white,
          boxShadow: [
            BoxShadow(
              color: Colors.black.withOpacity(0.06),
              blurRadius: 16,
              offset: const Offset(0, -4),
            ),
          ],
        ),
        child: SafeArea(
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
            child: Row(
              mainAxisAlignment: MainAxisAlignment.spaceAround,
              children: [
                _navItem(0, Icons.home_rounded, 'Home', isDark),
                _navItem(
                  1,
                  Icons.history_rounded,
                  'History',
                  isDark,
                ),
                _scanFloatingButton(),
                _navItem(
                  2,
                  Icons.settings_rounded,
                  'Settings',
                  isDark,
                ),
                _navItem(
                  3,
                  Icons.person_rounded,
                  'Profile',
                  isDark,
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  Widget _navItem(int index, IconData icon, String label, bool isDark) {
    final localizedLabel = AppStrings.t(label);
    final isSelected = _currentIndex == index;
    final color = isSelected
        ? AppColors.primaryLight
        : (isDark ? AppColors.textMutedDark : AppColors.textMutedLight);

    return Semantics(
      button: true,
      selected: isSelected,
      label: localizedLabel + ' tab',
      child: InkWell(
        onTap: () {
          setState(() => _currentIndex = index);
          VoiceService.instance.speak(AppStrings.t('$label screen.'));
        },
        borderRadius: BorderRadius.circular(16),
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Icon(icon, color: color, size: 24),
              SizedBox(height: 4),
              Text(
                localizedLabel,
                style: TextStyle(
                  fontSize: 12,
                  fontWeight: isSelected ? FontWeight.w700 : FontWeight.w500,
                  color: color,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _scanFloatingButton() {
    return Semantics(
      button: true,
      label: AppStrings.t('Scan currency banknote'),
      child: GestureDetector(
        onTap: () {
          VoiceService.instance.speak('Opening currency camera.');
          context.push('/scan');
        },
        child: Container(
          width: 58,
          height: 58,
          padding: const EdgeInsets.all(1.5),
          decoration: BoxDecoration(
            gradient: AppColors.violetGradient,
            shape: BoxShape.circle,
            boxShadow: [
              BoxShadow(
                color: AppColors.blue.withValues(alpha: 0.24),
                blurRadius: 18,
                offset: const Offset(0, 6),
              ),
              BoxShadow(
                color: AppColors.coral.withValues(alpha: 0.12),
                blurRadius: 15,
                offset: const Offset(3, 3),
              ),
            ],
          ),
          child: Container(
            decoration: const BoxDecoration(
              gradient: AppColors.primaryGradient,
              shape: BoxShape.circle,
            ),
            child: const Icon(
              Icons.camera_alt_rounded,
              color: Colors.white,
              size: 25,
            ),
          ),
        ),
      ),
    );
  }
}

class _HomeTabContent extends ConsumerWidget {
  final String greeting;
  final VoidCallback onViewHistory;

  const _HomeTabContent({required this.greeting, required this.onViewHistory});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final reduceMotion =
        MediaQuery.disableAnimationsOf(context) ||
        ref.watch(
          settingsProvider.select((settings) => settings.reducedMotion),
        );
    final user = ref.watch(authProvider).user;
    final historyState = ref.watch(historyProvider);
    final recentScans = historyState.items.take(4).toList();

    return SafeArea(
      child: RefreshIndicator(
        onRefresh: () async {
          await ref.read(historyProvider.notifier).loadHistory();
        },
        child: SingleChildScrollView(
          physics: const AlwaysScrollableScrollPhysics(),
          padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 16),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              // Premium Header
              Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            greeting,
                            style: TextStyle(
                              fontSize: 14,
                              fontWeight: FontWeight.w600,
                              color: isDark
                                  ? AppColors.textSecondaryDark
                                  : AppColors.textSecondaryLight,
                              letterSpacing: 0.2,
                            ),
                          ),
                          SizedBox(height: 2),
                          Text(
                            user != null ? user.name : 'CurrencyAI Explorer',
                            style: TextStyle(
                              fontSize: 22,
                              fontWeight: FontWeight.w800,
                              color: isDark
                                  ? AppColors.textPrimaryDark
                                  : AppColors.textPrimaryLight,
                              letterSpacing: -0.4,
                            ),
                          ),
                        ],
                      ),
                      // Voice Indicator Badge
                      Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 12,
                          vertical: 6,
                        ),
                        decoration: BoxDecoration(
                          color: AppColors.primaryLight.withOpacity(0.12),
                          borderRadius: BorderRadius.circular(20),
                          border: Border.all(
                            color: AppColors.primaryLight.withOpacity(0.3),
                          ),
                        ),
                        child: Row(
                          children: [
                            Icon(
                              Icons.mic_rounded,
                              color: AppColors.primary,
                              size: 16,
                            ),
                            SizedBox(width: 6),
                            Text(
                              AppStrings.t('Voice Ready'),
                              style: TextStyle(
                                fontSize: 12,
                                fontWeight: FontWeight.w700,
                                color: AppColors.primary,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ],
                  )
                  .animate(target: reduceMotion ? 0 : 1)
                  .fadeIn(begin: reduceMotion ? 1 : 0, duration: 320.ms)
                  .slideY(begin: reduceMotion ? 0 : 0.04, end: 0),
              SizedBox(height: 24),

              // HERO SCAN SECTION (Visually Dominant Card)
              Semantics(
                    button: true,
                    label: AppStrings.t(
                      'Recognize Indian Currency. Tap to open camera.',
                    ),
                    child: Container(
                      width: double.infinity,
                      decoration: BoxDecoration(
                        gradient: AppColors.headerGradient,
                        borderRadius: BorderRadius.circular(28),
                        boxShadow: [
                          BoxShadow(
                            color: AppColors.primary.withOpacity(0.3),
                            blurRadius: 24,
                            offset: const Offset(0, 10),
                          ),
                        ],
                      ),
                      child: Material(
                        color: Colors.transparent,
                        child: InkWell(
                          onTap: () {
                            VoiceService.instance.speak(
                              'Opening currency scanner.',
                            );
                            context.push('/scan');
                          },
                          borderRadius: BorderRadius.circular(28),
                          child: Padding(
                            padding: const EdgeInsets.all(24),
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Row(
                                  mainAxisAlignment:
                                      MainAxisAlignment.spaceBetween,
                                  children: [
                                    Container(
                                      padding: const EdgeInsets.symmetric(
                                        horizontal: 12,
                                        vertical: 6,
                                      ),
                                      decoration: BoxDecoration(
                                        color: Colors.white.withOpacity(0.18),
                                        borderRadius: BorderRadius.circular(20),
                                      ),
                                      child: Row(
                                        children: [
                                          Icon(
                                            Icons.bolt_rounded,
                                            color: AppColors.accent,
                                            size: 16,
                                          ),
                                          SizedBox(width: 4),
                                          Text(
                                            AppStrings.t('On-Device AI'),
                                            style: TextStyle(
                                              fontSize: 12,
                                              fontWeight: FontWeight.w700,
                                              color: Colors.white,
                                            ),
                                          ),
                                        ],
                                      ),
                                    ),
                                    const Icon(
                                      Icons.arrow_forward_ios_rounded,
                                      color: Colors.white70,
                                      size: 16,
                                    ),
                                  ],
                                ),
                                SizedBox(height: 20),
                                Text(
                                  AppStrings.t('Recognize Indian Currency'),
                                  style: TextStyle(
                                    fontSize: 24,
                                    fontWeight: FontWeight.w800,
                                    color: Colors.white,
                                    letterSpacing: -0.4,
                                  ),
                                ),
                                SizedBox(height: 8),
                                Text(
                                  AppStrings.t(
                                    'Point your camera at ₹10, ₹20, ₹50, ₹100, ₹200, or ₹500 notes for instant spoken identification.',
                                  ),
                                  style: TextStyle(
                                    fontSize: 14,
                                    fontWeight: FontWeight.w400,
                                    color: Color(0xFFD1FAE5),
                                    height: 1.4,
                                  ),
                                ),
                                SizedBox(height: 22),
                                // Scan Now Button
                                Container(
                                  padding: const EdgeInsets.symmetric(
                                    horizontal: 20,
                                    vertical: 12,
                                  ),
                                  decoration: BoxDecoration(
                                    color: Colors.white,
                                    borderRadius: BorderRadius.circular(16),
                                    boxShadow: [
                                      BoxShadow(
                                        color: Colors.black.withOpacity(0.15),
                                        blurRadius: 10,
                                        offset: const Offset(0, 4),
                                      ),
                                    ],
                                  ),
                                  child: Row(
                                    mainAxisSize: MainAxisSize.min,
                                    children: [
                                      Icon(
                                        Icons.camera_alt_rounded,
                                        color: AppColors.primary,
                                        size: 20,
                                      ),
                                      SizedBox(width: 8),
                                      Text(
                                        AppStrings.t('Scan Now'),
                                        style: TextStyle(
                                          fontSize: 15,
                                          fontWeight: FontWeight.w800,
                                          color: AppColors.primary,
                                        ),
                                      ),
                                    ],
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ),
                      ),
                    ),
                  )
                  .animate(
                    target: reduceMotion ? 0 : 1,
                    delay: reduceMotion ? Duration.zero : 70.ms,
                  )
                  .fadeIn(begin: reduceMotion ? 1 : 0, duration: 380.ms)
                  .slideY(begin: reduceMotion ? 0 : 0.06, end: 0),
              SizedBox(height: 28),

              // Supported Denominations Strip
              Text(
                AppStrings.t('Supported Banknotes'),
                style: TextStyle(
                  fontSize: 17,
                  fontWeight: FontWeight.w700,
                  color: isDark
                      ? AppColors.textPrimaryDark
                      : AppColors.textPrimaryLight,
                ),
              ),
              SizedBox(height: 12),
              SingleChildScrollView(
                    scrollDirection: Axis.horizontal,
                    child: Row(
                      children: ['10', '20', '50', '100', '200', '500'].map((
                        denom,
                      ) {
                        final color = AppColors.getNoteColor(denom);
                        return Container(
                          margin: const EdgeInsets.only(right: 10),
                          padding: const EdgeInsets.symmetric(
                            horizontal: 16,
                            vertical: 10,
                          ),
                          decoration: BoxDecoration(
                            color: isDark ? AppColors.cardDark : Colors.white,
                            borderRadius: BorderRadius.circular(16),
                            border: Border.all(
                              color: color.withOpacity(0.3),
                              width: 1.5,
                            ),
                            boxShadow: [
                              BoxShadow(
                                color: color.withOpacity(0.08),
                                blurRadius: 8,
                                offset: const Offset(0, 2),
                              ),
                            ],
                          ),
                          child: Row(
                            children: [
                              Container(
                                width: 10,
                                height: 10,
                                decoration: BoxDecoration(
                                  color: color,
                                  shape: BoxShape.circle,
                                ),
                              ),
                              SizedBox(width: 8),
                              Text(
                                '₹$denom',
                                style: TextStyle(
                                  fontSize: 14,
                                  fontWeight: FontWeight.w800,
                                  color: isDark
                                      ? AppColors.textPrimaryDark
                                      : AppColors.textPrimaryLight,
                                ),
                              ),
                            ],
                          ),
                        );
                      }).toList(),
                    ),
                  )
                  .animate(target: reduceMotion ? 0 : 1, delay: 130.ms)
                  .fadeIn(duration: 360.ms)
                  .slideY(begin: 0.04, end: 0),
              SizedBox(height: 28),

              // Feature Tiles Grid
              Text(
                AppStrings.t('Features & Tools'),
                style: TextStyle(
                  fontSize: 17,
                  fontWeight: FontWeight.w700,
                  color: isDark
                      ? AppColors.textPrimaryDark
                      : AppColors.textPrimaryLight,
                ),
              ),
              SizedBox(height: 14),
              Row(
                children: [
                  Expanded(
                    child: GlassCard(
                      padding: const EdgeInsets.all(16),
                      onTap: () {
                        VoiceService.instance.speak(
                          'Repeating scanning instructions.',
                        );
                        _showHowToScanDialog(context);
                      },
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Icon(
                            Icons.help_outline_rounded,
                            color: AppColors.primary,
                            size: 28,
                          ),
                          SizedBox(height: 12),
                          Text(
                            AppStrings.t('How to Scan'),
                            style: TextStyle(
                              fontSize: 15,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                          SizedBox(height: 4),
                          Text(
                            AppStrings.t('Tips for accurate detection'),
                            style: TextStyle(
                              fontSize: 12,
                              color: AppColors.textMutedLight,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                  SizedBox(width: 12),
                  Expanded(
                    child: GlassCard(
                      padding: const EdgeInsets.all(16),
                      onTap: () {
                        VoiceService.instance.speak(
                          '₹2000 denomination notes are officially withdrawn from circulation by RBI and are flagged as unsupported.',
                        );
                        _showUnsupported2000Info(context);
                      },
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Icon(
                            Icons.info_outline_rounded,
                            color: AppColors.warning,
                            size: 28,
                          ),
                          SizedBox(height: 12),
                          Text(
                            AppStrings.t('₹2000 Policy'),
                            style: TextStyle(
                              fontSize: 15,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                          SizedBox(height: 4),
                          Text(
                            AppStrings.t('Withdrawn note notice'),
                            style: TextStyle(
                              fontSize: 12,
                              color: AppColors.textMutedLight,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ],
              ),
              SizedBox(height: 28),

              // Recent Scans Section (Real Backend Data)
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Text(
                    AppStrings.t('Recent Scans'),
                    style: TextStyle(
                      fontSize: 17,
                      fontWeight: FontWeight.w700,
                      color: isDark
                          ? AppColors.textPrimaryDark
                          : AppColors.textPrimaryLight,
                    ),
                  ),
                  if (recentScans.isNotEmpty)
                    TextButton(
                      onPressed: onViewHistory,
                      child: Text(AppStrings.t('View All')),
                    ),
                ],
              ),
              SizedBox(height: 12),

              if (recentScans.isEmpty)
                GlassCard(
                  padding: const EdgeInsets.all(24),
                  child: Center(
                    child: Column(
                      children: [
                        Icon(
                          Icons.document_scanner_outlined,
                          size: 40,
                          color: isDark
                              ? AppColors.textMutedDark
                              : AppColors.textMutedLight,
                        ),
                        SizedBox(height: 10),
                        Text(
                          AppStrings.t('No scans recorded yet'),
                          style: TextStyle(
                            fontSize: 14,
                            fontWeight: FontWeight.w600,
                            color: isDark
                                ? AppColors.textSecondaryDark
                                : AppColors.textSecondaryLight,
                          ),
                        ),
                        SizedBox(height: 4),
                        Text(
                          AppStrings.t(
                            'Scan your first note using the button above.',
                          ),
                          style: TextStyle(
                            fontSize: 12,
                            color: AppColors.textMutedLight,
                          ),
                        ),
                      ],
                    ),
                  ),
                )
              else
                ...recentScans.map((scan) => _RecentScanTile(scan: scan)),

              SizedBox(height: 24),
            ],
          ),
        ),
      ),
    );
  }

  void _showHowToScanDialog(BuildContext context) {
    showDialog(
      context: context,
      builder: (ctx) => AlertDialog(
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
        title: Text(AppStrings.t('How to Scan Currency')),
        content: const Text(
          '1. Hold one Indian currency note flat in front of the camera.\n'
          '2. Ensure good lighting without excessive glare.\n'
          '3. Keep your fingers away from the printed text and numerals.\n'
          '4. The AI will instantly recognize the note and speak the value aloud.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(ctx).pop(),
            child: Text(AppStrings.t('Understood')),
          ),
        ],
      ),
    );
  }

  void _showUnsupported2000Info(BuildContext context) {
    showDialog(
      context: context,
      builder: (ctx) => AlertDialog(
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
        title: Text(AppStrings.t('₹2000 Note Status')),
        content: const Text(
          'The Reserve Bank of India (RBI) has withdrawn ₹2000 banknotes from active circulation.\n\n'
          'CurrencyAI explicitly marks any detected ₹2000 banknote as unsupported and will not treat it as valid currency.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(ctx).pop(),
            child: Text(AppStrings.t('Close')),
          ),
        ],
      ),
    );
  }
}

class _RecentScanTile extends StatelessWidget {
  final HistoryItem scan;

  const _RecentScanTile({required this.scan});

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final isRecognized =
        scan.status == 'RECOGNIZED' && scan.denomination != null;

    return Container(
      margin: const EdgeInsets.only(bottom: 10),
      child: GlassCard(
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
        child: Row(
          children: [
            CurrencyBadge(denomination: scan.denomination, size: 36),
            SizedBox(width: 14),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    isRecognized
                        ? '₹${scan.denomination} Banknote'
                        : scan.status == 'INVALID_CURRENCY_NOTE'
                        ? '₹2000 (Unsupported)'
                        : scan.status,
                    style: TextStyle(
                      fontSize: 15,
                      fontWeight: FontWeight.w700,
                      color: isDark
                          ? AppColors.textPrimaryDark
                          : AppColors.textPrimaryLight,
                    ),
                  ),
                  SizedBox(height: 2),
                  Text(
                    '${scan.predictionMode} • ${scan.confidenceLevel ?? 'VERIFIED'}',
                    style: const TextStyle(
                      fontSize: 12,
                      color: AppColors.textMutedLight,
                    ),
                  ),
                ],
              ),
            ),
            Icon(
              isRecognized
                  ? Icons.check_circle_rounded
                  : Icons.info_outline_rounded,
              color: isRecognized ? AppColors.success : AppColors.warning,
              size: 20,
            ),
          ],
        ),
      ),
    );
  }
}
