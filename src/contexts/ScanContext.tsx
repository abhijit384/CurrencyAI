import {
  createContext,
  useContext,
  useMemo,
  useState,
  useSyncExternalStore,
  type PropsWithChildren,
} from 'react';
import * as FileSystem from 'expo-file-system/legacy';
import { ScanLifecycle } from '@/scan/ScanLifecycle';
import { reportGeminiUsageCompletion } from '@/scan/GeminiUsage';
const ScanContext = createContext<ScanLifecycle | null>(null);
export function ScanProvider({ children }: PropsWithChildren) {
  const [lifecycle] = useState(
    () =>
      new ScanLifecycle(async (uri) => {
        await FileSystem.deleteAsync(uri, { idempotent: true });
      }, reportGeminiUsageCompletion),
  );
  return <ScanContext.Provider value={lifecycle}>{children}</ScanContext.Provider>;
}
export function useScan() {
  const lifecycle = useContext(ScanContext);
  if (!lifecycle) throw new Error('ScanProvider is required');
  const state = useSyncExternalStore(
    lifecycle.subscribe,
    lifecycle.getSnapshot,
    lifecycle.getSnapshot,
  );
  return useMemo(
    () => ({
      state,
      beginScan: lifecycle.beginScan,
      resetScan: lifecycle.reset,
      beginOtherSide: lifecycle.beginOtherSide,
      runScan: lifecycle.runScan,
      getTransaction: lifecycle.getTransaction,
    }),
    [state, lifecycle],
  );
}
