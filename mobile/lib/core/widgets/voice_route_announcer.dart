import 'dart:async';

import 'package:flutter/material.dart';

import '../services/voice_service.dart';

final RouteObserver<ModalRoute<dynamic>> currencyAiVoiceRouteObserver =
    RouteObserver<ModalRoute<dynamic>>();

/// Cancels speech from routes that are no longer visible and re-announces the
/// route that becomes visible again after Back navigation.
class VoiceRouteAnnouncer extends StatefulWidget {
  final String routePath;
  final Widget child;

  const VoiceRouteAnnouncer({
    required this.routePath,
    required this.child,
    super.key,
  });

  @override
  State<VoiceRouteAnnouncer> createState() => _VoiceRouteAnnouncerState();
}

class _VoiceRouteAnnouncerState extends State<VoiceRouteAnnouncer>
    with RouteAware {
  ModalRoute<dynamic>? _route;
  int _visibilityGeneration = 0;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    final route = ModalRoute.of(context);
    if (route != null && route != _route) {
      if (_route != null) currencyAiVoiceRouteObserver.unsubscribe(this);
      _route = route;
      currencyAiVoiceRouteObserver.subscribe(this, route);
    }
  }

  @override
  void didPushNext() {
    _visibilityGeneration++;
    unawaited(VoiceService.instance.stop());
  }

  @override
  void didPopNext() {
    final generation = ++_visibilityGeneration;
    unawaited(_announceVisibleRoute(generation));
  }

  Future<void> _announceVisibleRoute(int generation) async {
    await VoiceService.instance.stop();
    if (!mounted ||
        generation != _visibilityGeneration ||
        _route?.isCurrent != true) {
      return;
    }
    final announcement = _announcementFor(widget.routePath);
    if (announcement != null) await VoiceService.instance.speak(announcement);
  }

  String? _announcementFor(String path) => switch (path) {
    '/home' => 'Home screen. Choose Scan Currency to identify a banknote.',
    '/scan' =>
      'Currency scanner. Hold one banknote in front of the rear camera.',
    '/scan/result' => 'Scan result. The denomination and visual security assessment are shown here.',
    '/history' => 'Scan history. Explore your previous scans.',
    '/settings' => 'Settings and accessibility.',
    '/profile' => 'Profile and account details.',
    '/support' => 'Customer care. Ask CurrencyAI about scanning, your account, accessibility, or privacy.',
    '/login' => 'Log in. Enter your email address and password.',
    '/signup' => 'Create your CurrencyAI account.',
    '/welcome' => 'Welcome to CurrencyAI. Log in or create an account.',
    _ => null,
  };

  @override
  void dispose() {
    currencyAiVoiceRouteObserver.unsubscribe(this);
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => widget.child;
}
