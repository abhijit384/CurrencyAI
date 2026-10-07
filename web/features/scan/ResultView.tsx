'use client';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { readResult, clearResult } from '@/lib/resultSession';
import { useAuth } from '@/components/Providers';
import { CurrencyResultCard } from '@/components/CurrencyResultCard';
import { useWebVoice } from '@/components/WebVoiceGuidanceProvider';
import { resultSpeech, type ScanResult } from '@/lib/contracts';
export function ResultView({ scanId }: { scanId: string }) {
  const { user } = useAuth();
  const router = useRouter();
  const { announceStep } = useWebVoice();
  const [result, setResult] = useState<ScanResult | null>();
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    let value: ScanResult | null = null;
    try { if (user) value = readResult(sessionStorage, user.id, scanId); } catch { /* Disabled storage cannot show old evidence. */ }
    queueMicrotask(() => setResult(value));
    if (value) announceStep(resultSpeech(value), value.scanId + ':result');
    heading.current?.focus();
  }, [user, scanId, announceStep]);
  return <section className="content-page page-width"><h1 tabIndex={-1} ref={heading}>Analysis result</h1>
    {result === undefined ? <p role="status">Loading result…</p> : result ? <CurrencyResultCard key={result.scanId} result={result} onAnother={() => { try { clearResult(sessionStorage); } catch {} announceStep('Ready for another note.','scan-ready'); router.replace('/scan'); }} /> : <div role="status"><p>No current result is available. Please scan again.</p><button className="button primary" onClick={() => router.replace('/scan')}>Scan a note</button></div>}
  </section>;
}
