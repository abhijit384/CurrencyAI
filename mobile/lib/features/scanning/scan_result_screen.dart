import '../../core/localization/app_strings.dart';

import 'dart:convert';
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/models/history_model.dart';
import '../../core/models/recognition_result.dart';
import '../../core/services/api_client.dart';
import '../../core/services/haptics_service.dart';
import '../../core/services/voice_service.dart';
import '../../core/theme/app_colors.dart';
import '../../core/widgets/glass_card.dart';
import '../../core/widgets/primary_button.dart';
import '../../services/decision/currency_decision_engine.dart';
import '../../services/decision/security_result_presentation.dart';
import '../../services/image/scan_image_assessment.dart';
import '../../services/ocr/ocr_service.dart';
import '../../services/tflite/tflite_service.dart';
import '../history/history_notifier.dart';
import 'scan_processing_view.dart';

class ScanResultScreen extends ConsumerStatefulWidget {
  final String imagePath;

  const ScanResultScreen({super.key, required this.imagePath});

  @override
  ConsumerState<ScanResultScreen> createState() => _ScanResultScreenState();
}

class _ScanResultScreenState extends ConsumerState<ScanResultScreen> {
  bool _isProcessing = true;
  bool _isCheckingSecurity = false;
  RecognitionDecision? _decision;
  String? _securityStatus;
  String? _securityExplanation;
  List<String> _securityObservations = [];
  ScanImageAssessment? _imageAssessment;
  String? _analysisImagePath;
  TFLitePrediction? _mlPrediction;
  OCRResult? _ocrResult;
  bool _isSaving = false;
  bool _isSaved = false;
  final String _scanId = DateTime.now().microsecondsSinceEpoch.toRadixString(
    36,
  );

  String _spokenResultSummary(RecognitionDecision decision) {
    if (!decision.isRecognized) return decision.spokenSummary;
    final result = switch (_securityStatus) {
      'REAL' => AppStrings.t(
        'REAL. The visible features appear consistent with the note design.',
      ),
      'FAKE' => AppStrings.t('FAKE. Suspicious visual features were detected.'),
      'SPECIMEN' => AppStrings.t(
        'Specimen or sample note. It is not valid circulating currency.',
      ),
      _ => AppStrings.t(
        'Unable to verify whether the note is real or fake from this image.',
      ),
    };
    final reasons = _securityObservations.isNotEmpty
        ? _securityObservations
        : (_securityExplanation == null
              ? const <String>[]
              : [_securityExplanation!]);
    final localizedReasons = reasons.map(AppStrings.t).toList();
    final why = localizedReasons.isEmpty
        ? ''
        : ' ' + AppStrings.t('Why: ') + localizedReasons.join('. ');
    final prefix = switch (AppStrings.language) {
      'hi' => '₹' + decision.denomination! + ' रुपये का नोट। ',
      'bn' => '₹' + decision.denomination! + ' টাকার নোট। ',
      _ => '₹' + decision.denomination! + ' note. ',
    };
    return prefix +
        result +
        why +
        ' ' +
        AppStrings.t(
          'Automated visual assessment, not a guarantee of authenticity.',
        );
  }

  @override
  void initState() {
    super.initState();
    _runRecognitionPipeline();
  }

  Future<void> _runRecognitionPipeline() async {
    setState(() => _isProcessing = true);
    VoiceService.instance.speak('Analyzing note features.');

    try {
      // Correct orientation, assess quality/multiple notes, and create the
      // guide-shaped JPEG used consistently by both local recognition stages.
      final assessment = await ScanImageAssessment.prepare(widget.imagePath);
      _imageAssessment = assessment;
      _analysisImagePath = assessment.analysisImagePath;

      if (assessment.multipleNotesLikely || !assessment.acceptable) {
        final multiple = assessment.multipleNotesLikely;
        final decision = RecognitionDecision(
          denomination: null,
          status: multiple ? 'MULTIPLE_NOTES' : 'INSUFFICIENT_IMAGE',
          confidence: 0,
          confidenceLevel: 'LOW',
          decisionSource: multiple
              ? 'MULTIPLE_NOTE_CHECK'
              : 'IMAGE_QUALITY_CHECK',
          reasonCodes: assessment.reasonCodes,
          securityAssessment: 'UNABLE_TO_VERIFY',
          imagePath: widget.imagePath,
        );
        if (mounted) {
          setState(() {
            _decision = decision;
            _securityStatus = 'UNABLE_TO_VERIFY';
            _securityExplanation = multiple
                ? 'Online security analysis was skipped because more than one note may be in view.'
                : 'Online security analysis was skipped because the image needs clearer framing or lighting.';
            _isProcessing = false;
          });
        }
        VoiceService.instance.speak(decision.spokenSummary);
        return;
      }

      // TFLite contract remains float32 RGB 0..255 at 224x224.
      final mlPrediction = await TFLiteService.instance.predict(
        assessment.analysisImagePath,
      );
      final ocrResult = await OCRService.instance.processImage(
        assessment.analysisImagePath,
      );
      _mlPrediction = mlPrediction;
      _ocrResult = ocrResult;

      // 3. Fused Decision Engine evaluation
      final decision = CurrencyDecisionEngine.evaluate(
        mlPrediction: mlPrediction,
        ocrResult: ocrResult,
        imagePath: widget.imagePath,
        mlAvailable: mlPrediction != null,
      );

      // Don't expose the local fallback assessment while the cloud visual
      // assessment is still in progress. The spinner is the active state; only
      // publish UNABLE_TO_VERIFY after that request has actually failed.
      final canCheckOnlineSecurity =
          decision.isRecognized &&
          assessment.acceptable &&
          !assessment.multipleNotesLikely &&
          (decision.decisionSource == 'TFLITE_HIGH_CONFIDENCE' ||
              decision.decisionSource == 'TFLITE_OCR_CONSENSUS');

      setState(() {
        _securityStatus = canCheckOnlineSecurity
            ? null
            : decision.securityAssessment;
        _securityExplanation = null;
        _decision = decision.copyWith(
          securityAssessment: decision.securityAssessment ?? 'UNABLE_TO_VERIFY',
        );
        _isProcessing = false;
      });

      if (decision.isRecognized) {
        HapticsService.successPattern();
      } else {
        HapticsService.warning();
      }

      // Online authenticity analysis is supplementary and only runs when
      // local standalone evidence meets the production endpoint's threshold.
      if (canCheckOnlineSecurity) {
        await _checkOnlineSecurity(decision, ocrResult);
      } else if (decision.securityAssessment == 'FAKE') {
        if (mounted) {
          setState(() {
            _securityStatus = 'FAKE';
            _securityObservations = decision.securityObservations;
            _securityExplanation = null;
          });
        }
      } else if (decision.securityAssessment == 'SPECIMEN') {
        if (mounted) {
          setState(() {
            _securityStatus = 'SPECIMEN';
            _securityExplanation =
                'Local OCR detected specimen or sample markings.';
          });
        }
      } else if (mounted) {
        setState(() {
          _securityStatus = 'UNABLE_TO_VERIFY';
          _securityExplanation = decision.isRecognized
              ? 'Online analysis was not run because this scan did not meet its local evidence requirements.'
              : 'The denomination was not resolved with enough local evidence, so visual security analysis was not run.';
        });
      }

      final finalDecision = _decision ?? decision;
      final summary = _spokenResultSummary(finalDecision);
      VoiceService.instance.speak(summary);
    } catch (e) {
      debugPrint('[ScanResultScreen] Pipeline error: $e');
      if (mounted)
        setState(() {
          _isProcessing = false;
          _decision = RecognitionDecision(
            status: 'PROCESSING_ERROR',
            confidence: 0.0,
            confidenceLevel: 'LOW',
            decisionSource: 'PROCESSING_ERROR',
            securityAssessment: 'UNABLE_TO_VERIFY',
            reasonCodes: ['EXCEPTION_CAUGHT'],
            imagePath: widget.imagePath,
          );
        });
      VoiceService.instance.speak(
        'An error occurred during recognition. Please try scanning again.',
      );
    } finally {
      final prepared = _analysisImagePath;
      _analysisImagePath = null;
      if (prepared != null && prepared != widget.imagePath) {
        try {
          await File(prepared).delete();
        } catch (_) {
          // Cleanup must not overwrite a recognition result.
        }
      }
      if (widget.imagePath
          .split(Platform.pathSeparator)
          .last
          .startsWith('currencyai_import_')) {
        try {
          await File(widget.imagePath).delete();
        } catch (_) {}
      }
    }
  }

  Future<bool> _saveHistory(
    RecognitionDecision decision,
    TFLitePrediction? mlPrediction,
    OCRResult? ocrResult, {
    String? visualAssistance,
  }) async {
    final historyItem = HistoryItem(
      id: DateTime.now().millisecondsSinceEpoch.toString(),
      denomination: decision.denomination,
      confidenceLevel: decision.confidenceLevel,
      status: decision.status,
      predictionMode: 'on-device',
      createdAt: DateTime.now(),
      visualAssistance: visualAssistance ?? decision.spokenSummary,
      mlResult: mlPrediction == null
          ? null
          : {
              'className': mlPrediction.predictedClass,
              'confidence': mlPrediction.confidence,
              'margin': mlPrediction.margin,
            },
      ocrResult: ocrResult == null
          ? null
          : {
              'numerals': ocrResult.detectedNumerals,
              'candidate': ocrResult.denominationCandidate,
              'has2000': ocrResult.has2000Evidence,
              'isSpecimen': ocrResult.isSpecimen,
            },
      geminiResult: {
        'assessment': decision.securityAssessment ?? 'UNABLE_TO_VERIFY',
        'observations': decision.securityObservations,
        'warnings': decision.securityWarnings,
      },
    );
    try {
      await ref.read(historyProvider.notifier).addScanRecord(historyItem);
      return true;
    } catch (_) {
      // A history failure never changes the recognition or security result.
      return false;
    }
  }

  Future<void> _saveCurrentResult() async {
    final decision = _decision;
    if (decision == null || _isSaving || _isSaved || _isCheckingSecurity)
      return;
    setState(() => _isSaving = true);
    final saved = await _saveHistory(
      decision,
      _mlPrediction,
      _ocrResult,
      visualAssistance: _spokenResultSummary(decision),
    );
    if (!mounted) return;
    setState(() {
      _isSaving = false;
      _isSaved = saved;
    });
    final message = saved
        ? 'Scan result saved to history.'
        : 'Could not save this result. Check your connection and try again.';
    ScaffoldMessenger.of(context)
        .showSnackBar(SnackBar(content: Text(message)));
    VoiceService.instance.speak(message);
  }

  Future<void> _checkOnlineSecurity(
    RecognitionDecision decision,
    OCRResult? ocrResult,
  ) async {
    setState(() => _isCheckingSecurity = true);
    try {
      final assessment = _imageAssessment;
      final analysisPath = _analysisImagePath ?? widget.imagePath;
      if (assessment == null) throw StateError('IMAGE_ASSESSMENT_UNAVAILABLE');
      final file = File(analysisPath);
      final bytes = await file.readAsBytes();
      final base64Image = base64Encode(bytes);

      final result = await ApiClient.instance.checkVisualSecurity(
        denomination: decision.denomination!,
        confidence: decision.confidence,
        imageBase64: base64Image,
        width: assessment.width,
        height: assessment.height,
        imageWidth: assessment.width,
        imageHeight: assessment.height,
        scores: decision.scores,
        ocrEvidence:
            (ocrResult ??
                    OCRResult(
                      detectedNumerals: const [],
                      denominationCandidate: null,
                      has2000Evidence: false,
                      isSpecimen: false,
                      rawText: decision.rawOcrText,
                    ))
                .toSecurityPayload(
                  expectedDenomination: decision.denomination!,
                ),
        quality: assessment.quality,
        decisionSource: decision.decisionSource,
        scanId: _scanId,
      );

      if (result != null && mounted) {
        final evidence = result['evidence'] as Map<String, dynamic>?;
        final presentation = SecurityResultPresentation.fromEvidence(
          evidence,
          expectedDenomination: decision.denomination!,
          locallyConfirmedSpecimen: ocrResult?.isSpecimen ?? false,
        );

        setState(() {
          _securityStatus = presentation.status;
          _securityObservations = presentation.reasons;
          _securityExplanation = presentation.explanation;
          _decision = _decision?.copyWith(
            securityAssessment:
                presentation.internalAssessment ?? 'UNABLE_TO_VERIFY',
            securityObservations: presentation.reasons,
            securityWarnings: presentation.warnings,
          );
        });
      } else if (mounted) {
        setState(() {
          _securityStatus = 'UNABLE_TO_VERIFY';
          _securityExplanation = 'Online visual analysis was unavailable. Your locally recognized denomination has been kept.';
        });
      }
    } catch (e) {
      debugPrint(
        '[CurrencyAI Security Client] processing-error scanId=$_scanId',
      );
      if (mounted)
        setState(() {
          _securityStatus = 'UNABLE_TO_VERIFY';
          _securityExplanation = 'Online visual analysis could not be completed. Your locally recognized denomination has been kept.';
        });
    } finally {
      await ApiClient.instance.completeGeminiUsage(_scanId);
      if (mounted) setState(() => _isCheckingSecurity = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;

    if (_isProcessing) {
      return ScanProcessingView(imagePath: widget.imagePath);
    }

    final decision = _decision!;
    final denomColor = AppColors.getNoteColor(decision.denomination);

    return Scaffold(
      appBar: AppBar(
        title: Text(AppStrings.t('Recognition Result')),
        leading: IconButton(
          icon: const Icon(Icons.close_rounded),
          onPressed: () => context.go('/home'),
        ),
      ),
      body: SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 16),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              // Main Result Card
              Container(
                width: double.infinity,
                padding: const EdgeInsets.all(24),
                decoration: BoxDecoration(
                  gradient: decision.isRecognized
                      ? LinearGradient(
                          colors: [denomColor.withOpacity(0.9), denomColor],
                          begin: Alignment.topLeft,
                          end: Alignment.bottomRight,
                        )
                      : decision.isUnsupported2000
                      ? const LinearGradient(
                          colors: [Color(0xFFDC2626), Color(0xFFB91C1C)],
                        )
                      : LinearGradient(
                          colors: [Colors.grey.shade700, Colors.grey.shade800],
                        ),
                  borderRadius: BorderRadius.circular(28),
                  boxShadow: [
                    BoxShadow(
                      color: (decision.isRecognized ? denomColor : Colors.black)
                          .withOpacity(0.3),
                      blurRadius: 24,
                      offset: const Offset(0, 8),
                    ),
                  ],
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        const Spacer(),
                        Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 10,
                            vertical: 4,
                          ),
                          decoration: BoxDecoration(
                            color: Colors.black26,
                            borderRadius: BorderRadius.circular(12),
                          ),
                          child: Text(
                            '${(decision.confidence * 100).toStringAsFixed(1)}%',
                            style: const TextStyle(
                              fontSize: 12,
                              fontWeight: FontWeight.w700,
                              color: Colors.white,
                            ),
                          ),
                        ),
                      ],
                    ),
                    SizedBox(height: 20),
                    if (decision.isRecognized) ...[
                      Text(
                        '₹${decision.denomination}',
                        style: const TextStyle(
                          fontSize: 48,
                          fontWeight: FontWeight.w900,
                          color: Colors.white,
                          letterSpacing: -1,
                        ),
                      ),
                      SizedBox(height: 4),
                      Text(
                        AppStrings.t('Denomination identified'),
                        style: TextStyle(
                          fontSize: 16,
                          fontWeight: FontWeight.w600,
                          color: Color(0xFFE2E8F0),
                        ),
                      ),
                    ] else ...[
                      Text(
                        decision.formattedTitle,
                        style: const TextStyle(
                          fontSize: 26,
                          fontWeight: FontWeight.w800,
                          color: Colors.white,
                          letterSpacing: -0.5,
                        ),
                      ),
                      SizedBox(height: 6),
                      Text(
                        decision.isUnsupported2000
                            ? 'Withdrawn by RBI • Unsupported'
                            : 'Adjust angle or lighting to scan again',
                        style: const TextStyle(
                          fontSize: 14,
                          color: Color(0xFFE2E8F0),
                        ),
                      ),
                    ],
                  ],
                ),
              ),
              SizedBox(height: 24),

              // Keep the replay control concise; the assessment explanation is
              // already available below as readable text and is spoken on tap.
              Semantics(
                button: true,
                label: AppStrings.t(
                  'Replay the complete scan result and visual assessment',
                ),
                enabled: !_isCheckingSecurity,
                child: GlassCard(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 18,
                    vertical: 12,
                  ),
                  onTap: _isCheckingSecurity
                      ? null
                      : () {
                          VoiceService.instance.speak(
                            _spokenResultSummary(_decision ?? decision),
                            force: true,
                          );
                          HapticsService.light();
                        },
                  child: Row(
                    children: [
                      Container(
                        width: 38,
                        height: 38,
                        decoration: BoxDecoration(
                          color: AppColors.primaryLight.withOpacity(0.15),
                          shape: BoxShape.circle,
                        ),
                        child: const Icon(
                          Icons.volume_up_rounded,
                          color: AppColors.primary,
                          size: 22,
                        ),
                      ),
                      SizedBox(width: 14),
                      Expanded(
                        child: Text(
                          _isCheckingSecurity
                              ? 'Finalizing result…'
                              : 'Listen to full result again',
                          style: TextStyle(
                            fontSize: 14,
                            fontWeight: FontWeight.w600,
                            color: isDark
                                ? AppColors.textSecondaryDark
                                : AppColors.textSecondaryLight,
                          ),
                        ),
                      ),
                      const Icon(
                        Icons.replay_rounded,
                        size: 18,
                        color: AppColors.primary,
                      ),
                    ],
                  ),
                ),
              ),
              SizedBox(height: 20),

              // Visual Security Assessment Section
              Text(
                AppStrings.t('Currency Note Assessment'),
                style: TextStyle(
                  fontSize: 17,
                  fontWeight: FontWeight.w700,
                  color: isDark
                      ? AppColors.textPrimaryDark
                      : AppColors.textPrimaryLight,
                ),
              ),
              SizedBox(height: 10),
              GlassCard(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Icon(
                          _securityStatus == 'REAL'
                              ? Icons.verified_rounded
                              : _securityStatus == 'FAKE'
                              ? Icons.dangerous_rounded
                              : _securityStatus == 'SPECIMEN'
                              ? Icons.warning_rounded
                              : Icons.security_rounded,
                          color: _securityStatus == 'REAL'
                              ? AppColors.success
                              : _securityStatus == 'FAKE'
                              ? AppColors.error
                              : AppColors.warning,
                          size: 24,
                        ),
                        SizedBox(width: 10),
                        Expanded(
                          child: Text(
                            _isCheckingSecurity
                                ? 'Checking online security features...'
                                : _securityStatus != null
                                ? switch (_securityStatus) {
                                    'REAL' => 'REAL — visually consistent',
                                    'FAKE' =>
                                      'FAKE — suspicious features detected',
                                    'SPECIMEN' => 'SPECIMEN / SAMPLE NOTE',
                                    _ => 'UNABLE TO VERIFY',
                                  }
                                : 'Online security assessment not run',
                            style: const TextStyle(
                              fontSize: 15,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                        ),
                        if (_isCheckingSecurity)
                          SizedBox(
                            width: 16,
                            height: 16,
                            child: CircularProgressIndicator(strokeWidth: 2),
                          ),
                      ],
                    ),
                    SizedBox(height: 8),
                    Text(
                      AppStrings.t(
                        'Automated visual assessment — not a legal guarantee of authenticity.',
                      ),
                      style: TextStyle(
                        fontSize: 12,
                        fontStyle: FontStyle.italic,
                        color: AppColors.textMutedLight,
                      ),
                    ),
                    if (_securityExplanation != null) ...[
                      SizedBox(height: 8),
                      Text(
                        _securityExplanation!,
                        style: const TextStyle(fontSize: 13),
                      ),
                    ],
                    if (_securityStatus != null) ...[
                      SizedBox(height: 10),
                      Text(
                        switch (_securityStatus) {
                          'REAL' => 'Why Real',
                          'FAKE' => 'Why Fake',
                          'SPECIMEN' => AppStrings.t('Why Specimen?'),
                          _ => 'Why',
                        },
                        style: const TextStyle(
                          fontSize: 14,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    ],
                    if (_securityObservations.isNotEmpty) ...[
                      SizedBox(height: 10),
                      ..._securityObservations.map(
                        (obs) => Padding(
                          padding: const EdgeInsets.only(top: 4),
                          child: Row(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                AppStrings.t('• '),
                                style: TextStyle(fontWeight: FontWeight.bold),
                              ),
                              Expanded(
                                child: Text(
                                  obs,
                                  style: const TextStyle(fontSize: 13),
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                    ],
                  ],
                ),
              ),
              SizedBox(height: 20),

              // OCR Numerals Evidence
              if (decision.ocrNumerals.isNotEmpty) ...[
                Text(
                  AppStrings.t('OCR Numerals Identified'),
                  style: TextStyle(
                    fontSize: 17,
                    fontWeight: FontWeight.w700,
                    color: isDark
                        ? AppColors.textPrimaryDark
                        : AppColors.textPrimaryLight,
                  ),
                ),
                SizedBox(height: 10),
                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: decision.ocrNumerals.map((numeral) {
                    return Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 14,
                        vertical: 8,
                      ),
                      decoration: BoxDecoration(
                        color: isDark ? AppColors.cardDark : Colors.white,
                        borderRadius: BorderRadius.circular(12),
                        border: Border.all(
                          color: AppColors.primary.withOpacity(0.3),
                        ),
                      ),
                      child: Text(
                        '₹$numeral',
                        style: const TextStyle(
                          fontSize: 14,
                          fontWeight: FontWeight.w700,
                          color: AppColors.primary,
                        ),
                      ),
                    );
                  }).toList(),
                ),
                SizedBox(height: 24),
              ],

              // Captured Note Thumbnail
              ClipRRect(
                borderRadius: BorderRadius.circular(20),
                child: SizedBox(
                  width: double.infinity,
                  height: 180,
                  child: Image.file(File(widget.imagePath), fit: BoxFit.cover),
                ),
              ),
              SizedBox(height: 28),

              // Bottom Actions
              PrimaryButton(
                text: _isSaved
                    ? 'Result saved to history'
                    : _isCheckingSecurity
                    ? 'Finishing analysis...'
                    : 'Save Result',
                onPressed: _isSaved || _isCheckingSecurity || _isSaving
                    ? null
                    : _saveCurrentResult,
                isLoading: _isSaving,
                icon: _isSaved
                    ? Icons.check_circle_rounded
                    : Icons.save_rounded,
              ),
              SizedBox(height: 12),
              PrimaryButton(
                text: AppStrings.t('Scan Another Note'),
                onPressed: () {
                  context.pop();
                },
                icon: Icons.camera_alt_rounded,
              ),
              SizedBox(height: 12),
              PrimaryButton(
                text: AppStrings.t('Back to Home'),
                isSecondary: true,
                onPressed: () {
                  context.go('/home');
                },
                icon: Icons.home_rounded,
              ),
              SizedBox(height: 24),
            ],
          ),
        ),
      ),
    );
  }
}
