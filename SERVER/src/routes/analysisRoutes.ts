import { logGeminiFailure } from '../services/geminiFailure.js';
import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { env, getGeminiSecurityModel } from '../config/env.js';
import { requireAuth } from '../middleware/auth.js';
import { securityInputSchema } from '../validators/security.js';
import { analyzeVisualSecurity } from '../services/visualSecurityService.js';
import type { GeminiTransportTiming } from '../services/geminiStructuredEvidence.js';
import { securityRequestGate } from '../services/securityRequestGate.js';
import { denominationInputSchema } from '../validators/denomination.js';
import { analyzeDenominationEvidence } from '../services/denominationEvidenceService.js';
import {
  completeGeminiUsage,
  runGeminiUsageScope,
  trackGeminiOperation,
} from '../services/geminiUsage.js';
const input = z.object({ imageBase64: z.string().min(100).max(12_000_000) });
export const analysisRoutes = Router();
analysisRoutes.use(requireAuth);
// Correlation metadata only; never used for authorization, quota or shared request state.
analysisRoutes.use((req, res, next) => {
  const supplied = req.get('X-Scan-Id');
  const scanId = supplied && /^[a-zA-Z0-9_-]{1,100}$/.test(supplied) ? supplied : 'untracked';
  const requestId = randomUUID();
  res.locals.scanId = scanId;
  res.locals.startedAt = Date.now();
  res.locals.requestId = requestId;
  const controller = new AbortController();
  res.locals.signal = controller.signal;
  res.once('close', () => {
    if (!res.writableFinished) controller.abort();
  });
  res.setHeader('X-Request-Id', requestId);
  console.info(`[CurrencyAI Server][scan=${scanId}] ${req.path} start`, { scanId, requestId });
  res.on('finish', () =>
    console.info(`[CurrencyAI Server][scan=${scanId}] ${req.path} finish`, {
      scanId,
      requestId,
      httpStatus: res.statusCode,
    }),
  );
  // Missing scan IDs remain isolated by request; authenticated users cannot share counters.
  runGeminiUsageScope(req.userId!, scanId === 'untracked' ? requestId : scanId, next);
});
// Completion telemetry only: never invokes Gemini, retries, or modifies a scan decision.
analysisRoutes.post('/gemini-usage/complete', (req, res) => {
  if (res.locals.scanId === 'untracked') return res.status(400).json({ code: 'SCAN_ID_REQUIRED' });
  const summary = completeGeminiUsage(req.userId!, res.locals.scanId);
  return summary ? res.json({ summary }) : res.status(202).json({ pending: true });
});
analysisRoutes.post('/denomination', async (req, res, next) => {
  let lease: string | null = null;
  const release = () => {
    if (lease) securityRequestGate.release(req.userId!, lease);
    lease = null;
  };
  res.once('close', release);
  try {
    const parseResult = denominationInputSchema.safeParse(req.body);
    if (!parseResult.success) {
      logGeminiFailure(
        { scanId: res.locals.scanId, requestId: res.locals.requestId, operation: 'denomination' },
        'GEMINI_REQUEST_VALIDATION_ERROR',
        400,
        false,
        Date.now() - res.locals.startedAt,
      );
      if (env.NODE_ENV === 'development') {
        console.warn('[CurrencyAI Denomination API] validation-failed', {
          scanId: res.locals.scanId,
          requestId: res.locals.requestId,
          issues: parseResult.error.issues.map((i) => ({
            path: i.path.join('.'),
            code: i.code,
            message: i.message,
          })),
        });
      }
      return res.status(400).json({
        code: 'VALIDATION_ERROR',
        message: 'Please check the submitted information.',
        issues: parseResult.error.issues.map((i) => ({
          path: i.path.join('.'),
          message: i.message,
        })),
      });
    }

    const body = parseResult.data;

    if (env.NODE_ENV === 'development') {
      console.info('[CurrencyAI Denomination API] request-valid', {
        scanId: res.locals.scanId,
        requestId: res.locals.requestId,
        imagePresent: Boolean(body.front.imageBase64),
        imageBase64Length: body.front.imageBase64.length,
        mimeType: body.front.mimeType ?? 'image/jpeg',
      });
    }

    const gate = securityRequestGate.acquire(req.userId!);
    lease = gate.lease;
    if (!lease)
      return res.status(429).json({
        code: gate.code,
        message: 'Please wait before requesting another online check.',
      });
    let failureCode = 'DENOMINATION_EVIDENCE_UNAVAILABLE';
    const evidence = await trackGeminiOperation(() =>
      analyzeDenominationEvidence(
        body,
        (reason) => {
          failureCode = reason;
        },
        { scanId: res.locals.scanId, requestId: res.locals.requestId },
        res.locals.signal,
      ),
    );
    if (res.destroyed) return;
    if (!evidence)
      return res.status(503).json({
        code: failureCode,
        secondaryRetryHandled: true,
        message: 'Secondary evidence unavailable. Local denomination result is unchanged.',
      });
    return res.json(evidence);
  } catch (error) {
    next(error);
  } finally {
    release();
  }
});
analysisRoutes.post('/security', async (req, res, next) => {
  let lease: string | null = null;
  const release = () => {
    if (lease) securityRequestGate.release(req.userId!, lease);
    lease = null;
  };
  res.once('close', release);
  try {
    const parseResult = securityInputSchema.safeParse(req.body);
    if (!parseResult.success) {
      logGeminiFailure(
        { scanId: res.locals.scanId, requestId: res.locals.requestId, operation: 'security' },
        'GEMINI_REQUEST_VALIDATION_ERROR',
        400,
        false,
        Date.now() - res.locals.startedAt,
      );
      if (env.NODE_ENV === 'development') {
        console.warn('[CurrencyAI Security Server] validation-failed', {
          scanId: res.locals.scanId,
          requestId: res.locals.requestId,
          category: 'SECURITY_REQUEST_VALIDATION_FAILED',
          issues: parseResult.error.issues.map((i) => ({
            path: i.path.join('.'),
            code: i.code,
            message: i.message,
          })),
        });
      }
      return res.status(400).json({
        code: 'VALIDATION_ERROR',
        reasonCode: 'SECURITY_REQUEST_VALIDATION_FAILED',
        message: 'Please check the submitted information.',
        issues: parseResult.error.issues.map((i) => ({
          path: i.path.join('.'),
          message: i.message,
        })),
      });
    }

    const body = parseResult.data;

    if (env.NODE_ENV === 'development') {
      console.info('[CurrencyAI Security Server] request-received', {
        scanId: res.locals.scanId,
        requestId: res.locals.requestId,
        denomination: body.denomination,
        imagePresent: Boolean(body.front.imageBase64),
        imageBase64Length: body.front.imageBase64.length,
      });
    }

    const gate = securityRequestGate.acquire(req.userId!);
    lease = gate.lease;
    if (!lease)
      return res.status(429).json({
        code: gate.code,
        message: 'Please wait before requesting another visual security check.',
      });
    let failureCode = 'GEMINI_API_UNAVAILABLE';
    let securityTiming: GeminiTransportTiming | undefined;
    const evidence = await trackGeminiOperation(() =>
      analyzeVisualSecurity(
        body,
        (reason) => {
          failureCode = reason;
        },
        { scanId: res.locals.scanId, requestId: res.locals.requestId },
        res.locals.signal,
        (timing) => {
          securityTiming = timing;
        },
      ),
    );
    if (res.destroyed) return;
    if (!evidence)
      return res.status(503).json({
        code: failureCode,
        secondaryRetryHandled: true,
        reasonCode: failureCode,
        securityTiming,
        message:
          'Visual security analysis is unavailable. Denomination recognition remains independent.',
      });
    return res.json({
      securityTiming: securityTiming
        ? { ...securityTiming, model: securityTiming.model ?? getGeminiSecurityModel() }
        : undefined,
      evidence: {
        ...evidence,
        assessment: evidence.securityAssessment,
        limitations: evidence.warnings,
        suspiciousObservations: evidence.suspiciousObservations ?? evidence.suspiciousEvidence,
      },
    });
  } catch (error) {
    next(error);
  } finally {
    release();
  }
});
analysisRoutes.post('/image', (req, res, next) => {
  try {
    const { imageBase64 } = input.parse(req.body);
    const estimatedImageBytes = Math.floor((imageBase64.length * 3) / 4);

    if (env.NODE_ENV === 'development')
      console.info('[CurrencyAI Recognition]', {
        scanId: res.locals.scanId,
        requestId: res.locals.requestId,
        stage: 'primary_classifier',
        transport: 'json_base64',
        mimeType: 'image/jpeg',
        encodedCharacters: imageBase64.length,
        estimatedImageBytes,
        primaryModel: 'not_configured',
      });

    // Denomination recognition is the required first stage. Secondary Gemini/OCR
    // evidence must never run or produce a result when the primary model is absent.
    return res.status(503).json({
      code: 'PRIMARY_MODEL_UNAVAILABLE',
      message: 'Currency recognition is currently unavailable.',
      stage: 'primary_classifier',
      transport: 'json_base64',
      imageReceived: true,
      estimatedImageBytes,
      primaryModel: 'not_configured',
      ocr: 'not_configured',
      gemini: env.GEMINI_API_KEY ? 'configured_not_run' : 'not_configured',
    });
  } catch (error) {
    next(error);
  }
});
analysisRoutes.post('/quality', (_req, res) =>
  res.status(501).json({
    code: 'CV_SERVICE_NOT_CONNECTED',
    message: 'Run the Python CV service or use the integrated image endpoint.',
  }),
);
analysisRoutes.post('/ocr', (_req, res) =>
  res.status(501).json({
    code: 'OCR_NOT_CONFIGURED',
    message: 'On-device OCR is compatibility-gated for this Expo SDK.',
  }),
);
