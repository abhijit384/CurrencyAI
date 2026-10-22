import '../../core/localization/app_strings.dart';

import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/theme/app_colors.dart';
import '../settings/settings_notifier.dart';

class ScanProcessingView extends ConsumerStatefulWidget {
  final String imagePath;

  const ScanProcessingView({super.key, required this.imagePath});

  @override
  ConsumerState<ScanProcessingView> createState() => _ScanProcessingViewState();
}

class _ScanProcessingViewState extends ConsumerState<ScanProcessingView>
    with SingleTickerProviderStateMixin {
  late final AnimationController _sweep;

  @override
  void initState() {
    super.initState();
    _sweep = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 1900),
    );
    if (!ref.read(settingsProvider).reducedMotion) {
      _sweep.repeat(reverse: true);
    }
  }

  @override
  void dispose() {
    _sweep.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final reduceMotion =
        ref.watch(settingsProvider).reducedMotion ||
        MediaQuery.disableAnimationsOf(context);
    final isDark = Theme.of(context).brightness == Brightness.dark;

    return Scaffold(
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 28),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 460),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Semantics(
                    liveRegion: true,
                    label: AppStrings.t(
                      'Analyzing your banknote image. On-device recognition is running.',
                    ),
                    child: const SizedBox.shrink(),
                  ),
                  ClipRRect(
                    borderRadius: BorderRadius.circular(30),
                    child: AspectRatio(
                      aspectRatio: 1.65,
                      child: Stack(
                        fit: StackFit.expand,
                        children: [
                          Image.file(
                            File(widget.imagePath),
                            fit: BoxFit.cover,
                            errorBuilder: (context, error, stack) => Container(
                              color: isDark
                                  ? AppColors.cardDark
                                  : AppColors.surfaceLight,
                              child: const Icon(
                                Icons.currency_rupee_rounded,
                                size: 76,
                                color: AppColors.primaryLight,
                              ),
                            ),
                          ),
                          DecoratedBox(
                            decoration: BoxDecoration(
                              gradient: LinearGradient(
                                begin: Alignment.topCenter,
                                end: Alignment.bottomCenter,
                                colors: [
                                  Colors.black.withValues(alpha: 0.03),
                                  AppColors.primaryDark.withValues(alpha: 0.28),
                                ],
                              ),
                            ),
                          ),
                          if (!reduceMotion)
                            AnimatedBuilder(
                              animation: _sweep,
                              builder: (context, child) => Align(
                                alignment: Alignment(
                                  0,
                                  -0.92 + 1.84 * _sweep.value,
                                ),
                                child: Container(
                                  height: 2,
                                  decoration: BoxDecoration(
                                    gradient: const LinearGradient(
                                      colors: [
                                        Colors.transparent,
                                        AppColors.sky,
                                        AppColors.accentLight,
                                        Colors.transparent,
                                      ],
                                    ),
                                    boxShadow: [
                                      BoxShadow(
                                        color: AppColors.sky.withValues(
                                          alpha: 0.8,
                                        ),
                                        blurRadius: 16,
                                        spreadRadius: 3,
                                      ),
                                    ],
                                  ),
                                ),
                              ),
                            ),
                          Positioned(
                            left: 14,
                            top: 14,
                            child: Container(
                              padding: const EdgeInsets.symmetric(
                                horizontal: 12,
                                vertical: 8,
                              ),
                              decoration: BoxDecoration(
                                color: Colors.black.withValues(alpha: 0.42),
                                borderRadius: BorderRadius.circular(99),
                                border: Border.all(
                                  color: Colors.white.withValues(alpha: 0.28),
                                ),
                              ),
                              child: Row(
                                mainAxisSize: MainAxisSize.min,
                                children: [
                                  Icon(
                                    Icons.auto_awesome,
                                    color: AppColors.accentLight,
                                    size: 16,
                                  ),
                                  SizedBox(width: 7),
                                  Text(
                                    AppStrings.t('IMAGE ANALYSIS'),
                                    style: TextStyle(
                                      color: Colors.white,
                                      fontSize: 11,
                                      fontWeight: FontWeight.w800,
                                      letterSpacing: 1.1,
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ),
                          Positioned(
                            left: 18,
                            right: 18,
                            bottom: 16,
                            child: Text(
                              AppStrings.t('Reading visible details'),
                              style: Theme.of(context).textTheme.titleMedium
                                  ?.copyWith(
                                    color: Colors.white,
                                    fontWeight: FontWeight.w700,
                                    shadows: const [
                                      Shadow(
                                        color: Colors.black54,
                                        blurRadius: 8,
                                      ),
                                    ],
                                  ),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                  SizedBox(height: 30),
                  Container(
                    width: 66,
                    height: 66,
                    decoration: BoxDecoration(
                      gradient: AppColors.primaryGradient,
                      shape: BoxShape.circle,
                      boxShadow: [
                        BoxShadow(
                          color: AppColors.violet.withValues(alpha: 0.22),
                          blurRadius: 26,
                          spreadRadius: 2,
                        ),
                      ],
                    ),
                    child: const Icon(
                      Icons.document_scanner_rounded,
                      color: Colors.white,
                      size: 30,
                    ),
                  ),
                  SizedBox(height: 18),
                  Text(
                    AppStrings.t('Analyzing banknote'),
                    textAlign: TextAlign.center,
                    style: Theme.of(context).textTheme.headlineSmall?.copyWith(
                      fontWeight: FontWeight.w800,
                      letterSpacing: -0.4,
                    ),
                  ),
                  SizedBox(height: 8),
                  Text(
                    AppStrings.t(
                      'Checking image quality, denomination and readable numerals on this device.',
                    ),
                    textAlign: TextAlign.center,
                    style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                      color: isDark
                          ? AppColors.textSecondaryDark
                          : AppColors.textSecondaryLight,
                      height: 1.45,
                    ),
                  ),
                  SizedBox(height: 22),
                  ClipRRect(
                    borderRadius: BorderRadius.circular(99),
                    child: reduceMotion
                        ? const LinearProgressIndicator(minHeight: 5)
                        : AnimatedBuilder(
                            animation: _sweep,
                            builder: (context, _) => LinearProgressIndicator(
                              value: 0.28 + 0.64 * _sweep.value,
                              minHeight: 5,
                              backgroundColor: isDark
                                  ? AppColors.cardBorderDark
                                  : AppColors.cardBorderLight,
                              valueColor: const AlwaysStoppedAnimation(
                                AppColors.sky,
                              ),
                            ),
                          ),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
