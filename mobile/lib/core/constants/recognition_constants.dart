/// Recognition and TFLite Model Specifications
class RecognitionConstants {
  static const String modelAssetPath =
      'assets/models/currencyai_mobilenetv3_float16.tflite';
  static const String modelMetadataPath =
      'assets/models/currencyai_model_metadata.json';

  static const List<String> modelClasses = [
    '10',
    '20',
    '50',
    '100',
    '200',
    '500',
    'UNSUPPORTED_2000',
    'OTHER_INVALID',
  ];

  static const List<String> supportedDenominations = [
    '10',
    '20',
    '50',
    '100',
    '200',
    '500',
  ];

  static const String unsupported2000 = 'UNSUPPORTED_2000';
  static const String otherInvalid = 'OTHER_INVALID';

  // Model input tensor dimensions
  static const int inputWidth = 224;
  static const int inputHeight = 224;
  static const int inputChannels = 3;

  // Thresholds
  static const double standaloneConfidenceThreshold = 0.90;
  // Keep aligned with the established CurrencyAI fusion policy: a moderate
  // TFLite score is accepted only with a unique matching local OCR result and
  // a clear >= 0.15 separation from the next class.
  static const double consensusConfidenceThreshold = 0.55;
  static const double minConfidenceMargin = 0.15;
}
