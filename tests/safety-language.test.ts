import { describe, expect, it } from 'vitest';
import { SuspiciousNoteAnalysisService } from '@/services/SuspiciousNoteAnalysisService';
import type { DecisionInput } from '@/types/recognition';
const service = new SuspiciousNoteAnalysisService();
const input: DecisionInput = {
  ml: {
    classIndex: 5,
    className: '500',
    confidence: 0.96,
    scores: [0.005, 0.005, 0.005, 0.005, 0.005, 0.96, 0.01, 0.005],
    modelVersion: 'test',
  },
  ocr: {
    rawText: '500',
    detectedNumerals: ['500'],
    denominationCandidate: '500',
    confidenceOrNull: 0.9,
    unsupported2000Evidence: false,
  },
  gemini: {
    noteDetected: true,
    denominationCandidate: '500',
    visibleNumeral: '500',
    confidence: 0.9,
    imageQuality: 'good',
    unsupported2000Evidence: false,
    visualAssistance: 'NO_OBVIOUS_ANOMALY',
    visibleFeatures: [
      {
        id: 'layout',
        label: 'Layout',
        status: 'CONSISTENT',
        detail: 'Major visible regions are consistent.',
      },
    ],
  },
  quality: {
    acceptable: true,
    blurScore: 100,
    brightness: 'good',
    contrast: 'good',
    glareDetected: false,
    noteCoverage: 0.8,
    perspectiveAcceptable: true,
    multipleNotesLikely: false,
    reasonCodes: [],
  },
  predictionMode: 'on-device',
  mlAvailable: true,
};
describe('visual assistance safety', () => {
  it('never produces authenticity claims', () => {
    const results = [
      service.unavailable(),
      service.analyze(input, '500'),
      service.analyze({ ...input, quality: { ...input.quality, acceptable: false } }, '500'),
      service.analyze(
        { ...input, gemini: { ...input.gemini!, denominationCandidate: '100' } },
        '500',
      ),
    ];
    const text = results
      .map((value) => value.message)
      .join(' ')
      .toUpperCase();
    for (const forbidden of ['REAL NOTE', 'FAKE NOTE', 'GENUINE', 'COUNTERFEIT CONFIRMED'])
      expect(text).not.toContain(forbidden);
  });
  it('reports no obvious anomaly only with visible consistent evidence', () =>
    expect(service.analyze(input, '500').status).toBe('NO_OBVIOUS_ANOMALY'));
  it('requires further checking when evidence disagrees', () =>
    expect(
      service.analyze(
        { ...input, gemini: { ...input.gemini!, denominationCandidate: '100' } },
        '500',
      ).status,
    ).toBe('NEEDS_FURTHER_CHECK'));
  it('rejects poor image quality before feature analysis', () =>
    expect(
      service.analyze({ ...input, quality: { ...input.quality, acceptable: false } }, '500').status,
    ).toBe('INSUFFICIENT_IMAGE'));
  it('reports unavailable when Gemini evidence is absent', () =>
    expect(service.analyze({ ...input, gemini: null }, '500').status).toBe('ANALYSIS_UNAVAILABLE'));
});
