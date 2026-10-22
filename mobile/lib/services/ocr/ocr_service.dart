import 'package:flutter/foundation.dart';
import 'package:google_mlkit_text_recognition/google_mlkit_text_recognition.dart';

class OCRResult {
  final List<String> detectedNumerals;
  final String? denominationCandidate;
  final bool has2000Evidence;
  final bool isSpecimen;
  final bool isNoveltyNote;
  final String rawText;

  OCRResult({
    required this.detectedNumerals,
    this.denominationCandidate,
    required this.has2000Evidence,
    required this.isSpecimen,
    this.isNoveltyNote = false,
    required this.rawText,
  });

  /// Converts only locally parsed denomination evidence to the backend's
  /// structured OCR contract. A denomination is marked STRONG only when the
  /// parser found exactly one explicit denomination and it matches the local
  /// resolved denomination; ambiguous or missing evidence stays conservative.
  Map<String, dynamic> toSecurityPayload({
    required String expectedDenomination,
  }) {
    final parsedDenominations =
        detectedNumerals.map(int.tryParse).whereType<int>().toSet().toList()
          ..sort();
    final matchingSingleEvidence =
        !has2000Evidence &&
        denominationCandidate == expectedDenomination &&
        parsedDenominations.length == 1 &&
        parsedDenominations.single.toString() == expectedDenomination;
    final reliability = has2000Evidence
        ? 'STRONG'
        : matchingSingleEvidence
        ? 'STRONG'
        : parsedDenominations.length > 1
        ? 'CONFLICTING'
        : parsedDenominations.isEmpty
        ? 'NONE'
        : 'WEAK';
    final reliableDenominations = has2000Evidence
        ? <int>[2000]
        : matchingSingleEvidence
        ? <int>[parsedDenominations.single]
        : <int>[];
    final relevantLines = rawText
        .split(RegExp(r'[\r\n]+'))
        .map((line) => line.trim())
        .where((line) => line.isNotEmpty)
        .where(
          (line) => parsedDenominations.any((value) {
            final numeral = RegExp.escape(value.toString());
            return RegExp(
              r'(?:₹|\b(?:INR|RS\.?)\s*)' +
                  numeral +
                  r'\b|\b' +
                  numeral +
                  r'\s*(?:RUPEES?|RS\.?)\b|\b(?:RUPEES?|RS\.?)\s*' +
                  numeral +
                  r'\b|^' +
                  numeral +
                  r'$',
            ).hasMatch(line.toUpperCase());
          }),
        )
        .take(200)
        .toList();
    final evidence = <Map<String, dynamic>>[];
    for (final value in parsedDenominations) {
      final matchingLine = relevantLines.cast<String?>().firstWhere(
        (line) =>
            line != null &&
            RegExp(r'\b' + RegExp.escape(value.toString()) + r'\b')
                .hasMatch(line),
        orElse: () => null,
      );
      if (matchingLine != null) {
        evidence.add({
          'raw': matchingLine.substring(
            0,
            matchingLine.length > 100 ? 100 : matchingLine.length,
          ),
          'normalized': value.toString(),
          'type': matchingLine.contains('₹') ? 'SYMBOL_NUMERAL' : 'NUMERAL',
        });
      }
    }

    return {
      'rawText': rawText.substring(
        0,
        rawText.length > 12000 ? 12000 : rawText.length,
      ),
      'detectedNumerals': detectedNumerals.take(200).toList(),
      'denominationCandidate': has2000Evidence ? null : denominationCandidate,
      'confidenceOrNull': null,
      'unsupported2000Evidence': has2000Evidence,
      'denominationEvidence': {
        'detectedDenominations': parsedDenominations.take(7).toList(),
        'primaryDenomination': has2000Evidence
            ? null
            : int.tryParse(denominationCandidate ?? ''),
        'reliability': reliability,
        'confidence': null,
        'evidence': evidence.take(200).toList(),
        'reliableDenominations': reliableDenominations,
        'rawRelevantText': relevantLines,
        'reasonCodes': [
          if (has2000Evidence) 'EXPLICIT_UNSUPPORTED_2000',
          if (matchingSingleEvidence) 'EXPLICIT_UNIQUE_DENOMINATION',
          if (!has2000Evidence &&
              !matchingSingleEvidence &&
              parsedDenominations.length > 1)
            'CONFLICTING_EXPLICIT_DENOMINATIONS',
          if (parsedDenominations.isEmpty) 'NO_EXPLICIT_DENOMINATION',
        ],
      },
    };
  }
}

class OCRService {
  static final OCRService instance = OCRService._();
  OCRService._();

  final TextRecognizer _textRecognizer = TextRecognizer(
    script: TextRecognitionScript.latin,
  );

  /// Parses only denomination-like OCR evidence. A bare number is not enough:
  /// serial numbers and dates are common on notes and must not become a
  /// denomination or trigger the unsupported-₹2000 veto.
  @visibleForTesting
  static OCRResult parseRecognizedText(String rawText) {
    final text = _normalizeCurrencyDigits(rawText).toUpperCase();
    final explicit = <String>{};
    final lines = text.split(RegExp(r'[\r\n]+'));
    const supported = ['10', '20', '50', '100', '200', '500'];
    final all = [...supported, '2000'];

    bool isExplicit(String line, String value) {
      final escaped = RegExp.escape(value);
      // Currency markers and denomination wording establish context. Also
      // accept a line containing just the numeral (common on clean note OCR).
      final valueWithCurrency = RegExp(
        r'(?:₹|\b(?:INR|RS\.?))\s*' + escaped + r'\b',
      );
      final valueWithRupees = RegExp(
        r'\b' + escaped + r'\s*(?:RUPEES?|RS\.?)\b',
      );
      final rupeesWithValue = RegExp(
        r'\b(?:RUPEES?|RS\.?)\s*' + escaped + r'\b',
      );
      return line.trim() == value ||
          valueWithCurrency.hasMatch(line) ||
          valueWithRupees.hasMatch(line) ||
          rupeesWithValue.hasMatch(line);
    }

    for (final line in lines) {
      for (final value in all) {
        if (isExplicit(line, value)) explicit.add(value);
      }
    }

    final has2000 = explicit.contains('2000');
    final numeralEvidence = explicit.toList()
      ..sort((a, b) => int.parse(a).compareTo(int.parse(b)));
    final supportedEvidence = numeralEvidence
        .where(supported.contains)
        .toList();
    final candidate = !has2000 && supportedEvidence.length == 1
        ? supportedEvidence.single
        : null;
    // Novelty/counterfeit phrases such as "Children Bank" or "Full of Fun"
    // are suspicious, but they do not mean the note is a printed specimen.
    final isSpecimen = RegExp(r'\bSPECIMEN\b|\bSAMPLE\b').hasMatch(text);
    final isNoveltyNote = RegExp(r'\bCHILDREN\s+BANK(?:\s+OF\s+INDIA)?\b')
        .hasMatch(text);

    return OCRResult(
      detectedNumerals: numeralEvidence,
      denominationCandidate: candidate,
      has2000Evidence: has2000,
      isSpecimen: isSpecimen,
      isNoveltyNote: isNoveltyNote,
      rawText: rawText,
    );
  }

  static String _normalizeCurrencyDigits(String value) {
    const indicDigits = <String, String>{
      '०': '0',
      '१': '1',
      '२': '2',
      '३': '3',
      '४': '4',
      '५': '5',
      '६': '6',
      '७': '7',
      '८': '8',
      '९': '9',
      '০': '0',
      '১': '1',
      '২': '2',
      '৩': '3',
      '৪': '4',
      '৫': '5',
      '৬': '6',
      '৭': '7',
      '৮': '8',
      '৯': '9',
    };
    return value
        .split('')
        .map((character) => indicDigits[character] ?? character)
        .join();
  }

  Future<OCRResult?> processImage(String imagePath) async {
    try {
      final inputImage = InputImage.fromFilePath(imagePath);
      final recognizedText = await _textRecognizer.processImage(inputImage);

      final result = parseRecognizedText(recognizedText.text);
      debugPrint(
        '[OCRService] Detected denomination evidence: ${result.detectedNumerals}, candidate: ${result.denominationCandidate}, explicit ₹2000: ${result.has2000Evidence}, specimen: ${result.isSpecimen}',
      );
      return result;
    } catch (e) {
      debugPrint('[OCRService] OCR processing error: $e');
      return null;
    }
  }

  void dispose() {
    _textRecognizer.close();
  }
}
