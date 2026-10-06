import { describe, expect, it } from 'vitest';
import { denominationPresence, recoveryEligibility } from '@/decision/DenominationRecovery';
import { CurrencyDecisionEngine } from '@/decision/CurrencyDecisionEngine';
import {
  MODEL_CLASSES,
  isSuccessfulSupportedDenomination,
  type DecisionInput,
} from '@/types/recognition';
import { nativeOCREvidence, extractDenominationTokens } from '@/ocr/OCRService';
import { unknownAcceptableQuality } from '@/camera/ImageQualityAnalyzer';

const exact20 = [
  0.32573357224464417, 0.37389180064201355, 0.25555452704429626, 0.033571816980838776,
  0.003234202507088331, 0.0018194004666047227, 0.006124875042587519, 0.00006983093044254929,
];
const engine = new CurrencyDecisionEngine();
function input(scores = exact20, ocr: DecisionInput['ocr'] = null): DecisionInput {
  const classIndex = scores.indexOf(Math.max(...scores));
  return {
    ml: {
      classIndex,
      className: MODEL_CLASSES[classIndex]!,
      confidence: scores[classIndex]!,
      scores,
      modelVersion: 'fixture',
    },
    ocr,
    gemini: null,
    quality: unknownAcceptableQuality(),
    mlAvailable: true,
    predictionMode: 'on-device',
  };
}
function presence(base = input()) {
  return denominationPresence({
    prediction: base.ml,
    ocr: base.ocr,
    quality: base.quality,
    roiSource: 'GUIDE_ROI',
    width: 1500,
    height: 700,
  });
}
function high(denomination: number) {
  return {
    denomination,
    confidence: 'HIGH',
    visibleNumeral: String(denomination),
    evidence: [
      `Large numeral ${denomination} visible`,
      `Denomination words for ${denomination} rupees visible`,
    ],
  };
}
function strong(denomination: number) {
  return nativeOCREvidence({
    text: `₹${denomination}`,
    elements: [{ text: `₹${denomination}`, confidence: 0.96 }],
  });
}
describe('physical-note low-confidence recovery safeguards', () => {
  it('exact physical 20 is eligible without treating its 0.374 as denomination certainty', () => {
    expect(presence()).toMatchObject({ noteDetected: true, invalidScore: exact20[7] });
    expect(engine.decide(input()).status).toBe('LOW_CONFIDENCE');
    expect(recoveryEligibility(engine.decide(input()), input().ml!, presence())).toMatchObject({
      shouldRunSecondary: true,
      reason: 'LOW_CONFIDENCE_SUPPORTED_NOTE',
      recoveryPath: 'LOW_CONFIDENCE_DENOMINATION_RECOVERY',
    });
  });
  it.each([null, strong(20)])('exact 20 + independent HIGH resolves with or without OCR', (ocr) => {
    const base = input(exact20, ocr);
    const result = engine.decide({
      ...base,
      notePresenceEvidence: presence(base).noteDetected,
      denominationAssessment: high(20),
    });
    expect(result).toMatchObject({
      finalDenomination: '20',
      status: 'SUCCESS_BY_MULTI_EVIDENCE',
      resolutionMethod: ocr
        ? 'LOW_CONFIDENCE_MULTI_EVIDENCE'
        : 'LOW_CONFIDENCE_TFLITE_GEMINI_CONSENSUS',
    });
    expect(isSuccessfulSupportedDenomination(result)).toBe(true);
    expect(result.confidenceLevel).toBe('MODERATE');
  });
  it('matching weak OCR is supporting, never a strong conflict', () => {
    const ocr = nativeOCREvidence({ text: '20', elements: [{ text: '20', confidence: 0.6 }] });
    expect(
      engine.decide({
        ...input(exact20, ocr),
        denominationAssessment: high(20),
        notePresenceEvidence: true,
      }).resolutionMethod,
    ).toBe('LOW_CONFIDENCE_TFLITE_GEMINI_CONSENSUS');
  });
  it('strong OCR500 + HIGH500 overrides weak ML50, but HIGH50 conflicts', () => {
    const base = input([0.05, 0.05, 0.42, 0.1, 0.05, 0.28, 0.03, 0.02], strong(500));
    expect(
      engine.decide({ ...base, notePresenceEvidence: true, denominationAssessment: high(500) })
        .finalDenomination,
    ).toBe('500');
    expect(
      engine.decide({ ...base, notePresenceEvidence: true, denominationAssessment: high(50) })
        .status,
    ).toBe('MODEL_DISAGREEMENT');
  });
  it('reliable 2000 is an absolute veto', () => {
    const base = input(exact20, strong(2000));
    expect(presence(base).reliable2000).toBe(true);
    expect(engine.decide({ ...base, denominationAssessment: high(20) }).status).toBe(
      'INVALID_CURRENCY_NOTE',
    );
  });
  it('dominant invalid image does not recover', () => {
    const base = input([0.01, 0.01, 0.01, 0.01, 0.01, 0.01, 0.01, 0.93]);
    expect(presence(base).noteDetected).toBe(false);
    expect(
      recoveryEligibility(engine.decide(base), base.ml!, presence(base)).shouldRunSecondary,
    ).toBe(false);
    expect(engine.decide({ ...base, denominationAssessment: high(20) }).status).toBe(
      'NO_CURRENCY_DETECTED',
    );
  });
  it('no plausible ROI blocks weak recovery even with agreeing HIGH response', () => {
    expect(
      denominationPresence({
        prediction: input().ml,
        ocr: null,
        quality: input().quality,
        width: 224,
        height: 224,
      }).noteDetected,
    ).toBe(false);
    expect(
      engine.decide({ ...input(), notePresenceEvidence: false, denominationAssessment: high(20) })
        .status,
    ).toBe('LOW_CONFIDENCE');
  });
  it('failed/absent/LOW secondary leaves final uncertainty, never fabricated success', () => {
    for (const denominationAssessment of [
      null,
      { ...high(20), confidence: 'LOW' },
      { bad: true },
    ]) {
      expect(
        engine.decide({ ...input(), notePresenceEvidence: true, denominationAssessment }).status,
      ).toBe('LOW_CONFIDENCE');
    }
  });
  it('standalone 0.90 path remains available offline', () => {
    const base = input([0.01, 0.9, 0.01, 0.02, 0.02, 0.02, 0.01, 0.01]);
    const result = engine.decide(base);
    expect(result.status).toBe('SUCCESS');
    expect(recoveryEligibility(result, base.ml!, presence(base)).shouldRunSecondary).toBe(false);
  });
  it.each(['20', '₹20', 'Rs20', 'TWENTY', 'TWENTYRUPEES', 'बीस रुपये', '२०', 'R20 rupees'])(
    'extracts 20 from %s',
    (text) => {
      expect(extractDenominationTokens(text).map((t) => t.normalized)).toContain('20');
    },
  );
  it.each(['R20', 'Serial R20', '3GN 20', 'AB120005', 'Year 2000'])(
    'does not promote serial/context %s',
    (text) => {
      expect(extractDenominationTokens(text)).toEqual([]);
    },
  );
});
