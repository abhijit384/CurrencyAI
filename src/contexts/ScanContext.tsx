import { createContext, useContext, useMemo, useState, type PropsWithChildren } from 'react';
import type { RecognitionDecision } from '@/types/recognition';
interface ScanState { imageUri: string | null; imageBase64: string | null; decision: RecognitionDecision | null; }
const ScanContext = createContext<{ state: ScanState; setImage: (uri: string | null, base64?: string | null) => void; setDecision: (decision: RecognitionDecision | null) => void }>({ state: { imageUri: null, imageBase64: null, decision: null }, setImage: () => undefined, setDecision: () => undefined });
export function ScanProvider({ children }: PropsWithChildren) { const [state, setState] = useState<ScanState>({ imageUri: null, imageBase64: null, decision: null }); const value = useMemo(() => ({ state, setImage: (imageUri: string | null, imageBase64: string | null = null) => setState((s) => ({ ...s, imageUri, imageBase64 })), setDecision: (decision: RecognitionDecision | null) => setState((s) => ({ ...s, decision })) }), [state]); return <ScanContext.Provider value={value}>{children}</ScanContext.Provider>; }
export const useScan = () => useContext(ScanContext);
