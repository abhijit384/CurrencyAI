import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import 'authenticated_route.dart';
import '../features/auth/forgot_password_screen.dart';
import '../features/auth/login_screen.dart';
import '../features/auth/otp_verification_screen.dart';
import '../features/auth/oauth_callback_screen.dart';
import '../features/auth/profile_completion_screen.dart';
import '../features/auth/reset_password_screen.dart';
import '../features/auth/signup_screen.dart';
import '../features/auth/welcome_screen.dart';
import '../features/history/history_screen.dart';
import '../features/home/home_screen.dart';
import '../features/onboarding/onboarding_screen.dart';
import '../features/profile/profile_screen.dart';
import '../features/scanning/camera_scan_screen.dart';
import '../features/scanning/scan_result_screen.dart';
import '../features/settings/settings_screen.dart';
import '../features/support/customer_care_screen.dart';
import '../features/splash/splash_screen.dart';
import '../core/widgets/voice_route_announcer.dart';

CustomTransitionPage<T> _buildPageWithTransition<T>({
  required BuildContext context,
  required GoRouterState state,
  required Widget child,
}) {
  return CustomTransitionPage<T>(
    key: state.pageKey,
    child: VoiceRouteAnnouncer(routePath: state.matchedLocation, child: child),
    transitionDuration: const Duration(milliseconds: 280),
    reverseTransitionDuration: const Duration(milliseconds: 240),
    transitionsBuilder: (context, animation, secondaryAnimation, child) {
      if (MediaQuery.disableAnimationsOf(context)) return child;
      final curved = CurvedAnimation(
        parent: animation,
        curve: Curves.easeOutCubic,
      );
      return FadeTransition(
        opacity: curved,
        child: SlideTransition(
          position: Tween<Offset>(
            begin: const Offset(0.04, 0),
            end: Offset.zero,
          ).animate(curved),
          child: child,
        ),
      );
    },
  );
}

final appRouter = GoRouter(
  initialLocation: '/splash',
  observers: [currencyAiVoiceRouteObserver],
  routes: [
    GoRoute(path: '/splash', builder: (context, state) => const SplashScreen()),
    GoRoute(
      path: '/onboarding',
      pageBuilder: (context, state) => _buildPageWithTransition(
        context: context,
        state: state,
        child: const OnboardingScreen(),
      ),
    ),
    GoRoute(
      path: '/oauth/callback',
      pageBuilder: (context, state) {
        final extra = state.extra as Map<String, dynamic>? ?? {};
        return _buildPageWithTransition(
          context: context,
          state: state,
          child: OAuthCallbackScreen(
            code: extra['code'] as String?,
            error: extra['error'] as String?,
          ),
        );
      },
    ),
    GoRoute(
      path: '/welcome',
      pageBuilder: (context, state) => _buildPageWithTransition(
        context: context,
        state: state,
        child: const WelcomeScreen(),
      ),
    ),
    GoRoute(
      path: '/login',
      pageBuilder: (context, state) => _buildPageWithTransition(
        context: context,
        state: state,
        child: const LoginScreen(),
      ),
    ),
    GoRoute(
      path: '/signup',
      pageBuilder: (context, state) => _buildPageWithTransition(
        context: context,
        state: state,
        child: const SignupScreen(),
      ),
    ),
    GoRoute(
      path: '/otp',
      pageBuilder: (context, state) {
        final extra = state.extra as Map<String, dynamic>? ?? {};
        return _buildPageWithTransition(
          context: context,
          state: state,
          child: OtpVerificationScreen(
            purpose: extra['purpose'] as String? ?? 'login',
            challengeId: extra['challengeId'] as String? ?? '',
            emailHint: extra['emailHint'] as String? ?? '',
            expiresInSeconds: extra['expiresInSeconds'] as int? ?? 300,
          ),
        );
      },
    ),
    GoRoute(
      path: '/forgot-password',
      pageBuilder: (context, state) => _buildPageWithTransition(
        context: context,
        state: state,
        child: const ForgotPasswordScreen(),
      ),
    ),
    GoRoute(
      path: '/reset-password',
      pageBuilder: (context, state) {
        final extra = state.extra as Map<String, dynamic>? ?? {};
        return _buildPageWithTransition(
          context: context,
          state: state,
          child: ResetPasswordScreen(
            resetToken: extra['resetToken'] as String? ?? '',
          ),
        );
      },
    ),
    GoRoute(
      path: '/home',
      pageBuilder: (context, state) => _buildPageWithTransition(
        context: context,
        state: state,
        child: const AuthenticatedRoute(child: HomeScreen()),
      ),
    ),
    GoRoute(
      path: '/scan',
      pageBuilder: (context, state) => _buildPageWithTransition(
        context: context,
        state: state,
        child: const AuthenticatedRoute(child: CameraScanScreen()),
      ),
    ),
    GoRoute(
      path: '/scan/result',
      pageBuilder: (context, state) {
        final extra = state.extra as Map<String, dynamic>? ?? {};
        return _buildPageWithTransition(
          context: context,
          state: state,
          child: AuthenticatedRoute(
            child: ScanResultScreen(
              imagePath: extra['imagePath'] as String? ?? '',
            ),
          ),
        );
      },
    ),
    GoRoute(
      path: '/history',
      pageBuilder: (context, state) => _buildPageWithTransition(
        context: context,
        state: state,
        child: const AuthenticatedRoute(child: HistoryScreen()),
      ),
    ),
    GoRoute(
      path: '/settings',
      pageBuilder: (context, state) => _buildPageWithTransition(
        context: context,
        state: state,
        child: const AuthenticatedRoute(child: SettingsScreen()),
      ),
    ),
    GoRoute(
      path: '/profile/complete',
      pageBuilder: (context, state) => _buildPageWithTransition(
        context: context,
        state: state,
        child: const AuthenticatedRoute(child: ProfileCompletionScreen()),
      ),
    ),
    GoRoute(
      path: '/profile',
      pageBuilder: (context, state) => _buildPageWithTransition(
        context: context,
        state: state,
        child: const AuthenticatedRoute(child: ProfileScreen()),
      ),
    ),
    GoRoute(
      path: '/support',
      pageBuilder: (context, state) => _buildPageWithTransition(
        context: context,
        state: state,
        child: const AuthenticatedRoute(child: CustomerCareScreen()),
      ),
    ),
  ],
);
