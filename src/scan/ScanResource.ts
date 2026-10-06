import * as FileSystem from 'expo-file-system/legacy';
import type { NoteEvidence } from '@/security/SecurityTypes';
import type { ScanTransaction } from './ScanLifecycle';

export class ScanResourceError extends Error {
  constructor() {
    super('SCAN_RESOURCE_MISSING');
    this.name = 'ScanResourceError';
  }
}
export async function verifyScanResource(note: NoteEvidence, stage: string, tx?: ScanTransaction) {
  tx?.check(stage);
  let fileExists = false;
  try {
    const info = note.uri ? await FileSystem.getInfoAsync(note.uri) : null;
    fileExists = Boolean(info?.exists && !info.isDirectory && info.size > 0);
  } catch {
    /* Missing/unreadable local resource is distinct from API failure. */
  }
  console.info('[CurrencyAI ScanResource]', {
    scanId: tx?.scanId,
    stage,
    uriPresent: Boolean(note.uri),
    fileExists,
    width: note.width,
    height: note.height,
  });
  tx?.check(stage);
  if (!fileExists) throw new ScanResourceError();
}
