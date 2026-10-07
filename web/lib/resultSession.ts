import { resultSchema, type ScanResult } from './contracts';
const key = 'currencyai-current-result';
let memory: string | null = null;
export function storeResult(storage: Pick<Storage,'setItem'>, userId: string, result: ScanResult) {
  memory = JSON.stringify({ userId, result, expires: Date.now() + 15*60*1000 });
  try { storage.setItem(key, memory); } catch { /* Current result still survives client navigation. */ }
}
export function readResult(storage: Pick<Storage,'getItem'>, userId: string, scanId: string | null): ScanResult | null {
  try {
    let raw = memory;
    try { raw = storage.getItem(key) ?? memory; } catch {}
    const value = JSON.parse(raw ?? 'null');
    if (!value || value.userId !== userId || value.expires < Date.now() || value.result?.scanId !== scanId) return null;
    return resultSchema.parse(value.result);
  } catch { return null; }
}
export function clearResult(storage: Pick<Storage,'removeItem'>) { memory=null;try {storage.removeItem(key);}catch{} }
