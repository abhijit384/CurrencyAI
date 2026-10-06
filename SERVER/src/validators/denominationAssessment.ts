import { z } from 'zod';

const safeText = z
  .string()
  .trim()
  .min(1)
  .max(320)
  .refine(
    (s) => !/\b(real|fake|genuine|counterfeit|authenticated|authentic)\b/i.test(s),
    'Authenticity claims are strictly prohibited',
  );

const denominationValue = z
  .union([
    z.literal(10),
    z.literal(20),
    z.literal(50),
    z.literal(100),
    z.literal(200),
    z.literal(500),
    z.literal(2000),
  ])
  .nullable();

export const securityAssessmentSubSchema = z.strictObject({
  documentType: z.enum(['NORMAL_BANKNOTE', 'SPECIMEN_OR_SAMPLE', 'UNKNOWN']).optional(),
  assessment: z.enum(['VISUALLY_CONSISTENT', 'SUSPICIOUS', 'UNABLE_TO_VERIFY']),
  confidence: z.enum(['HIGH', 'MEDIUM', 'LOW']).optional(),
  observations: z.array(safeText).max(15).optional().default([]),
  suspiciousObservations: z.array(safeText).max(15).optional().default([]),
  limitations: z.array(safeText).max(15).optional().default([]),
});

export const denominationAssessmentSchema = z
  .strictObject({
    denomination: denominationValue.optional(),
    detected: denominationValue.optional(),
    confidence: z.enum(['HIGH', 'MEDIUM', 'LOW']),
    visibleNumeral: z.enum(['10', '20', '50', '100', '200', '500', '2000']).nullable().optional(),
    evidence: z.array(safeText).max(8).optional(),
    visibleEvidence: z.array(safeText).max(8).optional(),
    securityAssessment: securityAssessmentSubSchema.optional(),
  })
  .refine(
    (data) =>
      data.denomination === undefined ||
      data.detected === undefined ||
      data.denomination === data.detected,
    { message: 'Conflicting denomination aliases' },
  )
  .refine(
    (data) =>
      !data.visibleNumeral ||
      (data.denomination ?? data.detected) == null ||
      Number(data.visibleNumeral) === (data.denomination ?? data.detected),
    { message: 'Conflicting visible numeral' },
  )
  .refine(
    (data) =>
      (data.denomination !== undefined || data.detected !== undefined) &&
      (data.evidence !== undefined || data.visibleEvidence !== undefined),
    { message: 'Must include denomination/detected and evidence/visibleEvidence' },
  );

export const denominationOutputSchema = z.strictObject({
  denominationAssessment: denominationAssessmentSchema,
  securityAssessment: securityAssessmentSubSchema.optional(),
});
