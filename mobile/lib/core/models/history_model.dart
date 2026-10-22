class HistoryItem {
  final String id;
  final String? denomination;
  final String? confidenceLevel; // HIGH, MODERATE, LOW
  final String
  status; // RECOGNIZED, INVALID_CURRENCY_NOTE, NO_CURRENCY_DETECTED, etc.
  final String predictionMode; // on-device, backend, mock
  final DateTime createdAt;
  final String? visualAssistance;
  final Map<String, dynamic>? mlResult;
  final Map<String, dynamic>? ocrResult;
  final Map<String, dynamic>? geminiResult;

  HistoryItem({
    required this.id,
    this.denomination,
    this.confidenceLevel,
    required this.status,
    required this.predictionMode,
    required this.createdAt,
    this.visualAssistance,
    this.mlResult,
    this.ocrResult,
    this.geminiResult,
  });

  factory HistoryItem.fromJson(Map<String, dynamic> json) {
    DateTime parsedDate;
    try {
      final raw = json['createdAt'] ?? json['created_at'];
      if (raw is num) {
        parsedDate = DateTime.fromMillisecondsSinceEpoch(raw.toInt());
      } else if (raw is String) {
        parsedDate = DateTime.tryParse(raw) ?? DateTime.now();
      } else {
        parsedDate = DateTime.now();
      }
    } catch (_) {
      parsedDate = DateTime.now();
    }

    return HistoryItem(
      id: json['id'] as String? ?? '',
      denomination: json['denomination'] as String?,
      confidenceLevel:
          json['confidenceLevel'] as String? ??
          json['confidence_level'] as String?,
      status: json['status'] as String? ?? 'UNKNOWN',
      predictionMode:
          json['predictionMode'] as String? ??
          json['prediction_mode'] as String? ??
          'on-device',
      createdAt: parsedDate,
      visualAssistance:
          json['visualAssistance'] as String? ??
          json['visual_assistance'] as String?,
      mlResult:
          json['mlResult'] as Map<String, dynamic>? ??
          json['ml_result'] as Map<String, dynamic>?,
      ocrResult:
          json['ocrResult'] as Map<String, dynamic>? ??
          json['ocr_result'] as Map<String, dynamic>?,
      geminiResult:
          json['geminiResult'] as Map<String, dynamic>? ??
          json['gemini_result'] as Map<String, dynamic>?,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'denomination': denomination,
      'confidenceLevel': confidenceLevel,
      'status': status,
      'predictionMode': predictionMode,
      'visualAssistance': visualAssistance,
      if (mlResult != null) 'mlResult': mlResult,
      if (ocrResult != null) 'ocrResult': ocrResult,
      if (geminiResult != null) 'geminiResult': geminiResult,
    };
  }
}
