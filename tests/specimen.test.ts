import { describe, expect, it } from 'vitest';
import { nativeOCREvidence } from '@/ocr/OCRService';
import { specimenMarkings, reliableSpecimenOCR } from '@/ocr/SpecimenEvidence';
import { CurrencyDecisionEngine } from '@/decision/CurrencyDecisionEngine';
import { unknownAcceptableQuality } from '@/camera/ImageQualityAnalyzer';
import { applySecurityEvidence } from '@/security/SecurityDecisionEngine';
import { specimenDecision } from '@/security/SpecimenDecision';
import { securityVoiceMessage } from '@/security/SecurityVoiceMessage';
import { resultReasons } from '@/components/resultCopy';
import { MODEL_CLASSES, type DecisionInput } from '@/types/recognition';
const local = (value: '10' | '500' | 'UNSUPPORTED_2000', ocr: DecisionInput['ocr'] = null) => {
  const scores = MODEL_CLASSES.map((v) => (v === value ? 0.93 : 0.01));
  return new CurrencyDecisionEngine().decide({
    ml: {
      classIndex: MODEL_CLASSES.indexOf(value),
      className: value,
      confidence: 0.93,
      scores,
      modelVersion: 'test',
    },
    ocr,
    gemini: null,
    quality: unknownAcceptableQuality(),
    predictionMode: 'on-device',
    mlAvailable: true,
  });
};
const evidence = (text: string, confidence: number | null) =>
  nativeOCREvidence({ text, elements: [{ text, confidence }] });
const online = {
  documentType: 'NORMAL_BANKNOTE',
  assessment: 'VISUALLY_CONSISTENT',
  observations: ['Visible numeral design matches.'],
  confidence: 'HIGH',
};
describe('specimen safety independently of denomination', () => {
  it.each([
    'SPECIMEN',
    'Specimen',
    'S P E C I M E N',
    'S.P.E.C.I.M.E.N',
    'SAMPLE',
    'NOT LEGAL TENDER',
    'PLAY MONEY',
    'FOR MOTION PICTURE USE ONLY',
    'REPRODUCTION',
    'COPY',
  ])('detects exact normalized %s', (text) => {
    expect(reliableSpecimenOCR(evidence(text, 0.95))).toBe(true);
    expect(local('500', evidence(text, 0.95)).visualSecurity.assessment).toBe('SPECIMEN_OR_SAMPLE');
  });
  it.each([
    'SAMPLES',
    'EXAMPLE',
    'SPECIMENS',
    'SPECIMENLIKE',
    'COPYRIGHT',
    'SCOPY',
    'SAMPLER',
    'SPECIAL MEN',
  ])('does not match substring %s', (text) => expect(specimenMarkings(text)).toEqual([]));
  it.each([null, 0.05, 0.8])(
    'single weak marking %s is not a veto or a repeated reading',
    (confidence) => {
      const ocr = evidence('S P E C I M E N', confidence);
      expect(reliableSpecimenOCR(ocr)).toBe(false);
      expect(applySecurityEvidence(local('500', ocr), online).visualSecurity.assessment).toBe(
        'VISUALLY_CONSISTENT',
      );
    },
  );
  it('uses existing repeated-reading threshold and marking-specific confidence', () => {
    const ocr = nativeOCREvidence({
      text: 'SPECIMEN\nSPECIMEN\n₹500',
      elements: [
        { text: 'SPECIMEN', confidence: 0.8 },
        { text: 'SPECIMEN', confidence: 0.45 },
        { text: '₹500', confidence: 0.99 },
      ],
    });
    expect(reliableSpecimenOCR(ocr)).toBe(true);
    const weak = nativeOCREvidence({
      text: 'SPECIMEN\n₹500',
      elements: [
        { text: 'SPECIMEN', confidence: 0.05 },
        { text: '₹500', confidence: 0.99 },
      ],
    });
    expect(reliableSpecimenOCR(weak)).toBe(false);
  });
  it('reconstructs multi-element phrases using their weakest confidence', () => {
    const make = (c: number) =>
      nativeOCREvidence({
        text: 'NOT LEGAL TENDER',
        elements: [
          { text: 'NOT', confidence: 0.99 },
          { text: 'LEGAL', confidence: c },
          { text: 'TENDER', confidence: 0.99 },
        ],
      });
    expect(reliableSpecimenOCR(make(0.95))).toBe(true);
    expect(reliableSpecimenOCR(make(0.1))).toBe(false);
  });
  it('preserves 500 and a specimen veto against later REAL evidence or malformed results', () => {
    const decision = local('500', evidence('SPECIMEN', 0.96));
    for (const value of [online, null, { documentType: 'NORMAL_BANKNOTE' }]) {
      const final = applySecurityEvidence(decision, value);
      expect(final.finalDenomination).toBe('500');
      expect(final.visualSecurity.assessment).toBe('SPECIMEN_OR_SAMPLE');
    }
    expect(resultReasons(decision.visualSecurity)).toContain('"SPECIMEN" marking detected.');
    expect(securityVoiceMessage(decision.visualSecurity.assessment, '500')).toBe(
      '500 rupees. Specimen note. This is not valid circulating currency.',
    );
  });
  it('Gemini specimen overrides even a contradictory visually-consistent assessment', () => {
    const final = applySecurityEvidence(local('500'), {
      ...online,
      documentType: 'SPECIMEN_OR_SAMPLE',
    });
    expect(final.finalDenomination).toBe('500');
    expect(final.visualSecurity.assessment).toBe('SPECIMEN_OR_SAMPLE');
  });
  it.each(['10', '500'] as const)(
    'normal %s stays REAL; suspicious stays FAKE; unable stays unable',
    (value) => {
      for (const assessment of ['VISUALLY_CONSISTENT', 'SUSPICIOUS', 'UNABLE_TO_VERIFY']) {
        const final = applySecurityEvidence(local(value), { ...online, assessment });
        expect(final.visualSecurity.assessment).toBe(assessment);
        expect(final.finalDenomination).toBe(value);
      }
    },
  );
  it('UNKNOWN cannot map to REAL', () =>
    expect(
      applySecurityEvidence(local('500'), { ...online, documentType: 'UNKNOWN' }).visualSecurity
        .assessment,
    ).toBe('UNABLE_TO_VERIFY'));
  it('unsupported 2000 keeps its original invalid result over specimen', () => {
    const decision = local('UNSUPPORTED_2000', evidence('SPECIMEN', 0.96));
    expect(decision.status).toBe('INVALID_CURRENCY_NOTE');
    expect(specimenDecision(decision)).toBe(decision);
    expect(applySecurityEvidence(decision, { ...online, documentType: 'SPECIMEN_OR_SAMPLE' })).toBe(
      decision,
    );
  });
});
