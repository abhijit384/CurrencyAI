import '../../core/constants/recognition_constants.dart';
import '../../core/models/recognition_result.dart';
import '../tflite/tflite_service.dart';
import '../ocr/ocr_service.dart';

class CurrencyDecisionEngine {
  static RecognitionDecision evaluate({
    required TFLitePrediction? mlPrediction,
    required OCRResult? ocrResult,
    required String imagePath,
    bool mlAvailable = true,
  }) {
    // 1. Model Availability Check
    if (!mlAvailable || mlPrediction == null) {
      return RecognitionDecision(
        denomination: null,
        status: 'MODEL_UNAVAILABLE',
        confidence: 0.0,
        confidenceLevel: 'LOW',
        decisionSource: 'MODEL_UNAVAILABLE',
        reasonCodes: ['ML_UNAVAILABLE'],
        imagePath: imagePath,
      );
    }

    final topClass = mlPrediction.predictedClass;
    final confidence = mlPrediction.confidence;
    final scores = mlPrediction.scores;
    final margin = mlPrediction.margin;

    // 2. Priority ₹2000 Safety Veto
    final ocrHas2000 = ocrResult?.has2000Evidence ?? false;
    if (topClass == RecognitionConstants.unsupported2000 || ocrHas2000) {
      return RecognitionDecision(
        denomination: null,
        status: 'INVALID_CURRENCY_NOTE',
        confidence: confidence,
        confidenceLevel: confidence >= 0.85 ? 'HIGH' : 'MODERATE',
        decisionSource: topClass == RecognitionConstants.unsupported2000
            ? 'ML_UNSUPPORTED_2000'
            : 'OCR_UNSUPPORTED_2000',
        reasonCodes: [
          if (topClass == RecognitionConstants.unsupported2000)
            'ML_UNSUPPORTED_2000',
          if (ocrHas2000) 'OCR_UNSUPPORTED_2000',
        ],
        ocrNumerals: ocrResult?.detectedNumerals ?? const [],
        rawOcrText: ocrResult?.rawText ?? '',
        imagePath: imagePath,
        scores: scores,
      );
    }

    // 3. Specimen Note Check
    if (ocrResult?.isSpecimen == true) {
      return RecognitionDecision(
        denomination:
            RecognitionConstants.supportedDenominations.contains(topClass)
            ? topClass
            : null,
        status: 'RECOGNIZED',
        confidence: confidence,
        confidenceLevel: 'HIGH',
        decisionSource: 'SPECIMEN_DETECTED',
        securityAssessment: 'SPECIMEN',
        reasonCodes: ['SPECIMEN_MARKINGS_FOUND'],
        securityObservations: ['Specimen or sample text observed on the note.'],
        securityWarnings: [
          'This note is marked as sample/specimen and has no legal tender value.',
        ],
        ocrNumerals: ocrResult?.detectedNumerals ?? const [],
        rawOcrText: ocrResult?.rawText ?? '',
        imagePath: imagePath,
        scores: scores,
      );
    }

    // An explicit Children Bank marking identifies a novelty/play note. Keep
    // the locally recognized denomination, but report it as non-circulating.
    if (ocrResult?.isNoveltyNote == true &&
        RecognitionConstants.supportedDenominations.contains(topClass)) {
      return RecognitionDecision(
        denomination: topClass,
        status: 'RECOGNIZED',
        confidence: confidence,
        confidenceLevel: confidence >= 0.85 ? 'HIGH' : 'MODERATE',
        decisionSource: 'OCR_NOVELTY_NOTE_MARKING',
        securityAssessment: 'FAKE',
        reasonCodes: ['OCR_NOVELTY_NOTE_MARKING'],
        securityObservations: [
          'The printed CHILDREN BANK marking identifies this as a novelty note, not circulating currency.',
        ],
        securityWarnings: [
          'This visual assessment is automated and is not a guarantee of authenticity.',
        ],
        ocrNumerals: ocrResult?.detectedNumerals ?? const [],
        rawOcrText: ocrResult?.rawText ?? '',
        imagePath: imagePath,
        scores: scores,
      );
    }

    // 4. Background / Invalid Object (OTHER_INVALID)
    if (topClass == RecognitionConstants.otherInvalid) {
      return RecognitionDecision(
        denomination: null,
        status: 'NO_CURRENCY_DETECTED',
        confidence: confidence,
        confidenceLevel: confidence >= 0.85 ? 'HIGH' : 'MODERATE',
        decisionSource: 'TFLITE_OTHER_INVALID',
        reasonCodes: ['NO_BANKNOTE_FEATURES'],
        ocrNumerals: ocrResult?.detectedNumerals ?? const [],
        rawOcrText: ocrResult?.rawText ?? '',
        imagePath: imagePath,
        scores: scores,
      );
    }

    // 5. Supported Denomination Evaluation
    if (RecognitionConstants.supportedDenominations.contains(topClass)) {
      final ocrCandidate = ocrResult?.denominationCandidate;
      final ocrAgrees = ocrCandidate == topClass;
      final ocrConflicts = ocrCandidate != null && ocrCandidate != topClass;

      // Standalone High Confidence
      if (confidence >= RecognitionConstants.standaloneConfidenceThreshold &&
          margin >= 0.15) {
        if (!ocrConflicts) {
          return RecognitionDecision(
            denomination: topClass,
            status: 'RECOGNIZED',
            confidence: confidence,
            confidenceLevel: 'HIGH',
            decisionSource: 'TFLITE_HIGH_CONFIDENCE',
            reasonCodes: ['STANDALONE_CONFIDENT_PREDICTION'],
            ocrNumerals: ocrResult?.detectedNumerals ?? const [],
            rawOcrText: ocrResult?.rawText ?? '',
            imagePath: imagePath,
            scores: scores,
          );
        }
      }

      // Consensus Decision (Moderate Confidence with OCR Confirmation)
      if (confidence >= RecognitionConstants.consensusConfidenceThreshold &&
          margin >= RecognitionConstants.minConfidenceMargin &&
          ocrAgrees &&
          ocrResult?.detectedNumerals.length == 1 &&
          ocrResult?.detectedNumerals.single == topClass &&
          !(ocrResult?.has2000Evidence ?? false)) {
        return RecognitionDecision(
          denomination: topClass,
          status: 'RECOGNIZED',
          confidence: confidence,
          confidenceLevel: 'MODERATE',
          decisionSource: 'TFLITE_OCR_CONSENSUS',
          reasonCodes: ['TFLITE_AND_OCR_CONSENSUS'],
          ocrNumerals: ocrResult?.detectedNumerals ?? const [],
          rawOcrText: ocrResult?.rawText ?? '',
          imagePath: imagePath,
          scores: scores,
        );
      }

      // If conflicting or low margin
      if (confidence >= 0.65) {
        return RecognitionDecision(
          denomination: topClass,
          status: 'UNCERTAIN',
          confidence: confidence,
          confidenceLevel: 'LOW',
          decisionSource: 'LOW_MARGIN_OR_OCR_CONFLICT',
          reasonCodes: ['UNCERTAIN_CLASSIFICATION'],
          ocrNumerals: ocrResult?.detectedNumerals ?? const [],
          rawOcrText: ocrResult?.rawText ?? '',
          imagePath: imagePath,
          scores: scores,
        );
      }
    }

    // Default Fallback
    return RecognitionDecision(
      denomination: null,
      status: 'UNCERTAIN',
      confidence: confidence,
      confidenceLevel: 'LOW',
      decisionSource: 'UNKNOWN_STATE',
      reasonCodes: ['INSUFFICIENT_EVIDENCE'],
      ocrNumerals: ocrResult?.detectedNumerals ?? const [],
      rawOcrText: ocrResult?.rawText ?? '',
      imagePath: imagePath,
      scores: scores,
    );
  }
}
