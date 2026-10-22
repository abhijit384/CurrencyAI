import 'package:currencyai_flutter/core/services/api_client.dart';
import 'package:currencyai_flutter/features/auth/auth_notifier.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  group('session restore error classification', () {
    test('clears a token only for explicit authorization rejection', () {
      expect(
        isRejectedSessionError(ApiException('expired', statusCode: 401)),
        isTrue,
      );
      expect(
        isRejectedSessionError(ApiException('forbidden', statusCode: 403)),
        isFalse,
      );
      expect(
        isRejectedSessionError(
          ApiException(
            'profile details required',
            statusCode: 401,
            code: 'PROFILE_DETAILS_REQUIRED',
          ),
        ),
        isFalse,
      );
      expect(
        isRejectedSessionError(ApiException('expired', code: 'TOKEN_EXPIRED')),
        isTrue,
      );
    });

    test('preserves a session on service and network failures', () {
      expect(
        isRejectedSessionError(ApiException('waking', statusCode: 503)),
        isFalse,
      );
      expect(
        isRejectedSessionError(ApiException('timeout', code: 'TIMEOUT')),
        isFalse,
      );
      expect(isRejectedSessionError(StateError('network')), isFalse);
    });
  });
}
