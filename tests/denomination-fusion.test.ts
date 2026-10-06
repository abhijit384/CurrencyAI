import { describe, expect, it } from 'vitest';
import { CurrencyDecisionEngine } from '@/decision/CurrencyDecisionEngine';
import { isDenominationAssessment, predictionSeparation } from '@/decision/DenominationEvidence';
import { nativeOCREvidence, hasStrongOCR } from '@/ocr/OCRService';
import { MODEL_CLASSES, isRecognitionSuccess, type DecisionInput } from '@/types/recognition';
import { unknownAcceptableQuality } from '@/camera/ImageQualityAnalyzer';
import { vivoRepeated100, vivoSingle100 } from './fixtures/vivo-screen-ocr';
import { CONSENSUS_THRESHOLDS, RECOGNITION_THRESHOLDS } from '@/constants/recognition';
import { EVIDENCE_REQUEST_POLICY } from '../SERVER/src/config/evidencePolicy';
const engine = new CurrencyDecisionEngine();
const ocr100 = nativeOCREvidence(vivoRepeated100);
function input(scores: number[], ocr: DecisionInput['ocr'] = null): DecisionInput {
  const classIndex = scores.indexOf(Math.max(...scores));
  return {
    ml: {
      classIndex,
      className: MODEL_CLASSES[classIndex]!,
      confidence: scores[classIndex]!,
      scores,
      modelVersion: 'test',
    },
    ocr,
    gemini: null,
    quality: unknownAcceptableQuality(),
    predictionMode: 'on-device',
    mlAvailable: true,
  };
}
const test1 = [0.004, 0.004, 0.1690202802, 0.8140664697, 0.004, 0.003, 0.001, 0.0009132501];
const test2 = [0.01, 0.01, 0.3579075933, 0.5900921822, 0.01, 0.01, 0.005, 0.0070002245];
const test3 = [
  0.4747402072, 0.0986578614, 0.0834723786, 0.3273236454, 0.004, 0.004, 0.004, 0.0038059074,
];
// Only the supplied top scores are recorded; residual scores above are synthetic test data.
const secondary = {
  detected: 100,
  confidence: 'HIGH',
  visibleNumeral: '100',
  visibleEvidence: [
    'The large denomination numeral reads 100.',
    'The denomination words read one hundred rupees.',
  ],
};
describe('multi-evidence denomination fusion (provisional)', () => {
  it('keeps the server request safeguards aligned with configurable mobile cutoffs', () => {
    expect(EVIDENCE_REQUEST_POLICY).toEqual({
      standaloneMinimum: RECOGNITION_THRESHOLDS.mlAcceptance,
      consensusMinimum: CONSENSUS_THRESHOLDS.mlMinimum,
      consensusMargin: CONSENSUS_THRESHOLDS.minimumMargin,
      secondaryAlternativeMinimum: CONSENSUS_THRESHOLDS.geminiAlternativeMinimum,
      secondaryMinimumFacts: CONSENSUS_THRESHOLDS.geminiMinimumVisibleFacts,
    });
  });
  it('rejects invalid configuration and malformed visible numerals', () => {
    expect(() => new CurrencyDecisionEngine({ minimumMargin: NaN })).toThrow();
    expect(() => new CurrencyDecisionEngine({ geminiMinimumVisibleFacts: 0 })).toThrow();
    expect(isDenominationAssessment({ ...secondary, visibleNumeral: 100 })).toBe(false);
  });
  it('does not ignore reliable secondary denomination conflicts or duplicate facts', () => {
    expect(
      engine.decide({
        ...input(test2, ocr100),
        denominationAssessment: { ...secondary, detected: 50, visibleNumeral: '50' },
      }).status,
    ).toBe('MODEL_DISAGREEMENT');
    expect(
      engine.decide({
        ...input(test3, ocr100),
        denominationAssessment: { ...secondary, visibleEvidence: ['100', ' 100 '] },
      }).status,
    ).toBe('MODEL_DISAGREEMENT');
    const base = input(test3, ocr100);
    expect(
      engine.decide({
        ...base,
        quality: { ...base.quality, glareDetected: true },
        denominationAssessment: secondary,
      }).status,
    ).toBe('MODEL_DISAGREEMENT');
  });
  it('keeps 0.95 standalone success with unavailable OCR', () => {
    expect(
      engine.decide(input([0.01, 0.01, 0.01, 0.95, 0.005, 0.005, 0.005, 0.005])),
    ).toMatchObject({ status: 'SUCCESS', decisionSource: 'TFLITE_HIGH_CONFIDENCE' });
  });
  it.each([[test1], [test2]])(
    'accepts recorded 100 top scores only with strong OCR and margin',
    (scores) => {
      expect(engine.decide(input(scores, ocr100))).toMatchObject({
        status: 'SUCCESS_BY_CONSENSUS',
        finalDenomination: '100',
        decisionSource: 'TFLITE_OCR_CONSENSUS',
      });
    },
  );
  it('rejects 100 @0.59 against reliable OCR 50', () => {
    const ocr50 = nativeOCREvidence({ text: '₹50', elements: [{ text: '₹50', confidence: 0.96 }] });
    expect(engine.decide(input(test2, ocr50)).status).toBe('MODEL_DISAGREEMENT');
  });
  it('does not choose 10 or 100 automatically in the recorded weak-ML conflict', () => {
    expect(engine.decide(input(test3, ocr100))).toMatchObject({
      status: 'MODEL_DISAGREEMENT',
      finalDenomination: null,
      decisionSource: 'DISAGREEMENT',
    });
  });
  it('keeps low-confidence ML without OCR unaccepted', () => {
    expect(engine.decide(input(test2)).status).toBe('LOW_CONFIDENCE');
  });
  it('vetoes reliable OCR 2000 with either absent or supported ML', () => {
    const ocr = nativeOCREvidence({
      text: '₹2000',
      elements: [{ text: '₹2000', confidence: 0.97 }],
    });
    for (const ml of [input(test2).ml, null])
      expect(engine.decide({ ...input(test2, ocr), ml }).status).toBe('INVALID_CURRENCY_NOTE');
  });
  it('local consensus works offline and ignores malformed secondary responses', () => {
    const local = engine.decide(input(test2, ocr100));
    expect(isRecognitionSuccess(local)).toBe(true);
    for (const bad of [
      undefined,
      null,
      '{broken',
      { ...secondary, confidence: 'CERTAIN' },
      { ...secondary, real: true },
    ]) {
      expect(engine.decide({ ...input(test2, ocr100), denominationAssessment: bad })).toEqual(
        local,
      );
    }
  });
  it('requires margin and configurable floor, not OCR alone', () => {
    expect(
      engine.decide(input([0.005, 0.005, 0.43, 0.55, 0.0025, 0.0025, 0.0025, 0.0025], ocr100))
        .status,
    ).toBe('LOW_CONFIDENCE');
    expect(new CurrencyDecisionEngine({ mlMinimum: 0.7 }).decide(input(test2, ocr100)).status).toBe(
      'LOW_CONFIDENCE',
    );
    expect(
      engine.decide(input([0.05, 0.05, 0.3, 0.54, 0.02, 0.02, 0.01, 0.01], ocr100)).status,
    ).toBe('LOW_CONFIDENCE');
  });
  it('requires usable quality and no glare/multiple notes', () => {
    const request = input(test2, ocr100);
    expect(
      engine.decide({ ...request, quality: { ...request.quality, acceptable: false } }).status,
    ).toBe('INSUFFICIENT_IMAGE');
    expect(
      engine.decide({ ...request, quality: { ...request.quality, glareDetected: true } }).status,
    ).toBe('LOW_CONFIDENCE');
  });
  it('uses documented OCR+Gemini override only for a substantial alternative under weak ML', () => {
    expect(
      engine.decide({ ...input(test3, ocr100), denominationAssessment: secondary }),
    ).toMatchObject({
      status: 'SUCCESS_BY_MULTI_EVIDENCE',
      finalDenomination: '100',
      decisionSource: 'MULTI_EVIDENCE',
    });
    for (const evidence of [
      { ...secondary, confidence: 'MEDIUM' },
      { ...secondary, visibleNumeral: null },
      { ...secondary, visibleEvidence: ['100'] },
    ])
      expect(
        engine.decide({ ...input(test3, ocr100), denominationAssessment: evidence }).status,
      ).toBe('MODEL_DISAGREEMENT');
    expect(
      engine.decide({
        ...input([0.95, 0.01, 0.01, 0.02, 0.0025, 0.0025, 0.0025, 0.0025], ocr100),
        denominationAssessment: secondary,
      }).status,
    ).toBe('MODEL_DISAGREEMENT');
  });
  it('never rescues class 6 or 7 with secondary evidence', () => {
    expect(
      engine.decide({
        ...input([0, 0, 0, 0.3, 0, 0, 0.7, 0], ocr100),
        denominationAssessment: secondary,
      }).status,
    ).toBe('INVALID_CURRENCY_NOTE');
    expect(
      engine.decide({
        ...input([0, 0, 0, 0.3, 0, 0, 0, 0.7], ocr100),
        denominationAssessment: secondary,
      }).status,
    ).toBe('NO_CURRENCY_DETECTED');
  });
  it('rejects malformed score vectors for consensus', () => {
    expect(predictionSeparation({ ...input(test2).ml!, scores: [] })).toBeNull();
    expect(
      engine.decide({ ...input(test2, ocr100), ml: { ...input(test2).ml!, scores: [] } }).status,
    ).toBe('LOW_CONFIDENCE');
    expect(
      isDenominationAssessment({ ...secondary, visibleEvidence: ['Definitely genuine'] }),
    ).toBe(false);
  });
});
describe('native OCR context safety and recorded output', () => {
  it('retains actual confidence and reads two 100 elements without promoting numeric fragments', () => {
    expect(ocr100.confidenceOrNull).toBe(0.8333333134651184);
    expect(ocr100.denominationEvidence).toMatchObject({
      reliability: 'STRONG',
      detectedDenominations: [100],
      primaryDenomination: 100,
    });
    expect(hasStrongOCR(ocr100)).toBe(true);
  });
  it('a single noisy 0.785 reading remains weak', () => {
    const evidence = nativeOCREvidence(vivoSingle100);
    expect(evidence.confidenceOrNull).toBe(0.78515625);
    expect(hasStrongOCR(evidence)).toBe(false);
    expect(engine.decide(input(test2, evidence)).status).toBe('LOW_CONFIDENCE');
  });
  it.each([
    'Serial 100',
    '3GN 100',
    'Year 2000',
    '©2000',
    'IMAGE ID 100',
    'AB120005',
    '100.50',
    '100%',
    '1009',
  ])('filters misleading context %s', (text) => {
    expect(
      nativeOCREvidence({ text, elements: [{ text, confidence: 0.99 }] }).denominationEvidence
        ?.detectedDenominations,
    ).toEqual([]);
  });
  it('does not accept reliable conflicting OCR denominations', () => {
    const evidence = nativeOCREvidence({
      text: '₹100\n₹50',
      elements: [
        { text: '₹100', confidence: 0.97 },
        { text: '₹50', confidence: 0.98 },
      ],
    });
    expect(evidence.denominationEvidence?.reliability).toBe('CONFLICTING');
    expect(engine.decide(input(test2, evidence)).status).toBe('MODEL_DISAGREEMENT');
  });

  describe('Real-Device Regression Tests (Sections 27 & 28)', () => {
    // Exact Vivo V20 runtime scores from physical ₹20 test
    const exactVivo20Scores = [
      0.32573357224464417, // 10
      0.37389180064201355, // 20 (top class)
      0.25555452704429626, // 50
      0.033571816980838776, // 100
      0.003234202507088331, // 200
      0.0018194004666047227, // 500
      0.006124875042587519, // UNSUPPORTED_2000
      0.00006983093044254929, // OTHER_INVALID
    ];

    it('Section 27: exact physical ₹20 scan distinguishes currency presence from denomination certainty before recovery', () => {
      const decision = engine.decide(input(exactVivo20Scores, null));

      // Must NOT reject note or claim invalid/unsupported
      expect(decision.status).not.toBe('NO_CURRENCY_DETECTED');
      expect(decision.status).not.toBe('INVALID_CURRENCY_NOTE');
      expect(decision.status).not.toBe('SUCCESS');

      // Intermediate status must be LOW_CONFIDENCE with currency detected
      expect(decision.status).toBe('LOW_CONFIDENCE');
      expect(decision.reasonCodes).toContain('CURRENCY_DETECTED_DENOMINATION_UNCERTAIN');
      expect(decision.reasonCodes).toContain('PRIMARY_EVIDENCE_WEAK');
    });

    it('Section 27: exact physical ₹20 scan resolves to ₹20 through multi-evidence consensus when OCR and Gemini corroborate', () => {
      const ocr20 = nativeOCREvidence({
        text: '₹20\nRESERVE BANK OF INDIA\nTWENTY RUPEES',
        elements: [
          { text: '₹20', confidence: 0.94 },
          { text: 'TWENTY RUPEES', confidence: 0.92 },
        ],
      });
      const gemini20 = {
        detected: 20,
        denomination: 20,
        confidence: 'HIGH' as const,
        visibleNumeral: '20',
        visibleEvidence: [
          'Large numeral 20 visible in bottom right',
          'Greenish-yellow color palette consistent with Mahatma Gandhi New Series 20 rupee note',
        ],
      };

      const decision = engine.decide({
        ...input(exactVivo20Scores, ocr20),
        denominationAssessment: gemini20,
      });

      expect(isRecognitionSuccess(decision)).toBe(true);
      expect(decision.status).toBe('SUCCESS_BY_MULTI_EVIDENCE');
      expect(decision.finalDenomination).toBe('20');
      expect(decision.confidenceLevel).toBe('MODERATE');
      expect(decision.decisionSource).toBe('THREE_WAY_CONSENSUS');
    });

    it('Section 28: physical ₹500 weakly misclassified as ₹50 resolves to ₹500 when OCR and Gemini agree on ₹500', () => {
      // TFLite weakly predicts 50 as top class (0.42) with 500 at 0.05
      const weak50Scores = [
        0.05, // 10
        0.05, // 20
        0.42, // 50 (weak top)
        0.1, // 100
        0.05, // 200
        0.28, // 500 (second)
        0.03, // 2000
        0.02, // OTHER_INVALID
      ];

      const ocr500 = nativeOCREvidence({
        text: '₹500\nRESERVE BANK OF INDIA\nFIVE HUNDRED RUPEES',
        elements: [
          { text: '₹500', confidence: 0.95 },
          { text: 'FIVE HUNDRED RUPEES', confidence: 0.91 },
        ],
      });

      const gemini500 = {
        detected: 500,
        denomination: 500,
        confidence: 'HIGH' as const,
        visibleNumeral: '500',
        visibleEvidence: [
          'Stone grey color palette of Mahatma Gandhi New Series 500 note',
          'Red Fort motif and 500 numeral visible',
        ],
      };

      const decision = engine.decide({
        ...input(weak50Scores, ocr500),
        denominationAssessment: gemini500,
      });

      // Must NEVER return ₹50!
      expect(decision.finalDenomination).not.toBe('50');
      expect(decision.finalDenomination).toBe('500');
      expect(isRecognitionSuccess(decision)).toBe(true);
    });

    it('Section 28: conflicting strong evidence on ambiguous ₹500 note returns MODEL_DISAGREEMENT, never false denomination', () => {
      const weak50Scores = [0.05, 0.05, 0.42, 0.1, 0.05, 0.28, 0.03, 0.02];
      // OCR says 500
      const ocr500 = nativeOCREvidence({
        text: '₹500',
        elements: [{ text: '₹500', confidence: 0.95 }],
      });
      // Gemini contradicts OCR and says 50
      const gemini50 = {
        detected: 50,
        denomination: 50,
        confidence: 'HIGH' as const,
        visibleNumeral: '50',
        visibleEvidence: ['50 numeral visible', 'Hampi with chariot visible'],
      };

      const decision = engine.decide({
        ...input(weak50Scores, ocr500),
        denominationAssessment: gemini50,
      });

      // Must be MODEL_DISAGREEMENT
      expect(decision.status).toBe('MODEL_DISAGREEMENT');
      expect(decision.finalDenomination).toBeNull();
    });

    // Sections 20-23: Specific Regression Suite
    describe('Sections 20-23: Physical Denomination Recovery Regression Suite', () => {
      it('Section 20: ₹20 exact test — TFLite top ₹20 at 37.39% with WEAK OCR and Gemini HIGH recovers ₹20 SUCCESS_BY_MULTI_EVIDENCE', () => {
        const weakOcr20 = nativeOCREvidence({
          text: '20',
          elements: [{ text: '20', confidence: 0.7 }],
        });
        const gemini20 = {
          detected: 20,
          denomination: 20,
          confidence: 'HIGH' as const,
          visibleNumeral: '20',
          visibleEvidence: [
            'Large denomination numeral 20 visible',
            'Ellora Caves motif and greenish-yellow coloring',
          ],
        };

        const decision = engine.decide({
          ...input(exactVivo20Scores, weakOcr20),
          denominationAssessment: gemini20,
        });

        expect(decision.finalDenomination).toBe('20');
        expect(decision.status).toBe('SUCCESS_BY_MULTI_EVIDENCE');
        expect(decision.decisionSource).toBe('TFLITE_GEMINI_CONSENSUS');
      });

      it('Section 20b: ₹20 exact test — TFLite top ₹20 with NO OCR and Gemini HIGH recovers ₹20 SUCCESS_BY_MULTI_EVIDENCE', () => {
        const gemini20 = {
          detected: 20,
          denomination: 20,
          confidence: 'HIGH' as const,
          visibleNumeral: '20',
          visibleEvidence: [
            'Large denomination numeral 20 visible',
            'Ellora Caves motif and greenish-yellow coloring',
          ],
        };

        const decision = engine.decide({
          ...input(exactVivo20Scores, null),
          denominationAssessment: gemini20,
        });

        expect(decision.finalDenomination).toBe('20');
        expect(decision.status).toBe('SUCCESS_BY_MULTI_EVIDENCE');
        expect(decision.decisionSource).toBe('TFLITE_GEMINI_CONSENSUS');
      });

      it('Section 21: ₹500→₹50 regression — weak TFLite 50 with strong OCR 500 and Gemini HIGH 500 resolves to ₹500', () => {
        const weak50Scores = [0.05, 0.05, 0.42, 0.1, 0.05, 0.28, 0.03, 0.02];
        const ocr500 = nativeOCREvidence({
          text: '₹500\nRESERVE BANK OF INDIA',
          elements: [{ text: '₹500', confidence: 0.95 }],
        });
        const gemini500 = {
          detected: 500,
          denomination: 500,
          confidence: 'HIGH' as const,
          visibleNumeral: '500',
          visibleEvidence: [
            'Red Fort motif visible on reverse',
            'Stone grey color palette of 500 note',
          ],
        };

        const decision = engine.decide({
          ...input(weak50Scores, ocr500),
          denominationAssessment: gemini500,
        });

        expect(decision.finalDenomination).toBe('500');
        expect(isRecognitionSuccess(decision)).toBe(true);
      });

      it('Section 22: Random non-note image — OTHER_INVALID mass does NOT recover into a currency note', () => {
        const randomImageScores = [0.01, 0.01, 0.01, 0.01, 0.01, 0.01, 0.01, 0.93];
        const decision = engine.decide(input(randomImageScores, null));

        expect(decision.status).toBe('NO_CURRENCY_DETECTED');
        expect(decision.finalDenomination).toBeNull();
      });

      it('Section 23: ₹2000 priority veto — reliable 2000 evidence is INVALID, never supported denomination', () => {
        const ocr2000 = nativeOCREvidence({
          text: '2000\nRESERVE BANK OF INDIA\nTWO THOUSAND RUPEES',
          elements: [{ text: '2000', confidence: 0.95 }],
        });

        const decision = engine.decide(input(exactVivo20Scores, ocr2000));

        expect(decision.status).toBe('INVALID_CURRENCY_NOTE');
        expect(decision.finalDenomination).toBeNull();
        expect(decision.reasonCodes).toContain('OCR_UNSUPPORTED_2000');
      });
    });
  });
});
