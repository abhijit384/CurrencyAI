import { encodeNoteCrop, SECURITY_ANALYSIS_IMAGE } from './EncodeNoteCrop';
import type { NoteEvidence } from './SecurityTypes';
import type { ScanTransaction } from '@/scan/ScanLifecycle';

/** Explicit DEV experiment only. Never called by normal scanning; sends no Gemini requests. */
export async function compareSecurityAnalysisCopies(
  note: NoteEvidence,
  transaction?: ScanTransaction,
) {
  if (typeof __DEV__ === 'undefined' || !__DEV__) return [];
  const results = [];
  for (const profile of [
    { name: 'BEFORE_2000', maxDimension: 2000, compress: 0.9 },
    { name: 'AFTER_1280', ...SECURITY_ANALYSIS_IMAGE },
    { name: 'CANDIDATE_1600', maxDimension: 1600, compress: 0.9 },
  ]) {
    const started = Date.now();
    let uri: string | undefined;
    const encoded = await encodeNoteCrop(
      note,
      (preview) => {
        uri = preview.uri;
      },
      transaction,
      profile,
    );
    const length = encoded.imageBase64.length;
    const imageBytes =
      Math.floor((length * 3) / 4) -
      (encoded.imageBase64.endsWith('==') ? 2 : encoded.imageBase64.endsWith('=') ? 1 : 0);
    results.push({
      profile: profile.name,
      width: encoded.width,
      height: encoded.height,
      jpegQuality: profile.compress,
      imageBytes,
      imageBase64Length: length,
      imageEncodeMs: Date.now() - started,
      uri,
    });
  }
  const baseline = results[0]!;
  console.info('[CurrencyAI Security Image Comparison]', {
    scanId: transaction?.scanId,
    roiSource: note.roiSource ?? 'SELECTED_NOTE_ROI',
    sourceWidth: note.width,
    sourceHeight: note.height,
    profiles: results.map((result) => ({
      ...result,
      base64ReductionPercent:
        Math.round((1 - result.imageBase64Length / baseline.imageBase64Length) * 10000) / 100,
    })),
  });
  return results;
}
