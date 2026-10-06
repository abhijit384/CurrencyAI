import { ApiError } from '@/api/client';
import { secondaryRequest, SECONDARY_REQUEST_TIMEOUT_MS } from '@/api/secondaryRequest';
import { verifyScanResource } from '@/scan/ScanResource';
import type { ScanTransaction } from '@/scan/ScanLifecycle';
import { isSecurityEvidence } from './SecurityDecisionEngine';
import type { NoteEvidence } from './SecurityTypes';
import { isSuccessfulSupportedDenomination, type RecognitionDecision } from '@/types/recognition';
import { encodeNoteCrop, SECURITY_ANALYSIS_IMAGE } from './EncodeNoteCrop';

interface BackendSecurityTiming {
  model?: string;
  geminiMs: number;
  parseMs: number;
  totalMs: number;
  requestCount: number;
  retryCount: number;
}
function readTiming(value: unknown): BackendSecurityTiming | undefined {
  if (!value || typeof value !== 'object') return;
  const v = value as Record<string, unknown>;
  if (
    ![v.geminiMs, v.parseMs, v.totalMs].every(
      (n) => typeof n === 'number' && Number.isFinite(n) && n >= 0,
    ) ||
    ![v.requestCount, v.retryCount].every(
      (n) => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0,
    ) ||
    Number(v.requestCount) > 2 ||
    Number(v.retryCount) > 1 ||
    Number(v.retryCount) > Number(v.requestCount)
  )
    return;
  return {
    model: typeof v.model === 'string' && /^[a-zA-Z0-9._-]+$/.test(v.model) ? v.model : undefined,
    geminiMs: Number(v.geminiMs),
    parseMs: Number(v.parseMs),
    totalMs: Number(v.totalMs),
    requestCount: Number(v.requestCount),
    retryCount: Number(v.retryCount),
  };
}

export async function requestVisualSecurity(
  front: NoteEvidence,
  back: NoteEvidence | null,
  onUpload?: (image: { uri: string; width: number; height: number }) => void,
  acceptedDecision?: RecognitionDecision,
  transaction?: ScanTransaction,
) {
  const prediction = front.prediction;
  if (
    !prediction ||
    (acceptedDecision
      ? !isSuccessfulSupportedDenomination(acceptedDecision)
      : prediction.confidence < 0.9)
  )
    throw new Error('DENOMINATION_REQUIRED');

  const isDev = typeof __DEV__ !== 'undefined' ? __DEV__ : process.env.NODE_ENV !== 'production';

  const startTotal = Date.now();
  const targetDenomination = String(acceptedDecision?.finalDenomination ?? prediction.className);
  let roiPreparationMs = 0;
  let encodeMs = 0;
  let requestMs = 0;
  let parseMs = 0;
  let submitted = false;
  let backendTiming: BackendSecurityTiming | undefined;
  const logTiming = () => {
    if (isDev)
      console.info('[CurrencyAI Gemini Security Timing]', {
        scanId: transaction?.scanId,
        model: backendTiming?.model ?? null,
        imagePreparationMs: roiPreparationMs + encodeMs,
        requestMs: backendTiming?.geminiMs ?? null,
        parseMs: parseMs + (backendTiming?.parseMs ?? 0),
        totalMs: Date.now() - startTotal,
        requestCount: backendTiming?.requestCount ?? null,
        retryCount: backendTiming?.retryCount ?? null,
      });
    if (isDev)
      console.info('[CurrencyAI Security Timing]', {
        scanId: transaction?.scanId,
        roiPreparationMs,
        imageEncodeMs: encodeMs,
        networkMs: backendTiming
          ? Math.max(0, requestMs - backendTiming.totalMs)
          : submitted
            ? null
            : 0,
        geminiMs: backendTiming?.geminiMs ?? (submitted ? null : 0),
        parseMs: parseMs + (backendTiming?.parseMs ?? 0),
        totalSecurityMs: Date.now() - startTotal,
        requestCount: backendTiming?.requestCount ?? (submitted ? null : 0),
        retryCount: backendTiming?.retryCount ?? (submitted ? null : 0),
        apiRoundTripMs: requestMs,
      });
  };
  const prepare = async (note: NoteEvidence, side: 'front' | 'back') => {
    const prepareStarted = Date.now();
    try {
      await verifyScanResource(note, side === 'front' ? 'security' : 'security-back', transaction);
    } finally {
      roiPreparationMs += Date.now() - prepareStarted;
    }
    const encodeStarted = Date.now();
    let encoded;
    try {
      encoded = await encodeNoteCrop(
        note,
        side === 'front' ? onUpload : undefined,
        transaction,
        SECURITY_ANALYSIS_IMAGE,
      );
    } finally {
      encodeMs += Date.now() - encodeStarted;
    }
    if (isDev)
      console.info('[CurrencyAI Security Input]', {
        scanId: transaction?.scanId,
        denomination: targetDenomination,
        sourceWidth: note.width,
        sourceHeight: note.height,
        analysisWidth: encoded.width,
        analysisHeight: encoded.height,
        imageBase64Length: encoded.imageBase64.length,
        roiSource: note.roiSource ?? 'SELECTED_NOTE_ROI',
        mimeType: encoded.mimeType,
        side,
        jpegQuality: SECURITY_ANALYSIS_IMAGE.compress,
      });
    return encoded;
  };
  let encodedFront;
  try {
    encodedFront = await prepare(front, 'front');
  } catch (encodeErr) {
    if (isDev) {
      console.warn('[CurrencyAI Security] request-result', {
        scanId: transaction?.scanId,
        httpStatus: 0,
        ok: false,
        reasonCode: 'SECURITY_IMAGE_ENCODING_FAILED',
        error: encodeErr instanceof Error ? encodeErr.message : String(encodeErr),
      });
    }
    logTiming();
    throw encodeErr;
  }

  if (isDev) {
    console.info('[CurrencyAI SecurityFlow] request-prepared', {
      scanId: transaction?.scanId,
      denomination: targetDenomination,
      imagePresent: Boolean(encodedFront.imageBase64 && encodedFront.imageBase64.length > 0),
      imageBase64Length: encodedFront.imageBase64.length,
      mimeType: 'image/jpeg',
    });
  }

  let cleanedDenominationAssessment: unknown = undefined;
  if (acceptedDecision?.secondaryDenominationEvidence) {
    const sec = acceptedDecision.secondaryDenominationEvidence;
    cleanedDenominationAssessment = {
      denomination: sec.denomination,
      detected: sec.detected,
      confidence: sec.confidence,
      visibleNumeral: sec.visibleNumeral,
      evidence: sec.evidence,
      visibleEvidence: sec.visibleEvidence,
    };
  }

  let startRequest = Date.now();
  let response: { evidence: unknown; securityTiming?: unknown };

  try {
    const encodedBack = back ? await prepare(back, 'back') : null;
    startRequest = Date.now();
    submitted = true;
    response = await secondaryRequest<{ evidence: unknown; securityTiming?: unknown }>(
      '/analysis/security',
      {
        method: 'POST',
        body: JSON.stringify({
          front: encodedFront,
          ...(encodedBack ? { back: encodedBack } : {}),
          denomination: acceptedDecision?.finalDenomination ?? prediction.className,
          confidence: prediction.confidence,
          ocr: front.ocr,
          quality: front.quality,
          scores: prediction.scores,
          decisionSource:
            acceptedDecision?.decisionSource ??
            (prediction.confidence >= 0.9 ? 'TFLITE_HIGH_CONFIDENCE' : undefined),
          ...(cleanedDenominationAssessment
            ? { denominationAssessment: cleanedDenominationAssessment }
            : {}),
        }),
        signal: transaction?.signal,
        headers: transaction ? { 'X-Scan-Id': transaction.scanId } : {},
      },
      SECONDARY_REQUEST_TIMEOUT_MS,
    );
    requestMs = Date.now() - startRequest;
    backendTiming = readTiming(response.securityTiming);
    transaction?.check('security-response');
    const startParse = Date.now();
    const validEvidence = isSecurityEvidence(response.evidence);
    parseMs = Date.now() - startParse;
    if (!validEvidence) throw new ApiError('INVALID_RESPONSE', 'Invalid security evidence schema.');

    const totalMs = Date.now() - startTotal;

    if (isDev) {
      console.info('[CurrencyAI SecurityFlow] api-result', {
        scanId: transaction?.scanId,
        endpoint: '/analysis/security',
        httpStatus: 200,
        ok: true,
        elapsedMs: requestMs,
      });
      console.info('[CurrencyAI Security] timing', {
        scanId: transaction?.scanId,
        encodeMs,
        requestMs,
        parseMs,
        totalMs,
      });
    }
  } catch (error) {
    transaction?.check('security-error');
    if (submitted) requestMs = Date.now() - startRequest;
    const totalMs = Date.now() - startTotal;

    let httpStatus = 500;
    let internalReason = 'SECURITY_BACKEND_UNREACHABLE';

    if (error instanceof ApiError) {
      const details = error.details as { securityTiming?: unknown } | undefined;
      backendTiming = readTiming(details?.securityTiming) ?? backendTiming;
      httpStatus = error.status ?? 500;
      if (httpStatus === 400) internalReason = 'SECURITY_REQUEST_VALIDATION_FAILED';
      else if (httpStatus === 401 || httpStatus === 403) internalReason = 'SECURITY_HTTP_ERROR';
      else if (httpStatus === 503) internalReason = 'GEMINI_API_UNAVAILABLE';
      else internalReason = 'SECURITY_HTTP_ERROR';
      internalReason =
        error.serverCode ??
        (error.code === 'TIMEOUT'
          ? 'SECONDARY_REQUEST_TIMEOUT'
          : error.code === 'NETWORK_ERROR'
            ? 'SECONDARY_NETWORK_ERROR'
            : internalReason);
    } else if (error instanceof Error && error.message.includes('ENCODING')) {
      internalReason = 'SECURITY_IMAGE_ENCODING_FAILED';
    }

    if (isDev) {
      console.warn('[CurrencyAI SecurityFlow] api-result', {
        scanId: transaction?.scanId,
        endpoint: '/analysis/security',
        httpStatus,
        ok: false,
        elapsedMs: requestMs,
      });
      console.warn('[CurrencyAI Security] request-result', {
        scanId: transaction?.scanId,
        httpStatus,
        ok: false,
        reasonCode: internalReason,
        error: error instanceof Error ? error.message : String(error),
      });
      console.info('[CurrencyAI Security] timing', {
        scanId: transaction?.scanId,
        encodeMs,
        requestMs,
        parseMs,
        totalMs,
      });
    }
    throw error;
  } finally {
    logTiming();
  }

  const evidence = response.evidence as Record<string, unknown> | null;
  const assessment =
    (evidence?.securityAssessment as string) ??
    (evidence?.assessment as string) ??
    'UNABLE_TO_VERIFY';
  const confidence = (evidence?.confidence as string) ?? 'HIGH';
  const observations = Array.isArray(evidence?.observations) ? evidence.observations : [];
  const suspiciousObservations = Array.isArray(evidence?.suspiciousObservations)
    ? evidence.suspiciousObservations
    : Array.isArray(evidence?.suspiciousEvidence)
      ? evidence.suspiciousEvidence
      : [];
  const limitations = Array.isArray(evidence?.limitations)
    ? evidence.limitations
    : Array.isArray(evidence?.warnings)
      ? evidence.warnings
      : [];

  if (isDev) {
    console.info('[CurrencyAI SecurityFlow] parsed', {
      scanId: transaction?.scanId,
      assessment,
      confidence,
      observationsCount: observations.length,
      suspiciousObservationsCount: suspiciousObservations.length,
      limitationsCount: limitations.length,
    });
  }

  return response.evidence;
}
