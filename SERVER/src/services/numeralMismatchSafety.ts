interface LocalOCR {
  denominationEvidence?: {
    reliability: string;
    reliableDenominations: number[];
  };
}
interface Observation { feature: string; status: string; reason: string }
interface VisualEvidence {
  documentType?: string;
  assessment?: string;
  securityAssessment?: string;
  observations?: (string | Observation)[];
  suspiciousObservations?: string[];
  suspiciousEvidence?: string[];
  warnings?: string[];
  limitations?: string[];
}
const explanation = 'The claimed denomination contradiction was not independently confirmed. Visual security could not be verified.';
export function isNumeralMismatchClaim(text: string): boolean {
  return /(?:numeral|denomination|digit|rupee|₹)/i.test(text) &&
    /(?:mismatch|contradict|inconsisten|incorrect|altered|wrong|conflict|instead|anomal|different|mixing|whereas|versus)/i.test(text);
}
function claimedValues(text: string): number[] {
  const digits = text.replace(/[०-९]/g, (digit) => String('०१२३४५६७८९'.indexOf(digit)));
  const words = digits.replace(/\b(?:one|two|three|five) hundred\b/gi, (word) =>
    ({ 'one hundred': '100', 'two hundred': '200', 'three hundred': '300', 'five hundred': '500' })[word.toLowerCase()]!);
  return [...words.matchAll(/\b(?:10|20|50|100|200|300|500|2000)\b/g)].map((match) => Number(match[0]));
}
/** Class scores or Gemini's own prose cannot independently corroborate printed conflicts. */
export function guardNumeralMismatch<T extends VisualEvidence>(
  evidence: T, establishedDenomination: number | null, ocr: LocalOCR | null | undefined,
): T {
  const assessment = evidence.assessment ?? evidence.securityAssessment;
  if (assessment !== 'SUSPICIOUS' || evidence.documentType === 'SPECIMEN_OR_SAMPLE') return evidence;
  const observations = evidence.observations ?? [];
  const objectSuspicion = observations.flatMap((item) => typeof item !== 'string' &&
    (item.status === 'ABSENT' || (item.feature === 'reproduction_artifacts' && item.status === 'PRESENT'))
      ? [item.reason] : []);
  const reasons = [...(evidence.suspiciousObservations ?? []), ...(evidence.suspiciousEvidence ?? []), ...objectSuspicion];
  // Legacy combined outputs can place their only suspicious reason in string observations.
  const candidates = reasons.length ? reasons : observations.filter((item): item is string => typeof item === 'string');
  const claims = candidates.filter(isNumeralMismatchClaim);
  if (!claims.length) return evidence;
  const local = ocr?.denominationEvidence;
  const reliable = local && ['STRONG', 'CONFLICTING'].includes(local.reliability)
    ? [...new Set(local.reliableDenominations)] : [];
  const corroborated = establishedDenomination !== null && reliable.includes(establishedDenomination) &&
    claims.some((claim) => {
      const values = claimedValues(claim);
      return reliable.some((value) => value !== establishedDenomination && (!values.length || values.includes(value)));
    });
  if (corroborated) return evidence;
  // Other concrete suspicious evidence continues through the existing decision policy.
  const otherSecurityEvidence = candidates.some((reason) => !isNumeralMismatchClaim(reason) &&
    !/(?:handwritten|pen (?:mark|scribble)|scribble|circulation wear|lighting|blur|glare)/i.test(reason));
  if (otherSecurityEvidence) return evidence;
  const result = { ...evidence };
  if ('assessment' in evidence) result.assessment = 'UNABLE_TO_VERIFY';
  if ('securityAssessment' in evidence) result.securityAssessment = 'UNABLE_TO_VERIFY';
  result.suspiciousObservations = [];
  if ('suspiciousEvidence' in evidence) result.suspiciousEvidence = [];
  result.observations = observations.filter((item) => !isNumeralMismatchClaim(typeof item === 'string' ? item : item.reason));
  if ('warnings' in evidence) result.warnings = [...(evidence.warnings ?? []), explanation].slice(-8);
  else result.limitations = [...(evidence.limitations ?? []), explanation].slice(-15);
  return result;
}
