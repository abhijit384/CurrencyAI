import { describe, expect, it } from 'vitest';
import { CurrencyDecisionEngine } from '@/decision/CurrencyDecisionEngine';
import type { DecisionInput, ModelClass } from '@/types/recognition';

const engine = new CurrencyDecisionEngine();
const base = (className: ModelClass): DecisionInput => ({
  ml: { className, probability: 0.95, modelVersion: 'test' },
  ocr: null,
  gemini: null,
  quality: { acceptable: true, blurScore: 100, brightness: 'good', contrast: 'good', glareDetected: false, noteCoverage: 0.8, perspectiveAcceptable: true, multipleNotesLikely: false, reasonCodes: [] },
  predictionMode: 'on-device',
  mlAvailable: true,
});

describe('CurrencyDecisionEngine safety rules', () => {
  for (const denomination of ['10', '20', '50', '100', '200', '500'] as const) {
    it(`${denomination} is valid`, () => expect(engine.decide(base(denomination))).toMatchObject({ status: 'SUCCESS', finalDenomination: denomination }));
  }
  it('blocks the unsupported 2000 class without confidence', () => expect(engine.decide(base('UNSUPPORTED_2000'))).toMatchObject({ status: 'INVALID_CURRENCY_NOTE', finalDenomination: null, confidenceLevel: null }));
  it('never maps 2000 to 500', () => expect(engine.decide(base('UNSUPPORTED_2000')).finalDenomination).not.toBe('500'));
  it('blocks reliable OCR 2000 evidence', () => expect(engine.decide({ ...base('500'), ocr: { rawText: '2000', detectedNumerals: ['2000'], denominationCandidate: null, confidenceOrNull: 0.95, unsupported2000Evidence: true } }).status).toBe('INVALID_CURRENCY_NOTE'));
  it('blocks reliable Gemini 2000 evidence', () => expect(engine.decide({ ...base('500'), gemini: { noteDetected: true, denominationCandidate: null, visibleNumeral: '2000', confidence: 0.9, imageQuality: 'good', unsupported2000Evidence: true, visualAssistance: 'NEEDS_FURTHER_CHECK' } }).status).toBe('INVALID_CURRENCY_NOTE'));
  it('rejects poor image', () => expect(engine.decide({ ...base('500'), quality: { ...base('500').quality, acceptable: false, reasonCodes: ['BLUR'] } }).status).toBe('INSUFFICIENT_IMAGE'));
  it('rejects multiple notes', () => expect(engine.decide({ ...base('500'), quality: { ...base('500').quality, multipleNotesLikely: true } }).status).toBe('MULTIPLE_NOTES'));
  it('rejects non-currency', () => expect(engine.decide(base('OTHER_INVALID')).status).toBe('NO_CURRENCY_DETECTED'));
  it('reports serious ML/OCR disagreement', () => expect(engine.decide({ ...base('500'), ocr: { rawText: '100', detectedNumerals: ['100'], denominationCandidate: '100', confidenceOrNull: 0.9, unsupported2000Evidence: false } }).status).toBe('MODEL_DISAGREEMENT'));
  it('does not fabricate unavailable ML', () => expect(engine.decide({ ...base('500'), ml: null, mlAvailable: false }).status).toBe('MODEL_UNAVAILABLE'));
});
