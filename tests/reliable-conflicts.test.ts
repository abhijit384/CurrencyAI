import { describe, expect, it } from 'vitest';
import { CurrencyDecisionEngine } from '@/decision/CurrencyDecisionEngine';
import { unknownAcceptableQuality } from '@/camera/ImageQualityAnalyzer';
import { nativeOCREvidence, parseCurrencyNumerals } from '@/ocr/OCRService';
import { MODEL_CLASSES, type DecisionInput } from '@/types/recognition';

function fixture(
  denomination: string,
  confidence: number,
  ocr: DecisionInput['ocr'],
  secondary: number,
): DecisionInput {
  const index = MODEL_CLASSES.indexOf(denomination as (typeof MODEL_CLASSES)[number]);
  const scores = MODEL_CLASSES.map((_, i) => (i === index ? confidence : (1 - confidence) / 7));
  return {
    scanId: 'reliable-conflict-fixture',
    ml: {
      classIndex: index,
      className: MODEL_CLASSES[index]!,
      confidence,
      scores,
      modelVersion: 'fixture',
    },
    ocr,
    gemini: null,
    quality: unknownAcceptableQuality(),
    predictionMode: 'on-device',
    mlAvailable: true,
    notePresenceEvidence: true,
    denominationAssessment: {
      denomination: secondary,
      confidence: 'HIGH',
      visibleNumeral: String(secondary),
      evidence: ['Visible denomination numeral.', 'Visible denomination words.'],
    },
  };
}
const engine = new CurrencyDecisionEngine();
describe('reliability-aware denomination conflicts', () => {
  it.each([
    ['500', 0.62, '50', 500],
    ['10', 0.48, '20', 10],
    ['500', 0.62, '', 500],
  ])('resolves %s with HIGH Gemini and noisy/absent OCR', (denom, conf, ocr, secondary) => {
    expect(
      engine.decide(
        fixture(
          String(denom),
          Number(conf),
          parseCurrencyNumerals(String(ocr), 0.3),
          Number(secondary),
        ),
      ),
    ).toMatchObject({ status: 'SUCCESS_BY_MULTI_EVIDENCE', finalDenomination: denom });
  });
  it('ignores an unverified CONFLICTING numeral label', () => {
    expect(
      engine.decide(fixture('500', 0.62, parseCurrencyNumerals('50\n500', 0.3), 500)),
    ).toMatchObject({ status: 'SUCCESS_BY_MULTI_EVIDENCE', finalDenomination: '500' });
  });
  it('uses matching WEAK OCR as support when the local top class is uncertain', () => {
    expect(
      engine.decide(fixture('50', 0.48, parseCurrencyNumerals('500', 0.3), 500)),
    ).toMatchObject({ status: 'SUCCESS_BY_MULTI_EVIDENCE', finalDenomination: '500' });
  });
  it('does not call uncertainty with no supporting OCR a disagreement', () => {
    expect(engine.decide(fixture('50', 0.617, null, 10))).toMatchObject({
      status: 'LOW_CONFIDENCE',
      finalDenomination: null,
    });
  });
  it('retains a true high local/strong OCR conflict with HIGH Gemini', () => {
    const ocr = nativeOCREvidence({ text: '₹500', elements: [{ text: '₹500', confidence: 0.96 }] });
    expect(engine.decide(fixture('500', 0.95, ocr, 50)).status).toBe('MODEL_DISAGREEMENT');
  });
  it('retains strong OCR conflict even when Gemini matches weak local evidence', () => {
    const ocr = nativeOCREvidence({ text: '₹500', elements: [{ text: '₹500', confidence: 0.96 }] });
    expect(engine.decide(fixture('50', 0.48, ocr, 50)).status).toBe('MODEL_DISAGREEMENT');
  });
  it('retains two independently reliable conflicting OCR readings', () => {
    const ocr = nativeOCREvidence({
      text: '₹50\n₹500',
      elements: [
        { text: '₹50', confidence: 0.96 },
        { text: '₹500', confidence: 0.96 },
      ],
    });
    expect(engine.decide(fixture('500', 0.62, ocr, 500)).status).toBe('MODEL_DISAGREEMENT');
  });
  it('retains the absolute reliable ₹2000 veto', () => {
    const ocr = nativeOCREvidence({
      text: '₹2000',
      elements: [{ text: '₹2000', confidence: 0.96 }],
    });
    expect(engine.decide(fixture('500', 0.62, ocr, 500)).status).toBe('INVALID_CURRENCY_NOTE');
  });
});
