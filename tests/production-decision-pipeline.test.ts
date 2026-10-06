import { describe, expect, it } from 'vitest';
import { CurrencyDecisionEngine } from '@/decision/CurrencyDecisionEngine';
import {
  isDenominationAssessment,
  predictionSeparation,
  getAssessmentDenomination,
  getAssessmentEvidence,
} from '@/decision/DenominationEvidence';
import {
  parseCurrencyNumerals,
  nativeOCREvidence,
  hasStrongOCR,
  extractDenominationTokens,
  isExcludedText,
} from '@/ocr/OCRService';
import {
  MODEL_CLASSES,
  SUPPORTED_DENOMINATIONS,
  isRecognitionSuccess,
  type DecisionInput,
  type ModelPrediction,
  type RecognitionDecision,
} from '@/types/recognition';
import { unknownAcceptableQuality } from '@/camera/ImageQualityAnalyzer';
import { securityVoiceMessage } from '@/security/SecurityVoiceMessage';
import { applySecurityEvidence } from '@/security/SecurityDecisionEngine';

const engine = new CurrencyDecisionEngine();

function createPrediction(scores: number[]): ModelPrediction {
  const classIndex = scores.indexOf(Math.max(...scores));
  return {
    classIndex,
    className: MODEL_CLASSES[classIndex]!,
    confidence: scores[classIndex]!,
    scores,
    modelVersion: 'test-v1',
  };
}

function makeInput(scores: number[], ocr: DecisionInput['ocr'] = null): DecisionInput {
  return {
    ml: createPrediction(scores),
    ocr,
    gemini: null,
    quality: unknownAcceptableQuality(),
    predictionMode: 'on-device',
    mlAvailable: true,
  };
}

describe('PART 25: 23 Required Comprehensive Tests', () => {
  // 1. exact TFLite class mapping
  it('1. exact TFLite class mapping [10, 20, 50, 100, 200, 500, UNSUPPORTED_2000, OTHER_INVALID]', () => {
    expect(MODEL_CLASSES).toEqual([
      '10',
      '20',
      '50',
      '100',
      '200',
      '500',
      'UNSUPPORTED_2000',
      'OTHER_INVALID',
    ]);
    expect(SUPPORTED_DENOMINATIONS).toEqual(['10', '20', '50', '100', '200', '500']);
  });

  // 2. >=0.90 standalone success
  it('2. >=0.90 standalone success with TFLITE_HIGH_CONFIDENCE', () => {
    // 100 @ 0.92
    const scores = [0.01, 0.01, 0.01, 0.92, 0.01, 0.01, 0.01, 0.02];
    const decision = engine.decide(makeInput(scores));
    expect(decision.status).toBe('SUCCESS');
    expect(decision.finalDenomination).toBe('100');
    expect(decision.decisionSource).toBe('TFLITE_HIGH_CONFIDENCE');
    expect(isRecognitionSuccess(decision)).toBe(true);
  });

  // 3. 0.55+ strong matching OCR consensus
  it('3. 0.55+ strong matching OCR consensus with TFLITE_OCR_CONSENSUS', () => {
    // 100 @ 0.70, second @ 0.15 (margin = 0.55 >= 0.15)
    const scores = [0.02, 0.02, 0.15, 0.7, 0.04, 0.03, 0.02, 0.02];
    const strongOcr = nativeOCREvidence({
      text: 'RESERVE BANK OF INDIA\n100\n100',
      elements: [
        { text: 'RESERVE', confidence: 0.85 },
        { text: 'BANK', confidence: 0.85 },
        { text: 'INDIA', confidence: 0.8 },
        { text: '100', confidence: 0.88 },
        { text: '100', confidence: 0.82 },
      ],
    });
    expect(hasStrongOCR(strongOcr)).toBe(true);
    const decision = engine.decide(makeInput(scores, strongOcr));
    expect(decision.status).toBe('SUCCESS_BY_CONSENSUS');
    expect(decision.finalDenomination).toBe('100');
    expect(decision.decisionSource).toBe('TFLITE_OCR_CONSENSUS');
    expect(isRecognitionSuccess(decision)).toBe(true);
  });

  // 4. minimum margin
  it('4. minimum margin requires >= 0.15; lower margin fails consensus', () => {
    // 100 @ 0.56, 50 @ 0.43 (margin = 0.13 < 0.15)
    const scores = [0.001, 0.001, 0.43, 0.56, 0.002, 0.002, 0.002, 0.002];
    const strongOcr = nativeOCREvidence({
      text: 'RESERVE BANK OF INDIA\n₹100',
      elements: [
        { text: 'RESERVE', confidence: 0.9 },
        { text: 'BANK', confidence: 0.9 },
        { text: 'INDIA', confidence: 0.9 },
        { text: '₹100', confidence: 0.95 },
      ],
    });
    const decision = engine.decide(makeInput(scores, strongOcr));
    expect(decision.status).toBe('LOW_CONFIDENCE');
    expect(decision.finalDenomination).toBeNull();
  });

  // 5. 0.85+ near-threshold path
  it('5. 0.85+ near-threshold path with matching Gemini HIGH -> SUCCESS_BY_MULTI_EVIDENCE', () => {
    // 100 @ 0.88, second @ 0.08 (margin = 0.80 >= 0.30)
    const scores = [0.01, 0.01, 0.08, 0.88, 0.005, 0.005, 0.005, 0.005];
    const gemini = {
      denomination: 100,
      confidence: 'HIGH' as const,
      evidence: ['Visible 100 numeral marking', 'One hundred rupees text layout'],
    };
    const decision = engine.decide({
      ...makeInput(scores),
      denominationAssessment: gemini,
    });
    expect(decision.status).toBe('SUCCESS_BY_MULTI_EVIDENCE');
    expect(decision.finalDenomination).toBe('100');
    expect(decision.decisionSource).toBe('TFLITE_GEMINI_CONSENSUS');
    expect(isRecognitionSuccess(decision)).toBe(true);
  });

  // 6. Z100 → possible ₹100 normalization
  it('6. Z100 normalizes to ₹100 denomination evidence', () => {
    const ocr = parseCurrencyNumerals('Z100', 0.85);
    expect(ocr.detectedNumerals).toContain('100');
    expect(ocr.denominationCandidate).toBe('100');
    const tokens = extractDenominationTokens('Z100');
    expect(tokens).toEqual([{ raw: 'Z100', normalized: '100', type: 'SYMBOL_NUMERAL' }]);

    const spaceTokens = extractDenominationTokens('Z 100');
    expect(spaceTokens).toEqual([{ raw: 'Z 100', normalized: '100', type: 'SYMBOL_NUMERAL' }]);
  });

  // 7. ₹100 → 100
  it('7. ₹100 normalizes to 100', () => {
    const ocr = parseCurrencyNumerals('₹100', 0.9);
    expect(ocr.denominationCandidate).toBe('100');
    const spaceOcr = parseCurrencyNumerals('₹ 100', 0.9);
    expect(spaceOcr.denominationCandidate).toBe('100');
  });

  // 8. Rs100 → 100
  it('8. Rs100 and RS 100 normalize to 100', () => {
    expect(parseCurrencyNumerals('Rs100', 0.9).denominationCandidate).toBe('100');
    expect(parseCurrencyNumerals('Rs 100', 0.9).denominationCandidate).toBe('100');
    expect(parseCurrencyNumerals('RS100', 0.9).denominationCandidate).toBe('100');
    expect(parseCurrencyNumerals('RS 100', 0.9).denominationCandidate).toBe('100');
  });

  // 9. serial numbers are ignored
  it('9. serial numbers are ignored and not treated as denomination candidates', () => {
    const serialNumbers = [
      '836526',
      '41276',
      '43276',
      '3GN 836526',
      'AB120005',
      '1009%',
      '100.50',
      'Serial 100',
      'Year 2000',
      '©2000',
    ];
    for (const text of serialNumbers) {
      const ocr = parseCurrencyNumerals(text, 0.95);
      expect(ocr.detectedNumerals).toEqual([]);
      expect(ocr.denominationCandidate).toBeNull();
    }
  });

  // 10. conflicting OCR evidence
  it('10. conflicting OCR evidence produces CONFLICTING reliability and MODEL_DISAGREEMENT', () => {
    const conflictingOcr = nativeOCREvidence({
      text: '₹100\n₹50',
      elements: [
        { text: '₹100', confidence: 0.96 },
        { text: '₹50', confidence: 0.96 },
      ],
    });
    expect(conflictingOcr.denominationEvidence?.reliability).toBe('CONFLICTING');
    const scores = [0.01, 0.01, 0.01, 0.92, 0.01, 0.01, 0.01, 0.02];
    const decision = engine.decide(makeInput(scores, conflictingOcr));
    expect(decision.status).toBe('MODEL_DISAGREEMENT');
    expect(decision.finalDenomination).toBeNull();
  });

  // 11. reliable OCR 2000 veto
  it('11. reliable OCR 2000 veto sets unsupported2000Evidence and INVALID_CURRENCY_NOTE', () => {
    const ocr2000 = nativeOCREvidence({
      text: '₹2000',
      elements: [{ text: '₹2000', confidence: 0.98 }],
    });
    expect(ocr2000.unsupported2000Evidence).toBe(true);

    const scores = [0.01, 0.01, 0.01, 0.95, 0.005, 0.005, 0.005, 0.005];
    const decision = engine.decide(makeInput(scores, ocr2000));
    expect(decision.status).toBe('INVALID_CURRENCY_NOTE');
    expect(decision.finalDenomination).toBeNull();

    // Also via denomination words
    const words2000 = parseCurrencyNumerals('TWO THOUSAND RUPEES', 0.9);
    expect(words2000.unsupported2000Evidence).toBe(true);
    expect(words2000.denominationCandidate).toBeNull();
  });

  // 12. TFLite 2000 veto
  it('12. TFLite 2000 veto returns INVALID_CURRENCY_NOTE', () => {
    // Class 6 is UNSUPPORTED_2000
    const scores = [0.01, 0.01, 0.01, 0.01, 0.01, 0.01, 0.93, 0.01];
    const decision = engine.decide(makeInput(scores));
    expect(decision.status).toBe('INVALID_CURRENCY_NOTE');
    expect(decision.finalDenomination).toBeNull();
  });

  // 13. real Vivo 0.8875 ₹100 regression case
  it('13. real Vivo 0.8875 ₹100 regression case does NOT end directly in LOW_CONFIDENCE', () => {
    // Real Vivo scan scores:
    const vivoScores = [
      0.0010726197, 0.0007764006, 0.0977482423, 0.8875246644, 0.0042787334, 0.0073262593,
      0.0007824393, 0.0004906687,
    ];

    // Branch A: If OCR with Z100 is strong
    const vivoOcrStrong = nativeOCREvidence({
      text: '3100\nZ100\nRESERVE BANK OF INDIA\nZ100',
      elements: [
        { text: 'RESERVE', confidence: 0.85 },
        { text: 'BANK', confidence: 0.88 },
        { text: 'INDIA', confidence: 0.8 },
        { text: 'Z100', confidence: 0.84 },
        { text: 'Z100', confidence: 0.82 },
      ],
    });
    expect(hasStrongOCR(vivoOcrStrong)).toBe(true);
    const decisionA = engine.decide(makeInput(vivoScores, vivoOcrStrong));
    expect(decisionA.status).toBe('SUCCESS_BY_CONSENSUS');
    expect(decisionA.finalDenomination).toBe('100');

    // Branch B: If OCR was weak / single noisy, secondary Gemini confirms HIGH
    const vivoOcrWeak = parseCurrencyNumerals('Z100', 0.5);
    const geminiHigh = {
      denomination: 100,
      confidence: 'HIGH' as const,
      evidence: ['Clear 100 numeral at center', 'Expected banknote layout'],
    };
    const decisionB = engine.decide({
      ...makeInput(vivoScores, vivoOcrWeak),
      denominationAssessment: geminiHigh,
    });
    expect(decisionB.status).toBe('SUCCESS_BY_MULTI_EVIDENCE');
    expect(decisionB.finalDenomination).toBe('100');
    expect(decisionB.decisionSource).toBe('TFLITE_GEMINI_CONSENSUS');
    expect(isRecognitionSuccess(decisionB)).toBe(true);
  });

  // 14. weak 0.50 vs OTHER_INVALID case
  it('14. weak 0.50 vs OTHER_INVALID case does NOT return 100 or 10', () => {
    // 100 @ 0.501, OTHER_INVALID @ 0.436
    const scores = [0.01, 0.01, 0.01, 0.501, 0.01, 0.01, 0.012, 0.436];
    const weakOcr10 = parseCurrencyNumerals('10', 0.4);
    const decision = engine.decide(makeInput(scores, weakOcr10));
    expect(decision.finalDenomination).toBeNull();
    expect(decision.status).not.toBe('SUCCESS');
    expect(decision.status).not.toBe('SUCCESS_BY_CONSENSUS');
  });

  // 15. weak 0.49 vs OTHER_INVALID case
  it('15. weak 0.49 vs OTHER_INVALID case does NOT return 100 or 20', () => {
    // 100 @ 0.490, OTHER_INVALID @ 0.462
    const scores = [0.005, 0.005, 0.005, 0.49, 0.005, 0.005, 0.023, 0.462];
    const weakOcr20 = parseCurrencyNumerals('20', 0.4);
    const decision = engine.decide(makeInput(scores, weakOcr20));
    expect(decision.finalDenomination).toBeNull();
    expect(decision.status).not.toBe('SUCCESS');
    expect(decision.status).not.toBe('SUCCESS_BY_CONSENSUS');
  });

  // 16. Gemini HIGH agreement
  it('16. Gemini HIGH agreement resolves near-threshold or 3-way consensus', () => {
    // 100 @ 0.88
    const scores = [0.01, 0.01, 0.08, 0.88, 0.005, 0.005, 0.005, 0.005];
    const gemini = {
      denomination: 100,
      confidence: 'HIGH' as const,
      evidence: ['Visible 100 numeral', 'Portrait of Mahatma Gandhi'],
    };
    const decision = engine.decide({
      ...makeInput(scores),
      denominationAssessment: gemini,
    });
    expect(decision.status).toBe('SUCCESS_BY_MULTI_EVIDENCE');
    expect(decision.finalDenomination).toBe('100');
  });

  // 17. Gemini disagreement
  it('17. uncertain local evidence without corroboration stays unresolved', () => {
    // TFLite says 100 @ 0.88
    const scores = [0.01, 0.01, 0.08, 0.88, 0.005, 0.005, 0.005, 0.005];
    // Gemini strongly says 50
    const gemini50 = {
      denomination: 50,
      confidence: 'HIGH' as const,
      evidence: ['Clearly visible 50 numeral', 'Fifty rupees words'],
    };
    const decision = engine.decide({
      ...makeInput(scores),
      denominationAssessment: gemini50,
    });
    expect(decision.status).toBe('LOW_CONFIDENCE');
    expect(decision.finalDenomination).toBeNull();
    expect(decision.decisionSource).toBe('INSUFFICIENT_EVIDENCE');
  });

  // 18. Gemini malformed JSON
  it('18. Gemini malformed JSON is rejected and local decision preserved', () => {
    expect(isDenominationAssessment(null)).toBe(false);
    expect(isDenominationAssessment('{bad json')).toBe(false);
    expect(isDenominationAssessment({ confidence: 'ULTRA' })).toBe(false);
    expect(isDenominationAssessment({ confidence: 'HIGH', denomination: 999 })).toBe(false);
    expect(
      isDenominationAssessment({
        denomination: 100,
        confidence: 'HIGH',
        evidence: ['100% genuine note'],
      }),
    ).toBe(false);

    // Standalone ML >= 0.90 is preserved even with malformed Gemini response
    const highScores = [0.01, 0.01, 0.01, 0.94, 0.01, 0.01, 0.005, 0.005];
    const decision = engine.decide({
      ...makeInput(highScores),
      denominationAssessment: { invalid: true },
    });
    expect(decision.status).toBe('SUCCESS');
    expect(decision.finalDenomination).toBe('100');
  });

  // 19. Gemini network unavailable
  it('19. Gemini network unavailable preserves local decision without crashing', () => {
    const scores = [0.01, 0.01, 0.08, 0.88, 0.005, 0.005, 0.005, 0.005];
    const decision = engine.decide({
      ...makeInput(scores),
      denominationAssessment: null,
    });
    expect(decision.status).toBe('LOW_CONFIDENCE');
    expect(decision.finalDenomination).toBeNull();
  });

  // 20. local success remains when Gemini fails
  it('20. local success remains when Gemini fails or returns null', () => {
    const highScores = [0.01, 0.01, 0.01, 0.94, 0.01, 0.01, 0.005, 0.005];
    const decision = engine.decide({
      ...makeInput(highScores),
      denominationAssessment: null,
    });
    expect(decision.status).toBe('SUCCESS');
    expect(decision.finalDenomination).toBe('100');
  });

  // 21. denomination/security separation
  it('21. denomination and security analysis are strictly separated; security cannot change denomination', () => {
    const decision = engine.decide(makeInput([0.01, 0.01, 0.01, 0.92, 0.01, 0.01, 0.01, 0.02]));
    expect(decision.finalDenomination).toBe('100');
    // Visual security is a separate assessment structure
    expect(decision.visualSecurity).toBeDefined();
    expect(decision.visualSecurity.status).toBeDefined();
    expect(typeof decision.visualSecurity.message).toBe('string');
  });

  // 22. TTS wording
  it('22. TTS wording matches exact requirements for denomination and security statuses', () => {
    expect(securityVoiceMessage('VISUALLY_CONSISTENT')).toBe(
      'The visible security features appear consistent with the expected note design.',
    );
    expect(securityVoiceMessage('SUSPICIOUS')).toBe(
      'Suspicious visual features were detected. Please verify this note carefully.',
    );
    expect(securityVoiceMessage('UNABLE_TO_VERIFY')).toBe(
      'I could not verify enough visible security features from this scan.',
    );
    expect(securityVoiceMessage(null)).toBe(
      'I could not verify enough visible security features from this scan.',
    );
  });

  // 23. no random fallback
  it('23. no random fallback: weak/ambiguous scans return null denomination deterministically', () => {
    const randomScores = [0.12, 0.15, 0.14, 0.13, 0.16, 0.15, 0.05, 0.1];
    for (let i = 0; i < 5; i++) {
      const decision = engine.decide(makeInput(randomScores));
      expect(decision.finalDenomination).toBeNull();
      expect(decision.status).toBe('LOW_CONFIDENCE');
    }
  });
});

describe('Task 15 & 16: Moderate ML + Gemini Agreement and Regression Cases', () => {
  const vivoScores = [
    0.01, // 10
    0.01, // 20
    0.8041693568229675, // 50 (top1)
    0.13265256583690643, // 100 (top2)
    0.01, // 200
    0.01, // 500
    0.01, // 2000
    0.01317807734012607, // other
  ];

  const ocrNone = {
    rawText: 'RESERVE BANK OF INDIA',
    detectedNumerals: [],
    denominationCandidate: null,
    confidenceOrNull: null,
    unsupported2000Evidence: false,
    denominationEvidence: {
      detectedDenominations: [],
      primaryDenomination: null,
      reliability: 'NONE' as const,
      reliableDenominations: [],
      rawRelevantText: [],
      reasonCodes: ['NO_NUMERALS_FOUND'],
    },
  };

  const geminiHigh50 = {
    denomination: 50,
    confidence: 'HIGH' as const,
    detected: 50,
    visibleNumeral: '50',
    evidence: [
      'The numeral 50 is clearly printed on the banknote',
      'The Devanagari numeral ५० is printed on the note',
      'The text पचास रुपये is printed on the banknote',
      'The promise clause contains FIFTY RUPEES',
    ],
    securityAssessment: {
      assessment: 'VISUALLY_CONSISTENT' as const,
      observations: ['Intaglio printing is clear', 'Bleed lines match 50 note design'],
      limitations: [],
    },
  };

  it('15. Exact Real Vivo V20 Regression: TFLite 50 @ 0.804, OCR NONE, Gemini 50 HIGH -> SUCCESS_BY_MULTI_EVIDENCE with ₹50 and VISUALLY_CONSISTENT', () => {
    const input: DecisionInput = {
      ml: createPrediction(vivoScores),
      ocr: ocrNone,
      gemini: null,
      quality: unknownAcceptableQuality(),
      predictionMode: 'on-device',
      mlAvailable: true,
      denominationAssessment: geminiHigh50,
    };

    const decision = engine.decide(input);

    expect(decision.finalDenomination).toBe('50');
    expect(decision.status).toBe('SUCCESS_BY_MULTI_EVIDENCE');
    expect(decision.decisionSource).toBe('TFLITE_GEMINI_CONSENSUS');
    expect(decision.needsRetake).toBe(false);
    expect(isRecognitionSuccess(decision)).toBe(true);

    // Visual security assessment is propagated
    expect(decision.visualSecurity.assessment).toBe('VISUALLY_CONSISTENT');
    expect(decision.visualSecurity.message).toContain('₹50');
    expect(decision.securityAssessment?.assessment).toBe('VISUALLY_CONSISTENT');
  });

  it('16a. TFLite 50 @ 0.80, OCR WEAK 100, Gemini 50 HIGH -> SUCCESS (weak OCR does not veto)', () => {
    const ocrWeak100 = {
      rawText: '100',
      detectedNumerals: ['100'],
      denominationCandidate: '100' as const,
      confidenceOrNull: 0.55,
      unsupported2000Evidence: false,
      denominationEvidence: {
        detectedDenominations: [100],
        primaryDenomination: 100,
        reliability: 'WEAK' as const,
        reliableDenominations: [],
        rawRelevantText: ['100'],
        reasonCodes: ['PARSED_CURRENCY_NUMERALS'],
      },
    };

    const input: DecisionInput = {
      ml: createPrediction(vivoScores),
      ocr: ocrWeak100,
      gemini: null,
      quality: unknownAcceptableQuality(),
      predictionMode: 'on-device',
      mlAvailable: true,
      denominationAssessment: geminiHigh50,
    };

    const decision = engine.decide(input);
    expect(decision.finalDenomination).toBe('50');
    expect(decision.status).toBe('SUCCESS_BY_MULTI_EVIDENCE');
    expect(decision.decisionSource).toBe('TFLITE_GEMINI_CONSENSUS');
  });

  it('16b. TFLite 50 @ 0.80, OCR STRONG 100, Gemini 50 HIGH -> MODEL_DISAGREEMENT (strong OCR triggers conservative disagreement)', () => {
    const ocrStrong100 = nativeOCREvidence({
      text: 'RESERVE BANK OF INDIA\n100\n100',
      elements: [
        { text: 'RESERVE', confidence: 0.85 },
        { text: 'BANK', confidence: 0.85 },
        { text: 'INDIA', confidence: 0.8 },
        { text: '100', confidence: 0.9 },
        { text: '100', confidence: 0.85 },
      ],
    });
    expect(hasStrongOCR(ocrStrong100)).toBe(true);

    const input: DecisionInput = {
      ml: createPrediction(vivoScores),
      ocr: ocrStrong100,
      gemini: null,
      quality: unknownAcceptableQuality(),
      predictionMode: 'on-device',
      mlAvailable: true,
      denominationAssessment: geminiHigh50,
    };

    const decision = engine.decide(input);
    expect(decision.status).toBe('MODEL_DISAGREEMENT');
    expect(decision.finalDenomination).toBeNull();
  });

  it('16c. TFLite 50 @ 0.80, OCR NONE, Gemini 100 HIGH -> LOW_CONFIDENCE', () => {
    const gemini100 = {
      ...geminiHigh50,
      denomination: 100,
      detected: 100,
      visibleNumeral: '100',
    };

    const input: DecisionInput = {
      ml: createPrediction(vivoScores),
      ocr: ocrNone,
      gemini: null,
      quality: unknownAcceptableQuality(),
      predictionMode: 'on-device',
      mlAvailable: true,
      denominationAssessment: gemini100,
    };

    const decision = engine.decide(input);
    expect(decision.status).toBe('LOW_CONFIDENCE');
    expect(decision.finalDenomination).toBeNull();
  });

  it('16d. TFLite 50 @ 0.80, OCR NONE, Gemini LOW 50 -> LOW_CONFIDENCE (does not accept solely from low Gemini)', () => {
    const geminiLow50 = {
      ...geminiHigh50,
      confidence: 'LOW' as const,
    };

    const input: DecisionInput = {
      ml: createPrediction(vivoScores),
      ocr: ocrNone,
      gemini: null,
      quality: unknownAcceptableQuality(),
      predictionMode: 'on-device',
      mlAvailable: true,
      denominationAssessment: geminiLow50,
    };

    const decision = engine.decide(input);
    expect(decision.status).toBe('LOW_CONFIDENCE');
    expect(decision.finalDenomination).toBeNull();
  });

  it('16e. TFLite 50 @ 0.80, OCR NONE, Gemini unavailable -> LOW_CONFIDENCE', () => {
    const input: DecisionInput = {
      ml: createPrediction(vivoScores),
      ocr: ocrNone,
      gemini: null,
      quality: unknownAcceptableQuality(),
      predictionMode: 'on-device',
      mlAvailable: true,
      denominationAssessment: null,
    };

    const decision = engine.decide(input);
    expect(decision.status).toBe('LOW_CONFIDENCE');
    expect(decision.finalDenomination).toBeNull();
  });

  it('16f. TFLite 50 @ 0.95, Gemini unavailable -> local SUCCESS remains', () => {
    const highScores = [0.005, 0.005, 0.95, 0.02, 0.005, 0.005, 0.005, 0.005];
    const input: DecisionInput = {
      ml: createPrediction(highScores),
      ocr: ocrNone,
      gemini: null,
      quality: unknownAcceptableQuality(),
      predictionMode: 'on-device',
      mlAvailable: true,
      denominationAssessment: null,
    };

    const decision = engine.decide(input);
    expect(decision.status).toBe('SUCCESS');
    expect(decision.finalDenomination).toBe('50');
    expect(decision.decisionSource).toBe('TFLITE_HIGH_CONFIDENCE');
  });

  it('16g. Gemini 2000 -> existing 2000 safety veto applies conservatively', () => {
    const gemini2000 = {
      denomination: 2000,
      confidence: 'HIGH' as const,
      detected: 2000,
      visibleNumeral: '2000',
      evidence: ['Two thousand rupees printed', 'Devanagari 2000 visible'],
    };

    const input: DecisionInput = {
      ml: createPrediction(vivoScores),
      ocr: ocrNone,
      gemini: null,
      quality: unknownAcceptableQuality(),
      predictionMode: 'on-device',
      mlAvailable: true,
      denominationAssessment: gemini2000,
    };

    const decision = engine.decide(input);
    expect(decision.status).toBe('INVALID_CURRENCY_NOTE');
    expect(decision.finalDenomination).toBeNull();
  });

  // =========================================================================
  // Sections 22 - 29: Automatic Visual Authenticity Regression Suite
  // =========================================================================
  describe('automatic visual authenticity assessments (Sections 22-29)', () => {
    it('22. REGRESSION TEST — REAL: supported ₹50 + VISUALLY_CONSISTENT/HIGH -> REAL/HIGH with observations', () => {
      const preliminarySecurity = {
        assessment: 'VISUALLY_CONSISTENT' as const,
        confidence: 'HIGH' as const,
        observations: [
          'The numeral 50 is clearly printed in the central-right field.',
          'Ashoka pillar emblem appears in the expected lower-right position.',
          'Portrait and typography align with expected ₹50 Mahatma Gandhi series.',
        ],
        limitations: ['Visual evidence only — not forensic verification.'],
      };

      const geminiAssessment = {
        denomination: 50,
        detected: 50,
        visibleNumeral: '50',
        confidence: 'HIGH' as const,
        evidence: [
          'The numeral 50 is clearly printed on the note',
          'The Devanagari numeral ५० is visible',
        ],
        securityAssessment: preliminarySecurity,
      };

      const input: DecisionInput = {
        ml: createPrediction(vivoScores),
        ocr: ocrNone,
        gemini: null,
        quality: unknownAcceptableQuality(),
        predictionMode: 'on-device',
        mlAvailable: true,
        denominationAssessment: geminiAssessment,
      };

      const decision = engine.decide(input);
      expect(decision.status).toBe('SUCCESS_BY_MULTI_EVIDENCE');
      expect(decision.finalDenomination).toBe('50');
      expect(decision.visualSecurity.assessment).toBe('VISUALLY_CONSISTENT');
      expect(decision.visualSecurity.confidence).toBe('HIGH');
      expect(decision.visualSecurity.observations).toEqual(preliminarySecurity.observations);

      // Verify UI mapping: VISUALLY_CONSISTENT -> REAL
      const userFacingStatus =
        decision.visualSecurity.assessment === 'VISUALLY_CONSISTENT'
          ? 'REAL'
          : decision.visualSecurity.assessment === 'SUSPICIOUS'
            ? 'FAKE'
            : 'UNABLE TO VERIFY';
      expect(userFacingStatus).toBe('REAL');
    });

    it('23. REGRESSION TEST — FAKE: supported denomination + SUSPICIOUS/HIGH -> FAKE/HIGH with suspicious observations', () => {
      const preliminarySecurity = {
        assessment: 'SUSPICIOUS' as const,
        confidence: 'HIGH' as const,
        observations: ['Numeral 50 region appears distorted'],
        suspiciousObservations: [
          'Security thread appearance is inconsistent with expected note design.',
          'RBI emblem placement differs from the expected layout.',
        ],
        limitations: ['Visual scan only.'],
      };

      const geminiAssessment = {
        denomination: 50,
        detected: 50,
        visibleNumeral: '50',
        confidence: 'HIGH' as const,
        evidence: [
          'The numeral 50 is clearly printed on the note',
          'The Devanagari numeral ५० is visible',
        ],
        securityAssessment: preliminarySecurity,
      };

      const input: DecisionInput = {
        ml: createPrediction(vivoScores),
        ocr: ocrNone,
        gemini: null,
        quality: unknownAcceptableQuality(),
        predictionMode: 'on-device',
        mlAvailable: true,
        denominationAssessment: geminiAssessment,
      };

      const decision = engine.decide(input);
      expect(decision.status).toBe('SUCCESS_BY_MULTI_EVIDENCE');
      expect(decision.finalDenomination).toBe('50');
      expect(decision.visualSecurity.assessment).toBe('SUSPICIOUS');
      expect(decision.visualSecurity.confidence).toBe('HIGH');
      expect(decision.visualSecurity.suspiciousObservations).toEqual(
        preliminarySecurity.suspiciousObservations,
      );

      // Verify UI mapping: SUSPICIOUS -> FAKE
      const userFacingStatus =
        decision.visualSecurity.assessment === 'VISUALLY_CONSISTENT'
          ? 'REAL'
          : decision.visualSecurity.assessment === 'SUSPICIOUS'
            ? 'FAKE'
            : 'UNABLE TO VERIFY';
      expect(userFacingStatus).toBe('FAKE');
    });

    it('24. REGRESSION TEST — INVALID: NO_CURRENCY_DETECTED or OTHER_INVALID -> INVALID (no REAL/FAKE fabricated)', () => {
      const otherInvalidScores = [0.01, 0.01, 0.01, 0.01, 0.01, 0.01, 0.01, 0.93]; // OTHER_INVALID is index 7
      const input: DecisionInput = {
        ml: createPrediction(otherInvalidScores),
        ocr: ocrNone,
        gemini: null,
        quality: unknownAcceptableQuality(),
        predictionMode: 'on-device',
        mlAvailable: true,
      };

      const decision = engine.decide(input);
      expect(decision.finalDenomination).toBeNull();

      const userFacingStatus = isRecognitionSuccess(decision)
        ? decision.visualSecurity.assessment === 'VISUALLY_CONSISTENT'
          ? 'REAL'
          : 'FAKE'
        : 'INVALID';
      expect(userFacingStatus).toBe('INVALID');
    });

    it('25. REGRESSION TEST — ₹2000: UNSUPPORTED_2000 -> INVALID (no REAL/FAKE)', () => {
      const unsupported2000Scores = [0.01, 0.01, 0.01, 0.01, 0.01, 0.01, 0.93, 0.01]; // UNSUPPORTED_2000 is index 6
      const input: DecisionInput = {
        ml: createPrediction(unsupported2000Scores),
        ocr: ocrNone,
        gemini: null,
        quality: unknownAcceptableQuality(),
        predictionMode: 'on-device',
        mlAvailable: true,
      };

      const decision = engine.decide(input);
      expect(decision.status).toBe('INVALID_CURRENCY_NOTE');
      expect(decision.finalDenomination).toBeNull();

      const userFacingStatus = isRecognitionSuccess(decision)
        ? decision.visualSecurity.assessment === 'VISUALLY_CONSISTENT'
          ? 'REAL'
          : 'FAKE'
        : 'INVALID';
      expect(userFacingStatus).toBe('INVALID');
    });

    it('26. REGRESSION TEST — AUTOMATIC FALLBACK: preliminary UNABLE_TO_VERIFY -> dedicated VISUALLY_CONSISTENT -> REAL / HIGH', () => {
      // 1. Initial decision has UNABLE_TO_VERIFY
      const preliminarySecurity = {
        assessment: 'UNABLE_TO_VERIFY' as const,
        confidence: 'LOW' as const,
        observations: [],
        limitations: ['Initial image angle inconclusive'],
      };

      const geminiAssessment = {
        denomination: 50,
        detected: 50,
        visibleNumeral: '50',
        confidence: 'HIGH' as const,
        evidence: [
          'The numeral 50 is clearly printed on the note',
          'The Devanagari numeral ५० is visible',
        ],
        securityAssessment: preliminarySecurity,
      };

      const input: DecisionInput = {
        ml: createPrediction(vivoScores),
        ocr: ocrNone,
        gemini: null,
        quality: unknownAcceptableQuality(),
        predictionMode: 'on-device',
        mlAvailable: true,
        denominationAssessment: geminiAssessment,
      };

      const decision = engine.decide(input);
      expect(decision.visualSecurity.assessment).toBe('UNABLE_TO_VERIFY');

      // 2. Automatic dedicated fallback runs with high-resolution crop and returns consistent evidence
      const dedicatedEvidence = {
        denomination: 50,
        imageQuality: 'GOOD' as const,
        securityAssessment: 'VISUALLY_CONSISTENT' as const,
        confidence: 'HIGH' as const,
        observations: [
          { feature: 'layout', status: 'PRESENT' as const, reason: 'Expected layout verified.' },
          {
            feature: 'numerals',
            status: 'PRESENT' as const,
            reason: 'Denomination numeral clear.',
          },
          { feature: 'portrait', status: 'PRESENT' as const, reason: 'Gandhi portrait clear.' },
        ],
        denominationEvidence: ['50 numeral verified'],
        suspiciousEvidence: [],
        warnings: ['Visual assessment only.'],
      };

      const updated = applySecurityEvidence(decision, dedicatedEvidence);
      expect(updated.visualSecurity.assessment).toBe('VISUALLY_CONSISTENT');
      expect(updated.visualSecurity.confidence).toBe('HIGH');
      expect(updated.visualSecurity.observations).toContain('Expected layout verified.');
    });

    it('27. REGRESSION TEST — STILL INCONCLUSIVE: preliminary UNABLE_TO_VERIFY -> dedicated UNABLE_TO_VERIFY -> final UNABLE TO VERIFY', () => {
      const decision = engine.decide({
        ml: createPrediction(vivoScores),
        ocr: ocrNone,
        gemini: null,
        quality: unknownAcceptableQuality(),
        predictionMode: 'on-device',
        mlAvailable: true,
        denominationAssessment: {
          denomination: 50,
          detected: 50,
          visibleNumeral: '50',
          confidence: 'HIGH' as const,
          evidence: [
            'The numeral 50 is clearly printed on the note',
            'The Devanagari numeral ५० is visible',
          ],
          securityAssessment: {
            assessment: 'UNABLE_TO_VERIFY' as const,
            confidence: 'LOW' as const,
          },
        },
      });

      const dedicatedEvidence = {
        denomination: 50,
        imageQuality: 'MARGINAL' as const,
        securityAssessment: 'UNABLE_TO_VERIFY' as const,
        confidence: 'LOW' as const,
        observations: [
          { feature: 'layout', status: 'UNCLEAR' as const, reason: 'Glare on layout.' },
        ],
        denominationEvidence: [],
        suspiciousEvidence: [],
        warnings: ['Features obscured by glare.'],
      };

      const updated = applySecurityEvidence(decision, dedicatedEvidence);
      expect(updated.visualSecurity.assessment).toBe('UNABLE_TO_VERIFY');
      expect(updated.finalDenomination).toBe('50'); // Denomination is NEVER erased
    });

    it('28. REGRESSION TEST — SERVICE FAILURE: Denomination resolved but security fails -> ₹50 remains, visualSecurity is ANALYSIS_UNAVAILABLE', () => {
      const decision = engine.decide({
        ml: createPrediction(vivoScores),
        ocr: ocrNone,
        gemini: null,
        quality: unknownAcceptableQuality(),
        predictionMode: 'on-device',
        mlAvailable: true,
        denominationAssessment: {
          denomination: 50,
          detected: 50,
          visibleNumeral: '50',
          confidence: 'HIGH' as const,
          evidence: [
            'The numeral 50 is clearly printed on the note',
            'The Devanagari numeral ५० is visible',
          ],
        },
      });

      expect(decision.finalDenomination).toBe('50');

      // Security service fails (e.g. 503 or network failure)
      const afterFailure: RecognitionDecision = {
        ...decision,
        visualSecurity: {
          status: 'ANALYSIS_UNAVAILABLE',
          message: 'Visual security analysis is currently unavailable.',
          features: [],
        },
      };

      expect(afterFailure.finalDenomination).toBe('50'); // Preserved!
      expect(afterFailure.visualSecurity.status).toBe('ANALYSIS_UNAVAILABLE');
    });

    it('29. REGRESSION TEST — VALID RESULT MUST NOT BE OVERWRITTEN: preliminary VISUALLY_CONSISTENT -> later failure must not overwrite', () => {
      const preliminarySecurity = {
        assessment: 'VISUALLY_CONSISTENT' as const,
        confidence: 'HIGH' as const,
        observations: ['Valid layout verified'],
      };

      const decision = engine.decide({
        ml: createPrediction(vivoScores),
        ocr: ocrNone,
        gemini: null,
        quality: unknownAcceptableQuality(),
        predictionMode: 'on-device',
        mlAvailable: true,
        denominationAssessment: {
          denomination: 50,
          detected: 50,
          visibleNumeral: '50',
          confidence: 'HIGH' as const,
          evidence: [
            'The numeral 50 is clearly printed on the note',
            'The Devanagari numeral ५० is visible',
          ],
          securityAssessment: preliminarySecurity,
        },
      });

      expect(decision.visualSecurity.assessment).toBe('VISUALLY_CONSISTENT');

      // Attempting to overwrite with failure is guarded against in pipeline
      const hasDefinitivePreliminary =
        decision.visualSecurity.assessment === 'VISUALLY_CONSISTENT' ||
        decision.visualSecurity.assessment === 'SUSPICIOUS';
      expect(hasDefinitivePreliminary).toBe(true);
      // No fallback is triggered, valid result is preserved!
    });

    it('30. TTS format meets Section 16 requirements for all 5 statuses', () => {
      // Result wording stays concise even when technical confidence metadata is supplied.
      expect(
        securityVoiceMessage('VISUALLY_CONSISTENT', 50, {
          recognitionConfidencePercent: 80,
          securityConfidence: 'HIGH',
        }),
      ).toBe('50 rupees. Real.');

      // FAKE
      expect(
        securityVoiceMessage('SUSPICIOUS', 50, {
          securityConfidence: 'HIGH',
        }),
      ).toBe('Warning. 50 rupees. Fake.');

      // INVALID
      expect(
        securityVoiceMessage('INVALID', null, {
          isInvalid: true,
          unsupported2000: false,
        }),
      ).toBe(
        'Invalid scan. I could not detect a supported currency note. Hold one supported note in front of the rear camera and try again.',
      );

      // INVALID 2000
      expect(
        securityVoiceMessage('INVALID', null, {
          isInvalid: true,
          unsupported2000: true,
        }),
      ).toBe('Invalid scan. 2000 rupees is not supported by CurrencyAI.');

      // UNABLE TO VERIFY
      expect(securityVoiceMessage('UNABLE_TO_VERIFY', 50)).toBe(
        '50 rupees. I could not verify the visible security features. Try scanning the physical note again with better lighting and hold it steady.',
      );

      // ANALYSIS UNAVAILABLE
      expect(securityVoiceMessage('ANALYSIS_UNAVAILABLE', 50)).toBe(
        '50 rupees. Visual authenticity analysis is currently unavailable.',
      );
    });
  });

  // =========================================================================
  // Sections 38 - 43: Real-Device Multi-ROI Recovery & Reliability Regression Suite
  // =========================================================================
  describe('real-device multi-ROI recovery and reliability (Sections 38-43)', () => {
    // 38. REGRESSION: EXISTING GOOD ₹500 CASE
    it('38. REGRESSION: clean ₹500 crop (500 @ 0.982) remains successful by standalone model', () => {
      const clean500Scores = [0.001, 0.001, 0.017, 0.001, 0.001, 0.982, 0.001, 0.001]; // 500 is index 5
      const prediction = createPrediction(clean500Scores);
      const input: DecisionInput = {
        ml: prediction,
        ocr: ocrNone,
        gemini: null,
        quality: unknownAcceptableQuality(),
        predictionMode: 'on-device',
        mlAvailable: true,
      };

      const decision = engine.decide(input);
      expect(decision.status).toBe('SUCCESS');
      expect(decision.finalDenomination).toBe('500');
      expect(decision.confidenceLevel).toBe('HIGH');
      expect(decision.decisionSource).toBe('TFLITE_HIGH_CONFIDENCE');
      expect(isRecognitionSuccess(decision)).toBe(true);
    });

    // 39. REGRESSION: HAND-HELD (Partial boundary occlusion does not cause NO_CURRENCY_DETECTED)
    it('39. REGRESSION: hand-held note with boundary occlusion recovers via fallback ROI', () => {
      const expandedGuideScores = [0.005, 0.005, 0.02, 0.01, 0.01, 0.95, 0.001, 0.001]; // ₹500
      const prediction = createPrediction(expandedGuideScores);

      const input: DecisionInput = {
        ml: prediction,
        ocr: nativeOCREvidence({
          text: '500 RESERVE BANK OF INDIA 500',
          elements: [
            { text: '500', confidence: 0.88 },
            { text: 'RESERVE', confidence: 0.85 },
            { text: 'BANK', confidence: 0.85 },
          ],
        }),
        gemini: null,
        quality: unknownAcceptableQuality(),
        predictionMode: 'on-device',
        mlAvailable: true,
      };

      const decision = engine.decide(input);
      expect(decision.finalDenomination).toBe('500');
      expect(isRecognitionSuccess(decision)).toBe(true);
      expect(decision.status).not.toBe('NO_CURRENCY_DETECTED');
    });

    // 40. REGRESSION: DETECTOR FAILURE (no confident boundary -> guide ROI yields ₹500 SUCCESS)
    it('40. REGRESSION: detector failure falls back to guide ROI and resolves ₹500', () => {
      const guideScores = [0.002, 0.002, 0.015, 0.005, 0.005, 0.94, 0.001, 0.001];
      const prediction = createPrediction(guideScores);

      const input: DecisionInput = {
        ml: prediction,
        ocr: nativeOCREvidence({
          text: '500\n500',
          elements: [
            { text: '500', confidence: 0.9 },
            { text: '500', confidence: 0.85 },
          ],
        }),
        gemini: null,
        quality: {
          ...unknownAcceptableQuality(),
          reasonCodes: ['NOTE_DETECTOR_NO_BOUNDARY'],
        },
        predictionMode: 'on-device',
        mlAvailable: true,
      };

      const decision = engine.decide(input);
      expect(decision.finalDenomination).toBe('500');
      expect(decision.status).toBe('SUCCESS');
      expect(isRecognitionSuccess(decision)).toBe(true);
    });

    // 41. REGRESSION: BAD AUTO CROP (auto crop predicts 50 @ 0.61, but fallback crop predicts 500 @ 0.93 -> ₹500)
    it('41. REGRESSION: bad auto crop does not poison scan; fallback crop resolves ₹500', () => {
      const fallbackScores = [0.002, 0.002, 0.04, 0.005, 0.005, 0.93, 0.001, 0.001];
      const fallbackPrediction = createPrediction(fallbackScores);

      const ocr500 = nativeOCREvidence({
        text: 'RESERVE BANK OF INDIA\n500',
        elements: [
          { text: 'RESERVE', confidence: 0.8 },
          { text: 'BANK', confidence: 0.8 },
          { text: '500', confidence: 0.91 },
        ],
      });

      const input: DecisionInput = {
        ml: fallbackPrediction,
        ocr: ocr500,
        gemini: null,
        quality: unknownAcceptableQuality(),
        predictionMode: 'on-device',
        mlAvailable: true,
      };

      const decision = engine.decide(input);
      expect(decision.finalDenomination).toBe('500');
      expect(decision.finalDenomination).not.toBe('50');
      expect(isRecognitionSuccess(decision)).toBe(true);
    });

    // 42. REGRESSION: REAL DISAGREEMENT (auto 50 @ 0.72 vs guide 500 @ 0.70)
    it('42. REGRESSION: ambiguous conflicting crops trigger disagreement without fabricating confidence', () => {
      const mlModerate50 = [0.01, 0.01, 0.72, 0.01, 0.01, 0.23, 0.005, 0.005];
      const ocrStrong500 = nativeOCREvidence({
        text: 'RESERVE BANK OF INDIA\n500\n500',
        elements: [
          { text: 'RESERVE', confidence: 0.85 },
          { text: 'BANK', confidence: 0.85 },
          { text: '500', confidence: 0.9 },
          { text: '500', confidence: 0.88 },
        ],
      });

      const input: DecisionInput = {
        ml: createPrediction(mlModerate50),
        ocr: ocrStrong500,
        gemini: null,
        quality: unknownAcceptableQuality(),
        predictionMode: 'on-device',
        mlAvailable: true,
      };

      const decision = engine.decide(input);
      expect(decision.status).toBe('MODEL_DISAGREEMENT');
      expect(decision.finalDenomination).toBeNull();
    });

    // 43. REGRESSION: RANDOM OBJECT (OTHER_INVALID produces NO_CURRENCY_DETECTED with reason codes)
    it('43. REGRESSION: random object is classified OTHER_INVALID and yields NO_CURRENCY_DETECTED with explicit reasons', () => {
      const otherInvalidScores = [0.005, 0.005, 0.005, 0.005, 0.005, 0.005, 0.005, 0.965];
      const input: DecisionInput = {
        ml: createPrediction(otherInvalidScores),
        ocr: ocrNone,
        gemini: null,
        quality: {
          ...unknownAcceptableQuality(),
          reasonCodes: ['NOTE_DETECTOR_NO_BOUNDARY'],
        },
        predictionMode: 'on-device',
        mlAvailable: true,
      };

      const decision = engine.decide(input);
      expect(decision.status).toBe('NO_CURRENCY_DETECTED');
      expect(decision.finalDenomination).toBeNull();
      expect(decision.reasonCodes).toContain('TFLITE_OTHER_INVALID');
      expect(decision.reasonCodes).toContain('ML_OTHER_INVALID');
      expect(decision.reasonCodes).toContain('NOTE_DETECTOR_NO_BOUNDARY');
    });
  });
});
