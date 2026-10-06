import { describe, expect, it } from 'vitest';
import { conciseResultReasons, resultReasons } from '@/components/resultCopy';
import { securityVoiceMessage } from '@/security/SecurityVoiceMessage';
import type { VisualSecurityAnalysis } from '@/types/recognition';

const security = (assessment: VisualSecurityAnalysis['assessment']): VisualSecurityAnalysis => ({
  assessment,
  status: 'NO_OBVIOUS_ANOMALY',
  message: 'Visible features are obscured.',
  features: [],
  observations: [
    'Portrait placement matches.',
    'Numeral design matches.',
    'Printed emblem matches.',
    'Fourth observation.',
  ],
  suspiciousObservations: [
    'The emblem placement differs.',
    'Security thread appearance differs.',
    'Third suspicious observation.',
  ],
  limitations: ['Glare obscures the printed features.', 'Second limitation.'],
});
describe('presentation uses existing evidence without changing a decision', () => {
  it('limits to three distinct reasons and removes repetitive punctuation, articles and whitespace', () => {
    expect(
      conciseResultReasons([
        ' ✓  The portrait placement matches. ',
        'Portrait placement matches!',
        'Numeral design matches.',
        'Printed emblem matches.',
        'Fourth observation.',
      ]),
    ).toEqual([
      'The portrait placement matches.',
      'Numeral design matches.',
      'Printed emblem matches.',
    ]);
  });
  it('keeps contradictory wording distinct rather than changing its meaning while deduplicating', () => {
    expect(
      conciseResultReasons(['The emblem is present.', 'The emblem is not present.']),
    ).toHaveLength(2);
  });
  it.each(['VISUALLY_CONSISTENT', 'SUSPICIOUS', 'UNABLE_TO_VERIFY'] as const)(
    'preserves a complete long %s reason through presentation without mutating source evidence',
    (assessment) => {
      const reason =
        'RBI seal with tiger and palm tree is visible near the expected position on the note.';
      const longReason =
        'The printed denomination text, portrait and number panels remain visible across the unobscured portion of this note, allowing the visible layout and emblem placement to be compared with the expected design without assuming anything about features hidden by the hand.';
      const value = {
        ...security(assessment),
        observations: ['Portrait placement matches.', longReason, reason],
        suspiciousObservations: ['Portrait placement differs.', longReason, reason],
        limitations: [longReason],
      };
      const before = JSON.stringify(value);
      expect(resultReasons(value)).toEqual(
        assessment === 'VISUALLY_CONSISTENT'
          ? value.observations
          : assessment === 'SUSPICIOUS'
            ? value.suspiciousObservations
            : value.limitations,
      );
      expect(JSON.stringify(value)).toBe(before);
    },
  );
  it('does not invent an ending if the incoming reason itself stops at near the', () => {
    const incomplete = 'RBI seal with tiger and palm tree is visible near the';
    const value = { ...security('VISUALLY_CONSISTENT'), observations: [incomplete] };
    expect(resultReasons(value)).toEqual([incomplete]);
  });
  it('keeps REAL and FAKE reasons in their existing positive and suspicious evidence buckets', () => {
    const real = security('VISUALLY_CONSISTENT');
    const fake = security('SUSPICIOUS');
    const before = JSON.stringify([real, fake]);
    expect(resultReasons(real)).toEqual(real.observations!.slice(0, 3));
    expect(resultReasons(fake)).toEqual(fake.suspiciousObservations);
    expect(JSON.stringify([real, fake])).toBe(before);
  });
  it('uses only existing matching feature details when an observation list is absent', () => {
    const value = {
      ...security('SUSPICIOUS'),
      observations: [],
      suspiciousObservations: [],
      features: [
        {
          id: 'layout',
          label: 'Layout',
          status: 'REQUIRES_CHECK' as const,
          detail: 'The layout differs.',
        },
        {
          id: 'numerals',
          label: 'Numerals',
          status: 'CONSISTENT' as const,
          detail: 'Numeral design matches.',
        },
        {
          id: 'uv',
          label: 'UV',
          status: 'NOT_ASSESSED' as const,
          detail: 'Not visible in this image.',
        },
      ],
    };
    expect(resultReasons(value)).toEqual(['The layout differs.']);
    expect(resultReasons({ ...value, assessment: 'VISUALLY_CONSISTENT' })).toEqual([
      'Numeral design matches.',
    ]);
  });
  it('keeps one existing limitation for an inconclusive result and never invents missing facts', () => {
    expect(resultReasons(security('UNABLE_TO_VERIFY'))).toEqual([
      'Glare obscures the printed features.',
    ]);
    expect(
      resultReasons({ ...security('VISUALLY_CONSISTENT'), observations: [], features: [] }),
    ).toEqual([]);
    expect(resultReasons(undefined)).toEqual([]);
  });
  it('excludes diagnostics and raw JSON from normal result reasons', () => {
    expect(
      conciseResultReasons([
        'TFLite score 0.98',
        'OCR confidence HIGH',
        'Gemini confidence HIGH',
        'ROI dimensions 500 x 250',
        'HTTP 503',
        'SUCCESS_BY_MULTI_EVIDENCE',
        '{"raw":"json"}',
        'The visible layout matches.',
      ]),
    ).toEqual(['The visible layout matches.']);
  });
  it('speaks one actual REAL reason and up to two distinct FAKE reasons without technical metadata', () => {
    expect(
      securityVoiceMessage('VISUALLY_CONSISTENT', 10, {
        recognitionConfidencePercent: 98,
        securityConfidence: 'HIGH',
        reasons: ['Numeral design matches.', 'Portrait placement matches.'],
      }),
    ).toBe('10 rupees. Real. Numeral design matches.');
    expect(
      securityVoiceMessage('SUSPICIOUS', 500, {
        reasons: [
          'Emblem placement differs.',
          'Emblem placement differs!',
          'Thread appearance differs.',
          'Third observation.',
        ],
      }),
    ).toBe('Warning. 500 rupees. Fake. Emblem placement differs. Thread appearance differs.');
  });
});
