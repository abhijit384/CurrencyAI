import { createRequire } from 'node:module';
import { createElement, type ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => ({
  StyleSheet: { create: (value: unknown) => value },
  Text: ({ children }: { children?: ReactNode }) => createElement('span', {}, children),
  View: ({ children }: { children?: ReactNode }) => createElement('div', {}, children),
}));
vi.mock('react-native-reanimated', () => ({
  default: { View: 'div' },
  useAnimatedStyle: (style: () => unknown) => style(),
  useSharedValue: (value: unknown) => ({ value }),
  withTiming: (value: unknown) => value,
}));
vi.mock('@/components/ui', () => ({
  ResultRevealCard: ({ children }: { children?: ReactNode }) =>
    createElement('article', {}, children),
  StatusPill: ({ children }: { children?: ReactNode }) => createElement('span', {}, children),
}));
import { ScanResultSummary } from '@/components/ScanResultSummary';
import { specimenDecision } from '@/security/SpecimenDecision';
import type { RecognitionDecision } from '@/types/recognition';
const { renderToStaticMarkup } = createRequire(import.meta.url)('react-dom/server') as {
  renderToStaticMarkup: (node: ReactNode) => string;
};
const base: RecognitionDecision = {
  status: 'SUCCESS',
  finalDenomination: '500',
  confidenceLevel: 'HIGH',
  reasonCodes: [],
  needsRetake: false,
  predictionMode: 'on-device',
  isDemo: false,
  visualSecurity: {
    status: 'NO_OBVIOUS_ANOMALY',
    assessment: 'VISUALLY_CONSISTENT',
    message: 'Visible design matches.',
    observations: ['Visible design matches.'],
    features: [],
  },
};
const render = (decision: RecognitionDecision) =>
  renderToStaticMarkup(
    createElement(ScanResultSummary, {
      decision,
      announcement: 'Result',
      failureMessage: 'Unknown',
    }),
  );
describe('actual result component specimen presentation', () => {
  it('shows resolved denomination, SPECIMEN and non-circulating reasons, never REAL or FAKE', () => {
    const html = render(specimenDecision(base, ['SPECIMEN']));
    expect(html).toContain('₹500');
    expect(html).toContain('SPECIMEN');
    expect(html).toContain('Not Valid Currency');
    expect(html).toContain('marking detected.');
    expect(html).not.toContain('REAL');
    expect(html).not.toContain('FAKE');
  });
  it('a contradictory stored visually consistent flag cannot override specimen document type', () => {
    const html = render({
      ...base,
      visualSecurity: { ...base.visualSecurity, documentType: 'SPECIMEN_OR_SAMPLE' },
    });
    expect(html).toContain('SPECIMEN');
    expect(html).not.toContain('REAL');
  });
  it('can present specimen when denomination remains unresolved without guessing 500', () => {
    const html = render(
      specimenDecision({ ...base, status: 'LOW_CONFIDENCE', finalDenomination: null }, [
        'SPECIMEN',
      ]),
    );
    expect(html).toContain('SPECIMEN');
    expect(html).not.toContain('₹500');
    expect(html).not.toContain('REAL');
  });
  it('keeps normal REAL/FAKE presentation', () => {
    expect(render(base)).toContain('Why Real');
    expect(
      render({
        ...base,
        visualSecurity: {
          ...base.visualSecurity,
          assessment: 'SUSPICIOUS',
          suspiciousObservations: ['Print placement differs.'],
        },
      }),
    ).toContain('Why Fake');
  });
});
