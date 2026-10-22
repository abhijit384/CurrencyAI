import '../localization/app_strings.dart';

class RecognitionDecision {
  final String? denomination;
  final String status; // RECOGNIZED, INVALID_CURRENCY_NOTE, MULTIPLE_NOTES, INSUFFICIENT_IMAGE, etc.
  final double confidence;
  final String confidenceLevel; // HIGH, MODERATE, LOW
  final String decisionSource;
  final List<String> reasonCodes;
  final String? securityAssessment; // REAL, FAKE, SPECIMEN, UNABLE_TO_VERIFY, NOT_REQUESTED, ONLINE_UNAVAILABLE
  final List<String> securityObservations;
  final List<String> securityWarnings;
  final List<String> ocrNumerals;
  final String rawOcrText;
  final String? imagePath;
  final List<double>? scores;

  RecognitionDecision({
    this.denomination,
    required this.status,
    required this.confidence,
    required this.confidenceLevel,
    required this.decisionSource,
    this.reasonCodes = const [],
    this.securityAssessment,
    this.securityObservations = const [],
    this.securityWarnings = const [],
    this.ocrNumerals = const [],
    this.rawOcrText = '',
    this.imagePath,
    this.scores,
  });

  bool get isRecognized => status == 'RECOGNIZED' && denomination != null;
  bool get isUnsupported2000 => status == 'INVALID_CURRENCY_NOTE';
  bool get isNoCurrency => status == 'NO_CURRENCY_DETECTED';
  bool get isUncertain => status == 'UNCERTAIN';
  bool get isModelUnavailable => status == 'MODEL_UNAVAILABLE';
  bool get isMultipleNotes => status == 'MULTIPLE_NOTES';
  bool get isInsufficientImage => status == 'INSUFFICIENT_IMAGE';

  String get formattedTitle {
    if (isRecognized) {
      return switch (AppStrings.language) {
        'hi' => '₹' + denomination! + ' का नोट',
        'bn' => '₹' + denomination! + ' টাকার নোট',
        _ => '₹$denomination Banknote',
      };
    }
    final english = isUnsupported2000
        ? '₹2000 Note (Unsupported)'
        : isNoCurrency
        ? 'No Banknote Detected'
        : isUncertain
        ? 'Uncertain Recognition'
        : isModelUnavailable
        ? 'Model Unavailable'
        : isMultipleNotes
        ? 'Multiple Notes Detected'
        : isInsufficientImage
        ? 'Image Needs Adjustment'
        : 'Scanning Result';
    return AppStrings.t(english);
  }

  String get spokenSummary {
    if (isRecognized) {
      final level = AppStrings.t(confidenceLevel);
      final security =
          securityAssessment != null && securityAssessment != 'NOT_REQUESTED'
          ? AppStrings.t(securityAssessment!)
          : null;
      if (AppStrings.language == 'hi') {
        return '₹' +
            denomination! +
            ' रुपये का नोट पहचाना गया। विश्वास स्तर ' +
            level +
            ' है।' +
            (security == null ? '' : ' दृश्य सुरक्षा जाँच: ' + security + '।');
      }
      if (AppStrings.language == 'bn') {
        return '₹' +
            denomination! +
            ' টাকার নোট শনাক্ত হয়েছে। বিশ্বাসের মাত্রা ' +
            level +
            '।' +
            (security == null
                ? ''
                : ' দৃশ্য নিরাপত্তা যাচাই: ' + security + '।');
      }
      final sec = security == null
          ? ''
          : ' Visual security check shows ' + security + '.';
      return 'Recognized ' +
          denomination! +
          ' Rupees note with ' +
          confidenceLevel +
          ' confidence.' +
          sec;
    }
    final english = isUnsupported2000
        ? 'Two thousand rupee note detected. This denomination is officially withdrawn and unsupported.'
        : isNoCurrency
        ? 'No currency note detected. Please place an Indian currency note in view.'
        : isUncertain
        ? 'Could not verify note denomination with certainty. Please adjust lighting and hold steady.'
        : isMultipleNotes
        ? 'Multiple currency notes detected. Please scan one note at a time.'
        : isInsufficientImage
        ? 'The image needs better light, detail, or framing. Please scan the note again.'
        : 'Scanning completed.';
    return AppStrings.t(english);
  }

  RecognitionDecision copyWith({
    String? securityAssessment,
    List<String>? securityObservations,
    List<String>? securityWarnings,
  }) {
    return RecognitionDecision(
      denomination: denomination,
      status: status,
      confidence: confidence,
      confidenceLevel: confidenceLevel,
      decisionSource: decisionSource,
      reasonCodes: reasonCodes,
      securityAssessment: securityAssessment ?? this.securityAssessment,
      securityObservations: securityObservations ?? this.securityObservations,
      securityWarnings: securityWarnings ?? this.securityWarnings,
      ocrNumerals: ocrNumerals,
      rawOcrText: rawOcrText,
      imagePath: imagePath,
      scores: scores,
    );
  }
}
