import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../core/theme/app_colors.dart';
import '../features/auth/auth_notifier.dart';

/// Keeps scanner, history, settings, profile, and support behind account sign-in.
class AuthenticatedRoute extends ConsumerStatefulWidget {
  final Widget child;

  const AuthenticatedRoute({super.key, required this.child});

  @override
  ConsumerState<AuthenticatedRoute> createState() => _AuthenticatedRouteState();
}

class _AuthenticatedRouteState extends ConsumerState<AuthenticatedRoute> {
  @override
  void initState() {
    super.initState();
    final auth = ref.read(authProvider);
    if (!auth.isAuthenticated && !auth.isLoading) {
      unawaited(ref.read(authProvider.notifier).restoreSession());
    }
  }

  @override
  Widget build(BuildContext context) {
    final auth = ref.watch(authProvider);
    if (auth.isAuthenticated) {
      final user = auth.user;
      final needsProfile = user != null && !user.hasRequiredProfileDetails;
      final location = GoRouterState.of(context).matchedLocation;
      if (needsProfile && location != '/profile/complete') {
        WidgetsBinding.instance.addPostFrameCallback((_) {
          if (mounted) context.go('/profile/complete');
        });
        return const Scaffold(
          body: Center(
            child: CircularProgressIndicator(color: AppColors.primaryLight),
          ),
        );
      }
      return widget.child;
    }
    if (!auth.isLoading) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted &&
            GoRouterState.of(context).matchedLocation != '/welcome') {
          context.go('/welcome');
        }
      });
    }
    return Scaffold(
      body: Center(
        child: Semantics(
          liveRegion: true,
          label: 'Checking your CurrencyAI account session',
          child: const CircularProgressIndicator(color: AppColors.primaryLight),
        ),
      ),
    );
  }
}
