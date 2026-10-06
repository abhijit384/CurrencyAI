export const RECOGNITION_THRESHOLDS = {
  mlAcceptance: 0.9,
  ocrReliable: 0.72,
  geminiReliable: 0.85,
  unsupportedEvidence: 0.8,
} as const;

// Provisional engineering cutoffs, NOT calibrated probabilities or accuracy claims.
export const CONSENSUS_THRESHOLDS = {
  mlMinimum: 0.55,
  minimumMargin: 0.15,
  mlNearThreshold: 0.85,
  mlStrongMargin: 0.3,
  ocrSingleMinimum: 0.9,
  ocrRepeatedPrimary: 0.8,
  ocrRepeatedCorroboration: 0.45,
  ocrContextMinimum: 0.65,
  geminiAlternativeMinimum: 0.2,
  geminiMinimumVisibleFacts: 2,
} as const;
export type ConsensusThresholds = { [K in keyof typeof CONSENSUS_THRESHOLDS]: number };

export const VISUAL_ASSISTANCE_DISCLAIMER =
  'This AI visual analysis is for assistance only and does not guarantee authenticity. For official verification, use authorized banking or RBI verification methods.';
