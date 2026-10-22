import 'package:currencyai_flutter/services/decision/security_result_presentation.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  group('SecurityResultPresentation', () {
    test('maps a supported, explained visual consistency result to REAL', () {
      final result = SecurityResultPresentation.fromEvidence({
        'documentType': 'NORMAL_BANKNOTE',
        'denomination': 100,
        'securityAssessment': 'VISUALLY_CONSISTENT',
        'observations': [
          {
            'feature': 'ashoka_emblem',
            'status': 'PRESENT',
            'reason': 'The emblem placement matches the expected design.',
          },
        ],
      }, expectedDenomination: '100');

      expect(result.status, 'REAL');
      expect(result.reasons, [
        'The emblem placement matches the expected design.',
      ]);
      expect(result.internalAssessment, 'VISUALLY_CONSISTENT');
    });

    test('maps concrete suspicious evidence to FAKE with the reason', () {
      final result = SecurityResultPresentation.fromEvidence({
        'documentType': 'NORMAL_BANKNOTE',
        'denomination': 500,
        'securityAssessment': 'SUSPICIOUS',
        'suspiciousObservations': ['The issuer name is visibly misspelled.'],
      }, expectedDenomination: '500');

      expect(result.status, 'FAKE');
      expect(result.reasons, ['The issuer name is visibly misspelled.']);
    });

    test('keeps unsupported binary claims as unable to verify', () {
      final noPositiveReason = SecurityResultPresentation.fromEvidence({
        'documentType': 'NORMAL_BANKNOTE',
        'securityAssessment': 'VISUALLY_CONSISTENT',
        'observations': [],
      }, expectedDenomination: '100');
      final noSuspiciousReason = SecurityResultPresentation.fromEvidence({
        'documentType': 'NORMAL_BANKNOTE',
        'securityAssessment': 'SUSPICIOUS',
        'suspiciousObservations': [],
      }, expectedDenomination: '100');

      expect(noPositiveReason.status, 'UNABLE_TO_VERIFY');
      expect(noSuspiciousReason.status, 'UNABLE_TO_VERIFY');
    });

    test('does not turn a provider-only specimen guess into SPECIMEN', () {
      final falseSpecimen = SecurityResultPresentation.fromEvidence({
        'documentType': 'SPECIMEN_OR_SAMPLE',
        'securityAssessment': 'SUSPICIOUS',
        'suspiciousObservations': ['The note says CHILDREN BANK OF INDIA.'],
      }, expectedDenomination: '200');

      expect(falseSpecimen.status, 'FAKE');
      expect(
        SecurityResultPresentation.headingFor(falseSpecimen.status),
        'Why Fake',
      );
      expect(falseSpecimen.status, isNot('SPECIMEN'));
    });
    test('preserves specimen and denomination disagreement safeguards', () {
      final specimen = SecurityResultPresentation.fromEvidence(
        {
          'documentType': 'SPECIMEN_OR_SAMPLE',
          'securityAssessment': 'UNABLE_TO_VERIFY',
          'suspiciousObservations': ['SPECIMEN marking is visible.'],
        },
        expectedDenomination: '100',
        locallyConfirmedSpecimen: true,
      );
      final conflict = SecurityResultPresentation.fromEvidence({
        'documentType': 'NORMAL_BANKNOTE',
        'denomination': 500,
        'securityAssessment': 'VISUALLY_CONSISTENT',
        'observations': [
          {
            'status': 'PRESENT',
            'reason': 'A visible design feature is present.',
          },
        ],
      }, expectedDenomination: '100');

      expect(specimen.status, 'SPECIMEN');
      expect(
        SecurityResultPresentation.headingFor(specimen.status),
        'Why Specimen?',
      );
      expect(conflict.status, 'UNABLE_TO_VERIFY');
      expect(conflict.explanation, contains('disagreed'));
    });
  });
}
