// Provisional request safeguards. Keep aligned with the mobile policy (regression-tested).
// These do not make this server the primary classifier or authenticate a banknote.
export const EVIDENCE_REQUEST_POLICY = {
  standaloneMinimum: 0.9,
  consensusMinimum: 0.55,
  consensusMargin: 0.15,
  secondaryAlternativeMinimum: 0.2,
  secondaryMinimumFacts: 2,
} as const;
