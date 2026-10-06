import { ApiError } from '@/api/client';
import { secondaryRequest, SECONDARY_REQUEST_TIMEOUT_MS } from '@/api/secondaryRequest';
import { ScanResourceError, verifyScanResource } from '@/scan/ScanResource';
import type { ScanTransaction } from '@/scan/ScanLifecycle';
import { encodeNoteCrop } from '@/security/EncodeNoteCrop';
import type { NoteEvidence } from '@/security/SecurityTypes';
import {
  MODEL_CLASSES,
  type ModelClass,
  type OCRResult,
  type ImageQualityResult,
  type DenominationAssessment,
} from '@/types/recognition';
import {
  isDenominationAssessment,
  isVisualSecurityAssessment,
  predictionSeparation,
} from './DenominationEvidence';

export function denominationFailureCode(error: unknown) {
  if (error instanceof ScanResourceError) return 'SCAN_RESOURCE_MISSING';
  if (error instanceof ApiError && error.code === 'ABORTED') return 'SCAN_CANCELLED';
  if (error instanceof ApiError && error.serverCode?.startsWith('GEMINI_')) return error.serverCode;
  if (error instanceof ApiError && error.status === 429)
    return 'DENOMINATION_SECONDARY_RATE_LIMITED';
  if (!(error instanceof ApiError)) return 'DENOMINATION_SECONDARY_SCHEMA_ERROR';
  if (error.serverCode?.startsWith('DENOMINATION_SECONDARY_')) return error.serverCode;
  if (error.code === 'TIMEOUT' || error.serverCode === 'DENOMINATION_SECONDARY_TIMEOUT')
    return 'DENOMINATION_SECONDARY_TIMEOUT';
  if (error.code === 'NETWORK_ERROR' || error.code === 'SERVER_UNAVAILABLE')
    return 'DENOMINATION_SECONDARY_NETWORK_ERROR';
  if (
    error.code === 'INVALID_RESPONSE' ||
    error.serverCode?.includes('SCHEMA') ||
    error.serverCode === 'VALIDATION_ERROR'
  )
    return 'DENOMINATION_SECONDARY_SCHEMA_ERROR';
  if (
    error.serverCode?.includes('GEMINI') ||
    error.serverCode === 'DENOMINATION_EVIDENCE_UNAVAILABLE'
  )
    return 'DENOMINATION_SECONDARY_GEMINI_ERROR';
  return 'DENOMINATION_SECONDARY_HTTP_ERROR';
}

export interface DenominationRequestPayload {
  front: {
    imageBase64: string;
    width: number;
    height: number;
    mimeType?: 'image/jpeg';
  };
  predictions: {
    className: ModelClass;
    score: number;
  }[];
  ocr: OCRResult | null;
  quality: ImageQualityResult;
}

export function serializeDenominationRequestPayload(
  front: { imageBase64: string; width: number; height: number; mimeType?: 'image/jpeg' },
  note: NoteEvidence,
): DenominationRequestPayload {
  if (!note.prediction) throw new Error('PREDICTION_REQUIRED');

  const cleanBase64 = front.imageBase64
    .replace(/^data:image\/[a-z]+;base64,/, '')
    .replace(/\s+/g, '');

  return {
    front: {
      imageBase64: cleanBase64,
      width: front.width,
      height: front.height,
      mimeType: 'image/jpeg',
    },
    predictions: note.prediction.scores.map((score, index) => ({
      className: MODEL_CLASSES[index]!,
      score,
    })),
    ocr: note.ocr,
    quality: note.quality,
  };
}

export async function requestDenominationEvidence(
  note: NoteEvidence,
  onUpload?: (image: { uri: string; width: number; height: number }) => void,
  onFailure?: (reasonCode: string) => void,
  transaction?: ScanTransaction,
) {
  if (!note.prediction || !predictionSeparation(note.prediction))
    throw new Error('PRIMARY_EVIDENCE_REQUIRED');

  const isDev = typeof __DEV__ !== 'undefined' ? __DEV__ : process.env.NODE_ENV !== 'production';
  const started = Date.now();
  let encodeMs = 0;
  let requestMs = 0;
  let parseMs = 0;
  try {
    await verifyScanResource(note, 'denominationRecovery', transaction);
    const front = await encodeNoteCrop(note, onUpload, transaction);
    encodeMs = Date.now() - started;
    if (isDev) {
      console.info('[CurrencyAI DenominationRecovery] request', {
        scanId: transaction?.scanId,
        imagePresent: Boolean(front.imageBase64 && front.imageBase64.length > 0),
        imageBase64Length: front.imageBase64.length,
        base64Length: front.imageBase64.length,
        roiSource: note.roiSource ?? 'UNKNOWN',
        mimeType: 'image/jpeg',
        highResolution: Math.max(front.width, front.height) > 224,
      });
      console.info('[CurrencyAI Gemini Client] secondary-request-start', {
        scanId: transaction?.scanId,
        imagePresent: Boolean(front.imageBase64 && front.imageBase64.length > 0),
        imageBase64Length: front.imageBase64.length,
        mimeType: 'image/jpeg',
        topClass: note.prediction.className,
        confidence: note.prediction.confidence,
      });
    }

    const payload = serializeDenominationRequestPayload(front, note);

    const requestStarted = Date.now();
    const response = await secondaryRequest<{
      denominationAssessment: unknown;
      securityAssessment?: {
        documentType?: import('@/types/recognition').DocumentType;
        assessment:
          'VISUALLY_CONSISTENT' | 'SUSPICIOUS' | 'UNABLE_TO_VERIFY' | 'SPECIMEN_OR_SAMPLE';
        confidence?: 'HIGH' | 'MEDIUM' | 'LOW';
        observations?: string[];
        suspiciousObservations?: string[];
        limitations?: string[];
      };
    }>(
      '/analysis/denomination',
      {
        method: 'POST',
        body: JSON.stringify(payload),
        signal: transaction?.signal,
        headers: transaction ? { 'X-Scan-Id': transaction.scanId } : {},
      },
      SECONDARY_REQUEST_TIMEOUT_MS,
    ).finally(() => {
      requestMs = Date.now() - requestStarted;
    });
    transaction?.check('denomination-response');
    const parseStarted = Date.now();
    if (
      response.securityAssessment !== undefined &&
      !isVisualSecurityAssessment(response.securityAssessment)
    )
      throw new ApiError('INVALID_RESPONSE', 'Invalid combined security assessment.');
    if (isDenominationAssessment(response.denominationAssessment)) {
      parseMs = Date.now() - parseStarted;
      const assessment: DenominationAssessment = {
        ...response.denominationAssessment,
        securityAssessment:
          response.securityAssessment ?? response.denominationAssessment.securityAssessment,
      };
      const raw = assessment as unknown as Record<string, unknown>;
      const evidenceList = Array.isArray(raw.evidence)
        ? raw.evidence
        : Array.isArray(raw.visibleEvidence)
          ? raw.visibleEvidence
          : [];
      if (isDev) {
        console.info('[CurrencyAI DenominationRecovery] response', {
          scanId: transaction?.scanId,
          httpStatus: 200,
          denomination: String(assessment.denomination ?? assessment.detected ?? 'null'),
          confidence: String(assessment.confidence ?? 'UNKNOWN'),
          evidenceCount: evidenceList.length,
        });
      }
      return assessment;
    }
    if (isDev) {
      console.warn('[CurrencyAI DenominationRecovery] response', {
        scanId: transaction?.scanId,
        httpStatus: 200,
        denomination: 'null',
        confidence: 'NONE',
        evidenceCount: 0,
      });
    }
    throw new ApiError('INVALID_RESPONSE', 'Invalid denomination evidence schema', { status: 200 });
  } catch (error) {
    transaction?.check('denomination-error');
    const errorCode = denominationFailureCode(error);
    const httpStatus = error instanceof ApiError ? (error.status ?? 0) : 0;
    onFailure?.(errorCode);
    if (isDev) {
      console.warn('[CurrencyAI DenominationRecovery] error', {
        scanId: transaction?.scanId,
        reasonCode: errorCode,
        httpStatus,
      });
      console.warn('[CurrencyAI DenominationRecovery] response', {
        scanId: transaction?.scanId,
        httpStatus,
        denomination: 'null',
        confidence: 'NONE',
        evidenceCount: 0,
      });
    }
    return null;
  } finally {
    if (isDev)
      console.info('[CurrencyAI DenominationRecovery] timing', {
        scanId: transaction?.scanId,
        encodeMs,
        requestMs,
        parseMs,
        totalMs: Date.now() - started,
      });
  }
}
