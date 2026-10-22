import 'package:flutter_test/flutter_test.dart';
import 'package:currencyai_flutter/services/decision/currency_decision_engine.dart';
import 'package:currencyai_flutter/services/tflite/tflite_service.dart';
import 'package:currencyai_flutter/services/ocr/ocr_service.dart';

void main() {
  group('CurrencyDecisionEngine Tests', () {
    test('Rejects ₹2000 with priority safety veto when ML predicts UNSUPPORTED_2000', () {
      final prediction = TFLitePrediction(
        predictedClass: 'UNSUPPORTED_2000',
        confidence: 0.94,
        scores: [0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.94, 0.06],
        margin: 0.88,
      );

      final decision = CurrencyDecisionEngine.evaluate(
        mlPrediction: prediction,
        ocrResult: null,
        imagePath: 'dummy.jpg',
      );

      expect(decision.status, 'INVALID_CURRENCY_NOTE');
      expect(decision.denomination, isNull);
      expect(decision.isUnsupported2000, isTrue);
    });

    test(
      'Rejects ₹2000 when OCR observes 2000 numerals even if ML is uncertain',
      () {
        final prediction = TFLitePrediction(
          predictedClass: '500',
          confidence: 0.55,
          scores: [0.0, 0.0, 0.0, 0.0, 0.0, 0.55, 0.40, 0.05],
          margin: 0.15,
        );

        final ocr = OCRResult(
          detectedNumerals: ['2000'],
          denominationCandidate: null,
          has2000Evidence: true,
          isSpecimen: false,
          rawText: 'RESERVE BANK OF INDIA 2000 RUPEES',
        );

        final decision = CurrencyDecisionEngine.evaluate(
          mlPrediction: prediction,
          ocrResult: ocr,
          imagePath: 'dummy.jpg',
        );

        expect(decision.status, 'INVALID_CURRENCY_NOTE');
        expect(decision.denomination, isNull);
      },
    );

    test(
      'reports an explicit Children Bank novelty note as FAKE, not SPECIMEN',
      () {
        final ocr = OCRService.parseRecognizedText(
          'CHILDREN BANK OF INDIA\n₹200',
        );
        final prediction = TFLitePrediction(
          predictedClass: '200',
          confidence: 0.93,
          scores: [0.0, 0.0, 0.0, 0.0, 0.93, 0.0, 0.0, 0.07],
          margin: 0.86,
        );

        final decision = CurrencyDecisionEngine.evaluate(
          mlPrediction: prediction,
          ocrResult: ocr,
          imagePath: 'dummy.jpg',
        );

        expect(ocr.isSpecimen, isFalse);
        expect(ocr.isNoveltyNote, isTrue);
        expect(decision.denomination, '200');
        expect(decision.securityAssessment, 'FAKE');
        expect(decision.securityObservations.single, contains('CHILDREN BANK'));
      },
    );
    test('Confirms high-confidence ₹500 banknote', () {
      final prediction = TFLitePrediction(
        predictedClass: '500',
        confidence: 0.96,
        scores: [0.0, 0.0, 0.0, 0.0, 0.0, 0.96, 0.0, 0.04],
        margin: 0.92,
      );

      final decision = CurrencyDecisionEngine.evaluate(
        mlPrediction: prediction,
        ocrResult: null,
        imagePath: 'dummy.jpg',
      );

      expect(decision.status, 'RECOGNIZED');
      expect(decision.denomination, '500');
      expect(decision.confidenceLevel, 'HIGH');
    });

    test(
      'resolves moderate ₹100 prediction when unique OCR evidence agrees',
      () {
        final prediction = TFLitePrediction(
          predictedClass: '100',
          confidence: 0.69785,
          scores: [0.01, 0.005, 0.01, 0.69785, 0.27395, 0.002, 0.0001, 0.0011],
          margin: 0.4239,
        );
        final ocr = OCRResult(
          detectedNumerals: ['100'],
          denominationCandidate: '100',
          has2000Evidence: false,
          isSpecimen: false,
          rawText: 'RESERVE BANK OF INDIA ₹100',
        );

        final decision = CurrencyDecisionEngine.evaluate(
          mlPrediction: prediction,
          ocrResult: ocr,
          imagePath: 'dummy.jpg',
        );

        expect(decision.status, 'RECOGNIZED');
        expect(decision.denomination, '100');
      },
    );

    test('keeps denomination uncertain when the model margin is too small', () {
      final prediction = TFLitePrediction(
        predictedClass: '100',
        confidence: 0.5516,
        scores: [0.005, 0.003, 0.006, 0.5516, 0.4259, 0.004, 0.002, 0.0025],
        margin: 0.1257,
      );
      final ocr = OCRResult(
        detectedNumerals: ['100'],
        denominationCandidate: '100',
        has2000Evidence: false,
        isSpecimen: false,
        rawText: 'RESERVE BANK OF INDIA ₹100',
      );

      final decision = CurrencyDecisionEngine.evaluate(
        mlPrediction: prediction,
        ocrResult: ocr,
        imagePath: 'dummy.jpg',
      );

      expect(decision.status, 'UNCERTAIN');
      expect(decision.denomination, isNull);
    });

    test('Detects specimen / sample banknote marking', () {
      final prediction = TFLitePrediction(
        predictedClass: '100',
        confidence: 0.92,
        scores: [0.0, 0.0, 0.0, 0.92, 0.0, 0.0, 0.0, 0.08],
        margin: 0.84,
      );

      final ocr = OCRResult(
        detectedNumerals: ['100'],
        denominationCandidate: '100',
        has2000Evidence: false,
        isSpecimen: true,
        rawText: 'SPECIMEN NOTE CHILDREN BANK 100',
      );

      final decision = CurrencyDecisionEngine.evaluate(
        mlPrediction: prediction,
        ocrResult: ocr,
        imagePath: 'dummy.jpg',
      );

      expect(decision.securityAssessment, 'SPECIMEN');
      expect(decision.reasonCodes, contains('SPECIMEN_MARKINGS_FOUND'));
    });

    test('Correctly flags OTHER_INVALID as NO_CURRENCY_DETECTED', () {
      final prediction = TFLitePrediction(
        predictedClass: 'OTHER_INVALID',
        confidence: 0.88,
        scores: [0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.88],
        margin: 0.80,
      );

      final decision = CurrencyDecisionEngine.evaluate(
        mlPrediction: prediction,
        ocrResult: null,
        imagePath: 'dummy.jpg',
      );

      expect(decision.status, 'NO_CURRENCY_DETECTED');
      expect(decision.denomination, isNull);
    });
  });
}
