import 'package:currencyai_flutter/core/models/user_model.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  group('UserModel profile completion', () {
    test('requires both a mobile number and DOB', () {
      final missing = UserModel(
        id: '1',
        name: 'A',
        email: 'a@example.com',
        emailVerified: true,
      );
      expect(missing.hasRequiredProfileDetails, isFalse);
      final phoneOnly = UserModel(
        id: '1',
        name: 'A',
        email: 'a@example.com',
        emailVerified: true,
        phoneNumber: '+919876543210',
      );
      expect(phoneOnly.hasRequiredProfileDetails, isFalse);
      final complete = UserModel(
        id: '1',
        name: 'A',
        email: 'a@example.com',
        emailVerified: true,
        phoneNumber: '+919876543210',
        dateOfBirth: '1990-01-02',
      );
      expect(complete.hasRequiredProfileDetails, isTrue);
    });
  });
}
