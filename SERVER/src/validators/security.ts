import { z } from 'zod';
import { denominationAssessmentSchema } from './denominationAssessment.js';
import { EVIDENCE_REQUEST_POLICY as P } from '../config/evidencePolicy.js';

const feature = z.enum([
  'layout',
  'numerals',
  'portrait',
  'ashoka_emblem',
  'number_panels',
  'thread_appearance',
  'identification_mark',
  'bleed_lines',
  'print_quality',
  'reproduction_artifacts',
  'microtext',
  'tactile',
  'uv',
  'watermark_transmitted',
  'color_shift_tilt',
]);
const safeText = z
  .string()
  .min(1)
  .max(320)
  .refine(
    (value) => !/\b(real|fake|genuine|counterfeit|authenticated|authentic)\b/i.test(value),
    'Authoritative authenticity claims are prohibited',
  );
export const documentTypeSchema = z.enum(['NORMAL_BANKNOTE', 'SPECIMEN_OR_SAMPLE', 'UNKNOWN']);
export const securityOutputSchema = z.strictObject({
  documentType: documentTypeSchema.optional(),
  denomination: z
    .union([
      z.literal(10),
      z.literal(20),
      z.literal(50),
      z.literal(100),
      z.literal(200),
      z.literal(500),
      z.literal(2000),
    ])
    .nullable(),
  imageQuality: z.enum(['GOOD', 'MARGINAL', 'POOR']),
  securityAssessment: z.enum(['VISUALLY_CONSISTENT', 'SUSPICIOUS', 'UNABLE_TO_VERIFY']),
  confidence: z.enum(['HIGH', 'MEDIUM', 'LOW']).optional(),
  observations: z
    .array(
      z.strictObject({
        feature,
        status: z.enum(['PRESENT', 'ABSENT', 'UNCLEAR', 'NOT_TESTABLE_FROM_IMAGE']),
        reason: safeText,
      }),
    )
    .max(15)
    .optional()
    .default([]),
  denominationEvidence: z.array(safeText).max(8).optional().default([]),
  suspiciousEvidence: z.array(safeText).max(8).optional().default([]),
  suspiciousObservations: z.array(safeText).max(15).optional(),
  warnings: z.array(safeText).max(8).optional().default([]),
});
export function parseSecurityOutput(value: unknown) {
  const parsed = securityOutputSchema.parse(value);
  const untestable = ['tactile', 'uv', 'watermark_transmitted', 'color_shift_tilt'];
  if (
    parsed.observations.some(
      (o) => untestable.includes(o.feature) && o.status !== 'NOT_TESTABLE_FROM_IMAGE',
    )
  )
    throw new Error('UNSUPPORTED_FEATURE_CLAIM');
  if (new Set(parsed.observations.map((o) => o.feature)).size !== parsed.observations.length)
    throw new Error('DUPLICATE_FEATURE');
  if (parsed.documentType === 'SPECIMEN_OR_SAMPLE' || parsed.documentType === 'UNKNOWN')
    parsed.securityAssessment = 'UNABLE_TO_VERIFY';
  return parsed;
}
/** Compact generation schema; the existing canonical response boundary remains compatible. */
export const securityGenerationSchema = securityOutputSchema
  .pick({
    denomination: true,
    imageQuality: true,
    securityAssessment: true,
  })
  .extend({
    documentType: documentTypeSchema,
    confidence: z.enum(['HIGH', 'MEDIUM', 'LOW']),
    observations: z
      .array(
        z.strictObject({
          feature,
          status: z.enum(['PRESENT', 'ABSENT', 'UNCLEAR', 'NOT_TESTABLE_FROM_IMAGE']),
          reason: safeText,
        }),
      )
      .max(3),
    suspiciousObservations: z.array(safeText).max(3),
    warnings: z.array(safeText).max(2),
  });
const cleanBase64 = (val: unknown) => {
  if (typeof val !== 'string') return val;
  return val.replace(/^data:image\/[a-z]+;base64,/, '').replace(/\s+/g, '');
};

export const imageSchema = z.strictObject({
  // Bound decoded payload and require an actual JPEG signature before sending to a paid API.
  imageBase64: z.preprocess(
    cleanBase64,
    z
      .string()
      .min(100)
      .max(5_000_000)
      .regex(/^\/9j\/[A-Za-z0-9+/]*={0,2}$/),
  ),
  width: z.number().int().min(224).max(12000),
  height: z.number().int().min(224).max(12000),
  mimeType: z.literal('image/jpeg').optional(),
});

export const denominationEvidenceTokenSchema = z.strictObject({
  raw: z.string().max(100),
  normalized: z.string().max(20),
  type: z.enum(['NUMERAL', 'WORD', 'SYMBOL_NUMERAL']),
  confidence: z.number().min(0).max(1).nullable().optional(),
});

export const denominationEvidenceSchema = z.strictObject({
  detectedDenominations: z.array(z.number().int()).max(7),
  primaryDenomination: z.number().int().nullable(),
  reliability: z.enum(['STRONG', 'WEAK', 'CONFLICTING', 'NONE']),
  confidence: z.number().min(0).max(1).nullable().optional(),
  evidence: z.array(denominationEvidenceTokenSchema).max(200).optional(),
  reliableDenominations: z.array(z.number().int()).max(7),
  rawRelevantText: z.array(z.string().max(12000)).max(200),
  reasonCodes: z.array(z.string().max(80)).max(20),
});

export const ocrSchema = z
  .strictObject({
    specimenEvidence: z
      .strictObject({
        reliability: z.enum(['STRONG', 'WEAK', 'NONE']),
        markings: z.array(z.string().max(80)).max(12),
        readings: z
          .array(
            z.strictObject({
              marking: z.string().max(80),
              confidence: z.number().min(0).max(1).nullable(),
            }),
          )
          .max(200),
      })
      .optional(),
    rawText: z.string().max(12000),
    detectedNumerals: z.array(z.string().max(4)).max(200),
    denominationCandidate: z.enum(['10', '20', '50', '100', '200', '500']).nullable(),
    confidenceOrNull: z.number().min(0).max(1).nullable(),
    unsupported2000Evidence: z.boolean(),
    denominationEvidence: denominationEvidenceSchema.optional(),
  })
  .nullable();
export const qualitySchema = z.strictObject({
  acceptable: z.boolean(),
  blurScore: z.number().nullable(),
  brightness: z.enum(['dark', 'good', 'bright', 'unknown']),
  contrast: z.enum(['low', 'good', 'unknown']),
  glareDetected: z.boolean(),
  noteCoverage: z.number().min(0).max(1).nullable(),
  perspectiveAcceptable: z.boolean().nullable(),
  multipleNotesLikely: z.boolean(),
  reasonCodes: z.array(z.string().max(80)).max(20),
});
const supported = ['10', '20', '50', '100', '200', '500'];
export const securityInputSchema = z
  .strictObject({
    front: imageSchema,
    back: imageSchema.optional(),
    denomination: z.enum(['10', '20', '50', '100', '200', '500']),
    confidence: z.number().min(0).max(1),
    ocr: ocrSchema,
    quality: qualitySchema,
    decisionSource: z
      .enum([
        'TFLITE_HIGH_CONFIDENCE',
        'TFLITE_OCR_CONSENSUS',
        'TFLITE_GEMINI_CONSENSUS',
        'THREE_WAY_CONSENSUS',
        'MULTI_EVIDENCE',
      ])
      .optional(),
    scores: z.array(z.number().min(0).max(1)).length(8).optional(),
    denominationAssessment: denominationAssessmentSchema.optional(),
  })
  .refine(
    (input) => {
      if (!input.decisionSource || input.decisionSource === 'TFLITE_HIGH_CONFIDENCE')
        return input.confidence >= P.standaloneMinimum;
      const ocr = input.ocr?.denominationEvidence;
      if (
        !input.quality.acceptable ||
        input.quality.multipleNotesLikely ||
        input.quality.glareDetected ||
        input.ocr?.unsupported2000Evidence ||
        !input.scores
      )
        return false;

      const secondary = input.denominationAssessment;
      const secondaryDenom = secondary?.denomination ?? secondary?.detected;
      const secondaryEvidence = secondary?.evidence ?? secondary?.visibleEvidence ?? [];
      const hasSecondary =
        secondaryDenom === Number(input.denomination) &&
        secondary?.confidence === 'HIGH' &&
        new Set(secondaryEvidence.map((s) => s.toLowerCase())).size >= P.secondaryMinimumFacts;

      const ranked = input.scores
        .map((score, index) => ({ score, index }))
        .sort((a, b) => b.score - a.score);
      const top = ranked[0]!;
      if (
        top.index >= 6 ||
        Math.abs(input.scores.reduce((sum, score) => sum + score, 0) - 1) > 0.05 ||
        Math.abs(top.score - input.confidence) > 0.01 ||
        (input.confidence >= P.standaloneMinimum && supported[top.index] !== input.denomination) ||
        ocr?.reliableDenominations.includes(2000) ||
        (ocr?.reliability === 'CONFLICTING' &&
          new Set(ocr.reliableDenominations).size > 1 &&
          ocr.reliableDenominations.every((value) => ocr.detectedDenominations.includes(value))) ||
        (ocr?.reliability === 'STRONG' && ocr.primaryDenomination !== Number(input.denomination))
      )
        return false;

      if (!hasSecondary && (top.index >= 6 || Math.abs(top.score - input.confidence) > 0.01)) {
        return false;
      }

      if (input.decisionSource === 'TFLITE_OCR_CONSENSUS') {
        if (
          ocr?.reliability !== 'STRONG' ||
          ocr.primaryDenomination !== Number(input.denomination)
        ) {
          return false;
        }
        const uniqueDetected = new Set(ocr.detectedDenominations);
        const uniqueReliable = new Set(ocr.reliableDenominations);
        if (
          uniqueDetected.size !== 1 ||
          !uniqueDetected.has(Number(input.denomination)) ||
          uniqueReliable.size !== 1 ||
          !uniqueReliable.has(Number(input.denomination))
        ) {
          return false;
        }
        return (
          input.confidence >= P.consensusMinimum &&
          supported[top.index] === input.denomination &&
          top.score - ranked[1]!.score >= P.consensusMargin
        );
      }

      if (input.decisionSource === 'THREE_WAY_CONSENSUS') {
        if (hasSecondary) return true;
        if (input.confidence >= P.standaloneMinimum) {
          return supported[top.index] === input.denomination;
        }
        const strongOcrAgrees =
          ocr?.reliability === 'STRONG' && ocr.primaryDenomination === Number(input.denomination);
        return (
          (strongOcrAgrees || input.confidence >= P.consensusMinimum) &&
          supported[top.index] === input.denomination
        );
      }

      if (input.decisionSource === 'TFLITE_GEMINI_CONSENSUS') {
        return hasSecondary;
      }

      // MULTI_EVIDENCE (backward compatibility / low-confidence recovery)
      return hasSecondary;
    },
    {
      message:
        'Accepted denomination evidence is required; weak standalone scores are not sufficient',
    },
  );
export type SecurityInput = z.infer<typeof securityInputSchema>;
