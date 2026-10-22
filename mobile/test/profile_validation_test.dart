import 'package:currencyai_flutter/core/profile_validation.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  group('Indian mobile normalization', () {
    test('accepts common formatting and returns one canonical form', () {
      for (final input in [
        '9876543210',
        '+91 9876543210',
        '+91-98765-43210',
        '(+91) 98765 43210',
      ]) {
        expect(ProfileValidation.normalizeIndianPhone(input), '+919876543210');
      }
    });

    test('rejects non-Indian and invalid-length phone numbers', () {
      expect(ProfileValidation.normalizeIndianPhone('1234567890'), isNull);
      expect(ProfileValidation.normalizeIndianPhone('+1 202 555 0100'), isNull);
      expect(ProfileValidation.normalizeIndianPhone('+91 987654321'), isNull);
    });
  });

  group('date of birth validation', () {
    final today = DateTime(2026, 10, 12);

    test('accepts a valid ISO calendar date without timezone conversion', () {
      expect(
        ProfileValidation.isValidDateOfBirth('2000-02-29', today: today),
        isTrue,
      );
    });

    test('rejects impossible, future, and ambiguous dates', () {
      expect(
        ProfileValidation.isValidDateOfBirth('2001-02-29', today: today),
        isFalse,
      );
      expect(
        ProfileValidation.isValidDateOfBirth('2026-10-13', today: today),
        isFalse,
      );
      expect(
        ProfileValidation.isValidDateOfBirth('12/10/2000', today: today),
        isFalse,
      );
    });
  });
}
