import type { RecognitionDecision } from '@/types/recognition';
export const specimenDecision = (
  decision: RecognitionDecision,
  markings: readonly string[] = [],
): RecognitionDecision => {
  // Existing reliable unsupported-2000 handling always wins.
  if (decision.status === 'INVALID_CURRENCY_NOTE') return decision;
  const reasons = [
    markings.length
      ? '"' + markings[0] + '" marking detected.'
      : 'Image analysis classified this item as a specimen or sample.',
    'This item is not a normal circulating banknote.',
  ];
  return {
    ...decision,
    reasonCodes: [...new Set([...decision.reasonCodes, 'SPECIMEN_NOTE'])],
    visualSecurity: {
      documentType: 'SPECIMEN_OR_SAMPLE',
      assessment: 'SPECIMEN_OR_SAMPLE',
      status: 'SPECIMEN_OR_SAMPLE',
      reasonCode: 'SPECIMEN_NOTE',
      confidence: 'HIGH',
      message: 'This is not valid circulating currency.',
      observations: [],
      suspiciousObservations: reasons,
      limitations: [],
      features: [],
    },
    securityAssessment: {
      documentType: 'SPECIMEN_OR_SAMPLE',
      assessment: 'SPECIMEN_OR_SAMPLE',
      confidence: 'HIGH',
      observations: [],
      suspiciousObservations: reasons,
      limitations: [],
    },
  };
};
export const isSpecimenDecision = (decision: RecognitionDecision) =>
  decision.status !== 'INVALID_CURRENCY_NOTE' &&
  (decision.visualSecurity.documentType === 'SPECIMEN_OR_SAMPLE' ||
    decision.visualSecurity.assessment === 'SPECIMEN_OR_SAMPLE');
