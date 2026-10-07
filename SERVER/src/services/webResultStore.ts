import { historyRepository } from '../repositories/historyRepository.js';
import type { WebScanResult } from './webScanService.js';
const records = new Map<string, { result: WebScanResult; expires: number; saved?: Promise<string> }>();
const key = (userId: string, scanId: string) => JSON.stringify([userId, scanId]);
export function rememberWebResult(userId: string, result: WebScanResult) {
  for (const [id, record] of records) if (record.expires < Date.now()) records.delete(id);
  if (records.size >= 1000) records.delete(records.keys().next().value!);
  const id = key(userId, result.scanId);
  // Replaying a scan ID must not create a second independently savable result.
  if (!records.has(id)) records.set(id, { result, expires: Date.now() + 15 * 60 * 1000 });
}
export async function saveWebResult(userId: string, scanId: string) {
  const record = records.get(key(userId, scanId));
  if (!record || record.expires < Date.now()) throw new Error('RESULT_EXPIRED');
  const result = record.result;
  if (!['REAL', 'FAKE', 'SPECIMEN'].includes(result.status)) throw new Error('RESULT_NOT_ELIGIBLE');
  if (!record.saved) {
    record.saved = historyRepository.create(userId, {
      denomination: result.denomination ? String(result.denomination) : null,
      confidenceLevel: result.denomination ? 'HIGH' : null,
      status: result.denomination ? 'SUCCESS_BY_MULTI_EVIDENCE' : 'LOW_CONFIDENCE',
      predictionMode: 'backend', geminiResult: result, visualAssistance: result.message,
    }).catch(error => { record.saved = undefined; throw error; });
  }
  return record.saved;
}
