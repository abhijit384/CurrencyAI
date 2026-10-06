import type { ModelClass } from '@/types/recognition';

export interface ScanDiagnostics {
  modelLoaded: boolean;
  preprocessing: 'PENDING' | 'SUCCESS' | 'FAILED';
  inferenceExecuted: boolean;
  predictedClass: ModelClass | null;
  confidence: number | null;
  scores: number[] | null;
  inputMin: number | null;
  inputMax: number | null;
  inputMean: number | null;
  previewUri: string | null;
  error: string | null;
  extraction?: object;
  highResolutionUri?: string;
  quality?: object;
  ocr?: object | null;
  ocrStatus?: string;
  geminiStatus?: string;
  denominationAssessment?: unknown;
  uploadPreview?: { uri: string; width: number; height: number };
  selectedRoiSource?: string;
  secondClass?: ModelClass | null;
  secondConfidence?: number | null;
  margin?: number | null;
  decisionSource?: string | null;
}

export interface InputStats {
  min: number;
  max: number;
  mean: number;
}

export function inputStats(data: ArrayBuffer): InputStats {
  const values = new Float32Array(data);
  let min = Infinity;
  let max = -Infinity;
  let sum = 0;
  for (const value of values) {
    min = Math.min(min, value);
    max = Math.max(max, value);
    sum += value;
  }
  return { min, max, mean: sum / values.length };
}

export function createTFLiteTrace(scanId?: string) {
  const startedAt = performance.now();
  const isDev = typeof __DEV__ !== 'undefined' ? __DEV__ : process.env.NODE_ENV !== 'production';
  return {
    step(label: string, details?: object) {
      if (isDev)
        console.info(`[CurrencyAI TFLite] ${label}`, {
          scanId,
          elapsedMs: Math.round(performance.now() - startedAt),
          ...details,
        });
    },
    error(label: string, error: unknown) {
      if (isDev)
        console.error(
          `[CurrencyAI TFLite] ${label}`,
          { scanId, elapsedMs: Math.round(performance.now() - startedAt) },
          error,
        );
    },
  };
}

export type TFLiteTrace = ReturnType<typeof createTFLiteTrace>;
