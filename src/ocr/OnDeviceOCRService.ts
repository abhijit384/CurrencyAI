import { requireOptionalNativeModule } from 'expo';
import { nativeOCREvidence } from './OCRService';
import type { OCRResult } from '@/types/recognition';
import type { ScanTransaction } from '@/scan/ScanLifecycle';
interface NativeElement {
  text: string;
  confidence: number | null;
}
interface NativeOCR {
  recognize(uri: string): Promise<{ text: string; elements: NativeElement[] }>;
}
export async function recognizeNoteText(
  uri: string,
  transaction?: ScanTransaction,
): Promise<{ evidence: OCRResult | null; status: string }> {
  try {
    const native = requireOptionalNativeModule<NativeOCR>('CurrencyOCR');
    if (!native) return { evidence: null, status: 'NATIVE_MODULE_UNAVAILABLE_REBUILD_REQUIRED' };
    // Timeout does not fabricate text; the native job completes and releases its recognizer independently.
    let timer: ReturnType<typeof setTimeout> | undefined;
    const output = await Promise.race([
      transaction
        ? transaction.work('ocrNative', () => native.recognize(uri))
        : native.recognize(uri),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('OCR_TIMEOUT')), 5000);
      }),
    ]).finally(() => clearTimeout(timer));
    transaction?.check('ocr-result');
    if (__DEV__)
      console.info('[CurrencyAI OCR] native-output', {
        scanId: transaction?.scanId,
        uri,
        ...output,
      });
    const evidence = nativeOCREvidence(output);
    if (__DEV__)
      console.info('[CurrencyAI OCR] denomination-evidence', {
        scanId: transaction?.scanId,
        evidence,
      });
    return { evidence, status: 'COMPLETE' };
  } catch (error) {
    transaction?.check('ocr-error');
    if (__DEV__)
      console.warn('[CurrencyAI OCR] unavailable', { scanId: transaction?.scanId }, error);
    return { evidence: null, status: 'OCR_UNAVAILABLE' };
  }
}
