import { z } from 'zod';
export const userSchema = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string(),
  emailVerified: z.boolean(),
  phoneNumber: z.string().nullable(),
  dateOfBirth: z.string().nullable(),
});
export const statusSchema = z.enum(['REAL', 'FAKE', 'SPECIMEN', 'UNABLE_TO_VERIFY', 'INVALID', 'MULTIPLE_NOTES']);
export const resultSchema = z
  .object({
    scanId: z.string(),
    denomination: z
      .union([
        z.literal(10),
        z.literal(20),
        z.literal(50),
        z.literal(100),
        z.literal(200),
        z.literal(500),
      ])
      .nullable(),
    status: statusSchema,
    reasons: z.array(z.string()),
    limitations: z.array(z.string()),
    message: z.string(),
    historyId: z.string().optional(),
  })
  .transform((result) =>
    result.denomination === null && result.status === 'REAL'
      ? { ...result, status: 'UNABLE_TO_VERIFY' as const }
      : result,
  );
export const historySchema = z.object({
  total: z.number(),
  history: z.array(
    z.object({
      id: z.string(),
      createdAt: z.string(),
      denomination: z.string().nullable(),
      status: statusSchema,
      reasons: z.array(z.string()),
      source: z.string(),
    }),
  ),
});
export type User = z.infer<typeof userSchema>;
export type ScanResult = z.infer<typeof resultSchema>;
export type History = z.infer<typeof historySchema>;
export function statusLabel(status: ScanResult['status']) {
  if (status === 'MULTIPLE_NOTES') return 'MULTIPLE NOTES';
  return status === 'UNABLE_TO_VERIFY' ? 'UNABLE TO VERIFY' : status;
}
export function resultSpeech(result: ScanResult) {
  if (result.status === 'MULTIPLE_NOTES') return 'Multiple currency notes detected. Please scan or upload one currency note at a time.';
  const amount = result.denomination && result.status !== 'INVALID' ? result.denomination + ' rupees. ' : '';
  const resultLabel = result.status === 'REAL'
    ? 'Real.'
    : result.status === 'FAKE'
      ? 'Warning. Fake.'
      : result.status === 'SPECIMEN'
        ? 'Specimen note. This is not valid circulating currency.'
        : result.status === 'INVALID'
          ? 'This is not a supported valid currency note.'
          : 'Unable to verify the visible security features.';
  const why = result.status === 'REAL' ? 'Why Real.' : result.status === 'FAKE' ? 'Why Fake.' : 'Why.';
  const evidence = result.reasons.length ? result.reasons.join(' ') : result.message || 'Visual assessment.';
  return `${amount}${resultLabel} ${why} ${evidence}`;
}
