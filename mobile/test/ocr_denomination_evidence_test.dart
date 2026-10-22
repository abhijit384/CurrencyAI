import 'package:flutter_test/flutter_test.dart';
import 'package:currencyai_flutter/services/ocr/ocr_service.dart';

void main() {
  group('OCR denomination evidence', () {
    test('does not infer a denomination from serial-number digits', () {
      final result = OCRService.parseRecognizedText(
        'RESERVE BANK OF INDIA\nSERIAL NO 104939 2000 98765',
      );

      expect(result.denominationCandidate, isNull);
      expect(result.has2000Evidence, isFalse);
    });

    test('recognizes a supported denomination beside a currency marker', () {
      final result = OCRService.parseRecognizedText(
        'RESERVE BANK OF INDIA\n₹100',
      );

      expect(result.denominationCandidate, '100');
      expect(result.has2000Evidence, isFalse);
    });

    test('marks contextual ₹2000 denomination as unsupported', () {
      final result = OCRService.parseRecognizedText(
        'RESERVE BANK OF INDIA\n2000 RUPEES',
      );

      expect(result.denominationCandidate, isNull);
      expect(result.has2000Evidence, isTrue);
    });

    test('does not choose between conflicting supported denominations', () {
      final result = OCRService.parseRecognizedText('₹100\n₹500');

      expect(result.denominationCandidate, isNull);
      expect(result.detectedNumerals, containsAll(['100', '500']));
    });

    test(
      'recognizes specimen text without inventing denomination evidence',
      () {
        final result = OCRService.parseRecognizedText(
          'SPECIMEN NOTE\nSERIAL 100923',
        );

        expect(result.isSpecimen, isTrue);
        expect(result.denominationCandidate, isNull);
      },
    );

    test('does not mistake a novelty note for a specimen marking', () {
      final result = OCRService.parseRecognizedText(
        'CHILDREN BANK OF INDIA FULL OF FUN ₹200',
      );

      expect(result.isSpecimen, isFalse);
      expect(result.isNoveltyNote, isTrue);
    });
    test('does not infer a novelty note from generic play wording alone', () {
      final result = OCRService.parseRecognizedText('FULL OF FUN ₹200');

      expect(result.isNoveltyNote, isFalse);
      expect(result.isSpecimen, isFalse);
    });
    test('normalizes Devanagari and Bengali digits in contextual evidence', () {
      final hindi = OCRService.parseRecognizedText('₹१००');
      final bengali = OCRService.parseRecognizedText('₹১০০');

      expect(hindi.denominationCandidate, '100');
      expect(bengali.denominationCandidate, '100');
    });
  });
}
