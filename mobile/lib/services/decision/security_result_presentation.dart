/// Converts the backend's visual-only assessment into concise UI copy.
/// This layer does not perform denomination or authenticity inference.
class SecurityResultPresentation {
  final String status;
  final String? internalAssessment;
  final List<String> reasons;
  final List<String> warnings;
  final String? explanation;

  const SecurityResultPresentation({
    required this.status,
    required this.internalAssessment,
    required this.reasons,
    required this.warnings,
    required this.explanation,
  });

  factory SecurityResultPresentation.fromEvidence(
    Map<String, dynamic>? evidence, {
    required String expectedDenomination,
    bool locallyConfirmedSpecimen = false,
  }) {
    final documentType = evidence?['documentType']?.toString();
    final rawAssessment =
        evidence?['securityAssessment']?.toString() ??
        evidence?['assessment']?.toString();
    final responseDenomination = evidence?['denomination'];
    final denominationMatches =
        responseDenomination == null ||
        responseDenomination.toString() == expectedDenomination;
    // Provider document classification is not sufficient to call an item a
    // specimen. Require the independent local OCR marker; otherwise continue
    // through the regular evidence-based suspicious/uncertain mapping.
    final specimen = locallyConfirmedSpecimen;
    final normalDocument =
        documentType == 'NORMAL_BANKNOTE' ||
        (documentType == 'SPECIMEN_OR_SAMPLE' && !locallyConfirmedSpecimen);

    var status = specimen
        ? 'SPECIMEN'
        : !normalDocument || !denominationMatches
        ? 'UNABLE_TO_VERIFY'
        : switch (rawAssessment) {
            'REAL' || 'VISUALLY_CONSISTENT' => 'REAL',
            'FAKE' || 'SUSPICIOUS' => 'FAKE',
            _ => 'UNABLE_TO_VERIFY',
          };

    final positive = _reasons(evidence?['observations'], positive: true);
    var suspicious = <String>[
      ..._reasons(evidence?['suspiciousObservations'], positive: false),
      ..._reasons(evidence?['suspiciousEvidence'], positive: false),
    ];
    if (suspicious.isEmpty) {
      suspicious = _reasons(evidence?['observations'], positive: false);
    }
    final warnings = _stringList(
      evidence?['warnings'] ?? evidence?['limitations'],
    ).take(3).toList();

    // Do not show a binary conclusion without concrete supporting reasons.
    if ((status == 'REAL' && positive.isEmpty) ||
        (status == 'FAKE' && suspicious.isEmpty)) {
      status = 'UNABLE_TO_VERIFY';
    }

    final reasons = switch (status) {
      'REAL' => positive,
      'FAKE' || 'SPECIMEN' => suspicious.isNotEmpty ? suspicious : positive,
      _ => warnings,
    }.take(3).toList();

    final explanation = switch (status) {
      'UNABLE_TO_VERIFY' when !denominationMatches => 'The visual analysis disagreed with the locally recognized denomination, so no real/fake conclusion was made.',
      'UNABLE_TO_VERIFY' when documentType == 'UNKNOWN' =>
        'The image could not be confirmed as a normal banknote.',
      'UNABLE_TO_VERIFY'
          when rawAssessment == 'VISUALLY_CONSISTENT' && positive.isEmpty =>
        'The analysis did not provide supporting visual observations for a real result.',
      'UNABLE_TO_VERIFY'
          when rawAssessment == 'SUSPICIOUS' && suspicious.isEmpty =>
        'The analysis did not provide a specific suspicious feature to explain a fake result.',
      'UNABLE_TO_VERIFY' when warnings.isNotEmpty => warnings.first,
      'UNABLE_TO_VERIFY' => 'The visual check could not assess enough visible features. Your locally recognized denomination has been kept.',
      'SPECIMEN' when reasons.isEmpty => 'This item is marked as a specimen or sample, not circulating currency.',
      _ => null,
    };

    return SecurityResultPresentation(
      status: status,
      internalAssessment: rawAssessment,
      reasons: reasons,
      warnings: warnings,
      explanation: explanation,
    );
  }

  static String headingFor(String? status) => switch (status) {
    'REAL' => 'Why Real',
    'FAKE' => 'Why Fake',
    'SPECIMEN' => 'Why Specimen?',
    _ => 'Why',
  };

  static List<String> _reasons(dynamic value, {required bool positive}) {
    if (value is! List) return const [];
    final reasons = <String>[];
    for (final item in value) {
      if (item is String) {
        if (!positive && item.trim().isNotEmpty) reasons.add(item.trim());
        continue;
      }
      if (item is! Map) continue;
      final status = item['status']?.toString().toUpperCase();
      final feature = item['feature']?.toString().toLowerCase();
      final relevant = positive
          ? status == 'PRESENT'
          : status == 'ABSENT' ||
                status == 'INCONSISTENT' ||
                (feature == 'reproduction_artifacts' && status == 'PRESENT');
      final reason = item['reason'];
      if (relevant && reason is String && reason.trim().isNotEmpty) {
        reasons.add(reason.trim());
      }
    }
    return reasons.take(3).toList();
  }

  static List<String> _stringList(dynamic value) {
    if (value is! List) return const [];
    return value
        .whereType<String>()
        .map((text) => text.trim())
        .where((text) => text.isNotEmpty)
        .toList();
  }
}
