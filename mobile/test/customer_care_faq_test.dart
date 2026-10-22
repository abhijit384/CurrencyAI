import 'package:flutter_test/flutter_test.dart';
import 'package:currencyai_flutter/features/support/customer_care_faq.dart';

void main() {
  group('CustomerCareFaq', () {
    test(
      'answers common scan questions without requiring a support ticket',
      () {
        final answer = CustomerCareFaq.answerFor(
          'How do I scan currency?',
          language: 'en',
        );

        expect(answer, isNotNull);
        expect(answer, contains('one complete note'));
      },
    );

    test('answers common questions in the selected supported language', () {
      final hindi = CustomerCareFaq.answerFor(
        'कौन से नोट समर्थित हैं?',
        language: 'hi',
      );
      final bengali = CustomerCareFaq.answerFor(
        'কোন নোট সমর্থিত?',
        language: 'bn',
      );

      expect(hindi, contains('₹500'));
      expect(bengali, contains('₹৫০০'));
    });

    test('does not pre-answer an unknown issue', () {
      expect(
        CustomerCareFaq.answerFor(
          'The settings screen freezes after I save this unusual configuration',
          language: 'en',
        ),
        isNull,
      );
    });
  });
}
