import { readFile, writeFile } from 'node:fs/promises';
import { performance } from 'node:perf_hooks';
import { z } from 'zod';
import { env } from '../src/config/env.js';
import { analyzeVisualSecurity } from '../src/services/visualSecurityService.js';
import { VISUAL_SECURITY_PROMPT } from '../src/services/visualSecurityService.js';
import {
  requestStructuredEvidence,
  type GeminiTransportTiming,
} from '../src/services/geminiStructuredEvidence.js';
import { normalizeGeminiSecurityJson } from '../src/services/geminiResponseBoundary.js';
import { parseSecurityOutput, securityGenerationSchema } from '../src/validators/security.js';
const [manifestPath, baselinePath, outputPath] = process.argv.slice(2);
if (!manifestPath || !baselinePath || !outputPath)
  throw Error(
    'Usage: tsx benchmarkVisualSecurity.ts manifest.json previousVisualSecurityService.ts output.json',
  );
const manifest = JSON.parse(await readFile(manifestPath, 'utf8')) as {
  path: string;
  source: string;
  denomination: string;
  analysisPath?: string;
  width: number;
  height: number;
  analysisWidth?: number;
  analysisHeight?: number;
}[];
const baseline = await readFile(baselinePath, 'utf8');
const previousPrompt = baseline.match(/export const VISUAL_SECURITY_PROMPT = `([\s\S]*?)`;/)?.[1];
if (!previousPrompt) throw Error('Previous prompt missing');
const previousSchema = z.toJSONSchema(securityGenerationSchema.omit({ documentType: true }), {
  unrepresentable: 'any',
});
const newSchema = z.toJSONSchema(securityGenerationSchema, { unrepresentable: 'any' });
const previousModel = env.GEMINI_MODEL ?? 'gemini-3.5-flash';
const newModel = env.GEMINI_SECURITY_MODEL ?? 'gemini-3.5-flash-lite';
env.GEMINI_SECURITY_MODEL = newModel;
const nativeFetch = fetch;
let responseBytes = 0;
globalThis.fetch = async (input, init) => {
  const response = await nativeFetch(input, init);
  responseBytes = Buffer.byteLength(await response.clone().text());
  return response;
};
const previousRun = JSON.parse(await readFile(outputPath, 'utf8').catch(() => '{}'));
if (
  previousRun.stopped === 'GEMINI_QUOTA_EXHAUSTED' &&
  !process.argv.includes('--resume-after-quota-reset')
)
  throw Error(
    'Quota was exhausted in the previous run. Resume only after reset with --resume-after-quota-reset.',
  );
const results: Record<string, unknown>[] = previousRun.results ?? [];
let stopped: string | undefined;
for (const [index, sample] of manifest.entries()) {
  const bytes = await readFile(sample.analysisPath ?? sample.path);
  for (const variant of index % 2 === 0 ? ['old', 'new'] : ['new', 'old']) {
    if (results.some((r) => r.source === sample.source && r.variant === variant)) continue;
    let timing: GeminiTransportTiming | undefined, failure: string | undefined;
    const started = performance.now();
    responseBytes = 0;
    const value =
      variant === 'new'
        ? await analyzeVisualSecurity(
            {
              front: {
                imageBase64: bytes.toString('base64'),
                width: sample.analysisWidth ?? sample.width,
                height: sample.analysisHeight ?? sample.height,
                mimeType: 'image/jpeg',
              },
              denomination: sample.denomination as '10' | '500',
              confidence: 0.95,
              ocr: null,
              quality: {
                acceptable: true,
                blurScore: null,
                brightness: 'good',
                contrast: 'good',
                glareDetected: false,
                multipleNotesLikely: false,
                noteCoverage: null,
                perspectiveAcceptable: null,
                reasonCodes: [],
              },
            },
            (category) => {
              failure = category;
            },
            { scanId: 'benchmark-' + index + '-' + variant, operation: 'security' },
            undefined,
            (v) => {
              timing = v;
            },
          )
        : await requestStructuredEvidence(
            variant === 'old' ? previousPrompt : VISUAL_SECURITY_PROMPT,
            {
              denomination: sample.denomination,
              quality: { acceptable: true },
              sides: 'one_side_unspecified',
            },
            [bytes.toString('base64')],
            variant === 'old' ? previousSchema : newSchema,
            (category) => {
              failure = category;
            },
            { scanId: 'benchmark-' + index + '-' + variant, operation: 'security' },
            30000,
            undefined,
            {
              model: variant === 'old' ? previousModel : newModel,
              verifyCapability: false,
              maxOutputTokens: 4096,
              thinkingLevel: variant === 'old' ? 'LOW' : 'MINIMAL',
              onTiming: (v) => {
                timing = v;
              },
            },
          );
    const parseStarted = performance.now();
    let assessment: string | undefined, documentType: string | undefined;
    if (value !== null) {
      try {
        const parsed = parseSecurityOutput(normalizeGeminiSecurityJson(value));
        assessment = parsed.securityAssessment;
        documentType = parsed.documentType;
      } catch {
        failure = 'GEMINI_SCHEMA_ERROR';
      }
    }
    results.push({
      source: sample.source,
      denomination: sample.denomination,
      variant,
      model: variant === 'old' ? previousModel : newModel,
      analysisWidth: sample.analysisWidth ?? sample.width,
      analysisHeight: sample.analysisHeight ?? sample.height,
      imageBytes: bytes.length,
      responseBytes,
      assessment: assessment ?? null,
      documentType: documentType ?? null,
      failure: failure ?? null,
      requestMs: timing?.geminiMs ?? null,
      parseMs: (timing?.parseMs ?? 0) + performance.now() - parseStarted,
      totalMs: performance.now() - started,
      requestCount: timing?.requestCount ?? 0,
      retryCount: timing?.retryCount ?? 0,
      httpStatus: timing?.httpStatus ?? null,
    });
    await writeFile(
      outputPath,
      JSON.stringify(
        {
          previousModel,
          newModel,
          promptCharacters: { old: previousPrompt.length, new: VISUAL_SECURITY_PROMPT.length },
          results,
        },
        null,
        2,
      ),
    );
    console.info('[CurrencyAI Benchmark]', {
      completed: results.length,
      target: manifest.length * 2,
      variant,
      denomination: sample.denomination,
      assessment,
      documentType,
      failure,
      requestMs: timing?.geminiMs,
    });
    if (
      failure === 'GEMINI_QUOTA_EXHAUSTED' ||
      failure === 'GEMINI_AUTH_ERROR' ||
      failure === 'GEMINI_MODEL_ERROR' ||
      failure === 'GEMINI_CONFIGURATION_ERROR'
    ) {
      stopped = failure;
      break;
    }
  }
  if (stopped) break;
}
const summary = Object.fromEntries(
  ['old', 'new'].map((variant) => {
    const records = results.filter((r) => r.variant === variant && !r.failure);
    const times = records.map((r) => Number(r.requestMs)).sort((a, b) => a - b);
    const count = times.length;
    return [
      variant,
      {
        successful: count,
        failed: results.filter((r) => r.variant === variant && r.failure).length,
        medianRequestMs: count
          ? (times[Math.floor((count - 1) / 2)]! + times[Math.floor(count / 2)]!) / 2
          : null,
        averageRequestMs: count ? times.reduce((a, b) => a + b, 0) / count : null,
        averageTotalMs: count ? records.reduce((a, b) => a + Number(b.totalMs), 0) / count : null,
        averageResponseBytes: count
          ? records.reduce((a, b) => a + Number(b.responseBytes), 0) / count
          : null,
        unableToVerifyRate: count
          ? records.filter((r) => r.assessment === 'UNABLE_TO_VERIFY').length / count
          : null,
      },
    ];
  }),
);
const pairs = manifest.flatMap((sample) => {
  const a = results.find((r) => r.source === sample.source && r.variant === 'old' && !r.failure),
    b = results.find((r) => r.source === sample.source && r.variant === 'new' && !r.failure);
  return a && b
    ? [
        {
          source: sample.source,
          old: a.assessment,
          new: b.assessment,
          match: a.assessment === b.assessment,
        },
      ]
    : [];
});
await writeFile(
  outputPath,
  JSON.stringify(
    {
      previousModel,
      newModel,
      promptCharacters: { old: previousPrompt.length, new: VISUAL_SECURITY_PROMPT.length },
      stopped: stopped ?? null,
      summary,
      pairedComparisons: pairs,
      representativeFixtures: {
        specimen: 'Representative fixture pending',
        suspicious: 'Representative fixture pending',
        blurry: 'Representative fixture pending',
      },
      results,
    },
    null,
    2,
  ),
);
console.info('[CurrencyAI Benchmark Summary]', {
  stopped,
  summary,
  paired: pairs.length,
  parity: pairs.filter((p) => p.match).length,
});
