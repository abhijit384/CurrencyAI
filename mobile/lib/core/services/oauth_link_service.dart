import 'dart:async';

import 'package:app_links/app_links.dart';
import 'package:flutter/widgets.dart';

import '../../app/router.dart';

/// Receives the one-time OAuth grant link without logging the grant code.
class OAuthLinkService {
  OAuthLinkService._();
  static final OAuthLinkService instance = OAuthLinkService._();

  final AppLinks _links = AppLinks();
  StreamSubscription<Uri>? _subscription;
  final Set<String> _handledMarkers = <String>{};

  Future<void> initialize() async {
    _subscription ??= _links.uriLinkStream.listen(_handle, onError: (_) {});
    try {
      final initial = await _links.getInitialLink();
      if (initial != null) _handle(initial);
    } catch (_) {
      // A missing initial link is normal on a cold app launch.
    }
  }

  void _handle(Uri uri) {
    if (uri.scheme != 'currencyai' ||
        uri.host != 'auth' ||
        uri.path != '/callback') {
      return;
    }
    final code = uri.queryParameters['code'];
    final error = uri.queryParameters['error'];
    if ((code == null || code.isEmpty || code.length > 256) &&
        (error == null || error.isEmpty)) {
      return;
    }
    final marker = code ?? error!;
    if (!_handledMarkers.add(marker)) return;

    WidgetsBinding.instance.addPostFrameCallback((_) {
      appRouter.go(
        '/oauth/callback',
        extra: {
          if (code != null && code.isNotEmpty && code.length <= 256)
            'code': code,
          if (error != null && error.isNotEmpty) 'error': error,
        },
      );
    });
  }

  Future<void> dispose() async {
    await _subscription?.cancel();
    _subscription = null;
  }
}
