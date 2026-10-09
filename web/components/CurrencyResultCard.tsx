'use client';
import { useRef, useState } from 'react';
import { api } from '@/services/api';
import type { ScanResult } from '@/lib/contracts';
import { statusLabel, resultSpeech } from '@/lib/contracts';
import { Icon } from './Icon';
import { usePreferences } from '@/hooks/usePreferences';
import { useWebVoice } from './WebVoiceGuidanceProvider';
export function CurrencyResultCard({
  result,
  onAnother,
}: {
  result: ScanResult;
  onAnother: () => void;
}) {
  const { preferences } = usePreferences();
  const { speak } = useWebVoice();
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(Boolean(result.historyId));
  const [saveMessage, setSaveMessage] = useState('');
  const savingLock = useRef(false);
  const eligible = ['REAL', 'FAKE', 'SPECIMEN'].includes(result.status);
  const save = async () => {
    if (!eligible || savingLock.current || saved) return;
    savingLock.current = true; setSaving(true); setSaveMessage('');
    try {
      await api.saveResult(result.scanId); setSaved(true); setSaveMessage('Result saved to your history.');
      window.dispatchEvent(new Event('currencyai-history'));
    } catch (error) { setSaveMessage(error instanceof Error ? error.message : 'The result could not be saved. Please try again.'); }
    finally { savingLock.current = false; setSaving(false); }
  };
  const label = statusLabel(result.status);
  return (
    <article className={'result-card ' + result.status} aria-label="Scan result">
      <div className="result-overview">
        <div className="result-overview-copy">
          <p className="eyebrow">YOUR SCAN RESULT</p>
          <div className={'badge ' + result.status}>
            <Icon
              name={result.status === 'REAL' ? 'check' : result.status === 'FAKE' ? 'close' : 'shield'}
            />
            {label}
          </div>
          <div className="amount">
            {result.denomination ? '₹' + result.denomination : 'Note unclear'}
          </div>
          <p className="denomination-caption">
            {result.denomination
              ? result.denomination + ' Rupees · Denomination'
              : result.status === 'INVALID'
                ? 'Unsupported currency'
                : 'Denomination unresolved'}
          </p>
        </div>
        <div className="analysis-result-art" aria-hidden="true">
          <div className="analysis-result-orbit analysis-result-orbit-one" />
          <div className="analysis-result-orbit analysis-result-orbit-two" />
          <div className="analysis-result-note">
            <span>CURRENCYAI · INR</span>
            <strong>₹</strong>
            <i />
            <small>VISIBLE REVIEW</small>
          </div>
          <span className="analysis-result-sweep" />
          <span className="analysis-result-spark analysis-result-spark-one" />
          <span className="analysis-result-spark analysis-result-spark-two" />
        </div>
      </div>
      {result.status === 'SPECIMEN' && <h2>Not Valid Currency</h2>}
      <h2>
        {result.status === 'REAL' ? 'Why Real' : result.status === 'FAKE' ? 'Why Fake' : 'Why'}
      </h2>
      <ul className="reason-list">
        {(result.reasons.length ? result.reasons : [result.message]).map((reason, index) => (
          <li key={index}>
            <Icon
              name={
                result.status === 'REAL' ? 'check' : result.status === 'FAKE' ? 'close' : 'shield'
              }
            />
            <span>{reason}</span>
          </li>
        ))}
      </ul>
      {result.limitations.length > 0 && (
        <details className="limitations">
          <summary>What this image cannot verify</summary>
          <ul>
            {result.limitations.map((reason, index) => (
              <li key={index} style={{ overflowWrap: 'anywhere' }}>
                {reason}
              </li>
            ))}
          </ul>
        </details>
      )}
      <p className="fine-print">Automated visual assessment — not a guarantee of authenticity.</p>
      <div className="button-row">
        {eligible && <button className="button secondary" onClick={() => void save()} disabled={saving || saved} aria-busy={saving}>{saving ? 'Saving…' : saved ? 'Saved' : 'Save Result'}</button>}
        <button className="button primary" onClick={onAnother}>
          Scan another note <Icon name="arrow" />
        </button>
        <button
          className="button secondary"
          onClick={() => speak(resultSpeech(result), result.scanId, true)}
          aria-label="Hear scan result"
        >
          <Icon name="voice" /> Hear result
        </button>
      </div>
      <p role="status" aria-live="polite">{saveMessage}</p>
      {!eligible && <p className="fine-print">This result is not saved to history.</p>}
      {!preferences.voice && (
        <p className="fine-print">
          Turn on Voice Guidance for automatic spoken results. Speech availability depends on your
          browser.
        </p>
      )}
    </article>
  );
}
