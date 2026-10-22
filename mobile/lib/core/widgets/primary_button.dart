import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../services/haptics_service.dart';
import '../theme/app_colors.dart';
import '../../features/settings/settings_notifier.dart';

class PrimaryButton extends ConsumerStatefulWidget {
  final String text;
  final VoidCallback? onPressed;
  final bool isLoading;
  final IconData? icon;
  final bool isSecondary;
  final double? width;
  final double height;
  final LinearGradient? gradient;

  const PrimaryButton({
    super.key,
    required this.text,
    this.onPressed,
    this.isLoading = false,
    this.icon,
    this.isSecondary = false,
    this.width,
    this.height = 56,
    this.gradient,
  });

  @override
  ConsumerState<PrimaryButton> createState() => _PrimaryButtonState();
}

class _PrimaryButtonState extends ConsumerState<PrimaryButton>
    with SingleTickerProviderStateMixin {
  late AnimationController _controller;
  late Animation<double> _scaleAnimation;

  @override
  void initState() {
    super.initState();
    _controller = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 120),
    );
    _scaleAnimation = Tween<double>(
      begin: 1.0,
      end: 0.96,
    ).animate(CurvedAnimation(parent: _controller, curve: Curves.easeInOut));
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  void _onTapDown(TapDownDetails _) {
    if (widget.onPressed != null && !widget.isLoading) {
      _controller.forward();
      HapticsService.light();
    }
  }

  void _onTapUp(TapUpDetails _) {
    if (widget.onPressed != null && !widget.isLoading) {
      _controller.reverse();
    }
  }

  void _onTapCancel() {
    _controller.reverse();
  }

  @override
  Widget build(BuildContext context) {
    final isEnabled = widget.onPressed != null && !widget.isLoading;
    final reduceMotion =
        MediaQuery.disableAnimationsOf(context) ||
        ref.watch(
          settingsProvider.select((settings) => settings.reducedMotion),
        );
    final foreground = widget.isSecondary
        ? Theme.of(context).colorScheme.onSurface
        : const Color(0xFF15332F);

    return Semantics(
      button: true,
      enabled: isEnabled,
      label: widget.text,
      child: AnimatedBuilder(
        animation: _scaleAnimation,
        builder: (context, child) {
          final scale = reduceMotion ? 1.0 : _scaleAnimation.value;
          return Transform.translate(
            offset: Offset(0, reduceMotion ? 0 : 3 * (1 - scale)),
            child: Transform.scale(scale: scale, child: child),
          );
        },
        child: SizedBox(
          width: widget.width ?? double.infinity,
          height: widget.height,
          child: Material(
            color: Colors.transparent,
            borderRadius: BorderRadius.circular(19),
            child: InkWell(
              onTap: isEnabled ? widget.onPressed : null,
              onTapDown: _onTapDown,
              onTapUp: _onTapUp,
              onTapCancel: _onTapCancel,
              borderRadius: BorderRadius.circular(19),
              child: Ink(
                decoration: BoxDecoration(
                  gradient: widget.isSecondary
                      ? null
                      : (isEnabled
                            ? widget.gradient ?? AppColors.buttonGradient
                            : LinearGradient(
                                colors: [
                                  Colors.grey.shade400,
                                  Colors.grey.shade500,
                                ],
                              )),
                  color: widget.isSecondary
                      ? Theme.of(context).colorScheme.surface
                            .withValues(alpha: 0.82)
                      : null,
                  borderRadius: BorderRadius.circular(19),
                  border: Border.all(
                    color: widget.isSecondary
                        ? AppColors.violet.withValues(alpha: 0.3)
                        : Colors.white.withValues(alpha: 0.52),
                    width: 1.15,
                  ),
                  boxShadow: widget.isSecondary || !isEnabled
                      ? [
                          BoxShadow(
                            color: AppColors.blue.withValues(alpha: 0.055),
                            blurRadius: 14,
                            offset: const Offset(0, 5),
                          ),
                        ]
                      : [
                          BoxShadow(
                            color: AppColors.primary.withValues(alpha: 0.18),
                            blurRadius: 20,
                            offset: const Offset(0, 8),
                          ),
                          BoxShadow(
                            color: AppColors.coral.withValues(alpha: 0.08),
                            blurRadius: 14,
                            offset: const Offset(4, 3),
                          ),
                        ],
                ),
                child: Stack(
                  children: [
                    Positioned.fill(
                      child: IgnorePointer(
                        child: DecoratedBox(
                          decoration: BoxDecoration(
                            borderRadius: BorderRadius.circular(19),
                            gradient: LinearGradient(
                              colors: [
                                Colors.white.withValues(
                                  alpha: widget.isSecondary ? 0.46 : 0.30,
                                ),
                                Colors.white.withValues(alpha: 0),
                              ],
                              begin: Alignment.topCenter,
                              end: Alignment.center,
                            ),
                          ),
                        ),
                      ),
                    ),
                    Center(
                      child: widget.isLoading
                          ? SizedBox(
                              width: 24,
                              height: 24,
                              child: CircularProgressIndicator(
                                strokeWidth: 2.5,
                                valueColor: AlwaysStoppedAnimation<Color>(
                                  foreground,
                                ),
                              ),
                            )
                          : Row(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                if (widget.icon != null) ...[
                                  Icon(
                                    widget.icon,
                                    color: foreground,
                                    size: 20,
                                  ),
                                  const SizedBox(width: 10),
                                ],
                                Flexible(
                                  child: Text(
                                    widget.text,
                                    textAlign: TextAlign.center,
                                    style: TextStyle(
                                      fontSize: 16,
                                      fontWeight: FontWeight.w700,
                                      color: foreground,
                                      letterSpacing: 0.15,
                                    ),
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
      ),
    );
  }
}
