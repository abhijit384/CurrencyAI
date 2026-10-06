'use client';
import Image from 'next/image';
import { useEffect, useRef, useState } from 'react';
import { Protected } from '@/features/account/Protected';
import { api } from '@/services/api';
import { prepareImage } from '@/lib/image';
import { ScanRequestOwner } from '@/lib/scanRequest';
import type { ScanResult } from '@/lib/contracts';
import { resultSpeech } from '@/lib/contracts';
import { Icon } from '@/components/Icon';
import { NoteCard } from '@/components/Hero3D';
import { CurrencyResultCard } from '@/components/CurrencyResultCard';
import { ErrorState } from '@/components/States';
import { useWebVoice } from '@/components/WebVoiceGuidanceProvider';
export function Scanner() {
  return (
    <Protected>
      <ScannerContent />
    </Protected>
  );
}
function ScannerContent() {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState('');
  const [camera, setCamera] = useState(false);
  const [phase, setPhase] = useState<'idle' | 'preparing' | 'analyzing'>('idle');
  const [result, setResult] = useState<ScanResult | null>(null);
  const [error, setError] = useState('');
  const [offline, setOffline] = useState(false);
  const mounted = useRef(false);
  const cameraRequest = useRef({ id: 0 });
  const owner = useRef(new ScanRequestOwner());
  const stream = useRef<MediaStream | null>(null);
  const video = useRef<HTMLVideoElement>(null);
  const previewUrl = useRef('');
  const photoInput = useRef<HTMLInputElement>(null);
  const resultHeading = useRef<HTMLDivElement>(null);
  const { announceStep, cancel } = useWebVoice();
  const stopCamera = () => {
    cameraRequest.current.id++;
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    setCamera(false);
  };
  const clear = () => {
    owner.current.cancel();
    cancel();
    stopCamera();
    if (previewUrl.current) URL.revokeObjectURL(previewUrl.current);
    previewUrl.current = '';
    setPreview('');
    setFile(null);
    setResult(null);
    setError('');
    setPhase('idle');
  };
  useEffect(() => {
    mounted.current = true;
    const current = owner.current;
    const requestState = cameraRequest.current;
    const sync = () => setOffline(!navigator.onLine);
    sync();
    window.addEventListener('online', sync);
    window.addEventListener('offline', sync);
    return () => {
      mounted.current = false;
      requestState.id++;
      current.cancel();
      stream.current?.getTracks().forEach((t) => t.stop());
      if (previewUrl.current) URL.revokeObjectURL(previewUrl.current);
      window.removeEventListener('online', sync);
      window.removeEventListener('offline', sync);
    };
  }, []);
  useEffect(() => {
    if (camera && video.current && stream.current) {
      video.current.srcObject = stream.current;
      void video.current.play().catch(() => {});
    }
  }, [camera]);
  useEffect(() => {
    if (result) {
      resultHeading.current?.focus();
      announceStep(resultSpeech(result), result.scanId + ':result');
    }
  }, [result, announceStep]);
  const choose = (next: File, captured = false) => {
    clear();
    setFile(next);
    const url = URL.createObjectURL(next);
    previewUrl.current = url;
    setPreview(url);
    announceStep(captured ? 'Image captured.' : 'Image selected.', crypto.randomUUID() + ':image');
  };
  const openCamera = async () => {
    const request = ++cameraRequest.current.id;
    setError('');
    if (!navigator.mediaDevices?.getUserMedia || !window.isSecureContext) {
      announceStep(
        'Take a clear phone photo containing one currency note.',
        'camera:' + request + ':phone',
      );
      photoInput.current?.click();
      return;
    }
    try {
      try {
        const permission = await navigator.permissions?.query({ name: 'camera' as PermissionName });
        if (permission?.state === 'prompt')
          announceStep(
            'Camera permission is required to scan a note.',
            'camera:' + request + ':permission',
          );
      } catch {
        /* Some browsers do not expose camera permission state. */
      }
      if (!mounted.current || request !== cameraRequest.current.id) return;
      const media = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
      if (!mounted.current || request !== cameraRequest.current.id) {
        media.getTracks().forEach((t) => t.stop());
        return;
      }
      stream.current?.getTracks().forEach((t) => t.stop());
      stream.current = media;
      setCamera(true);
      announceStep(
        'Camera ready. Position one currency note clearly in view.',
        'camera:' + request + ':ready',
      );
    } catch {
      if (!mounted.current || request !== cameraRequest.current.id) return;
      setError('Camera access is unavailable. Use “Take a phone photo” or upload an image.');
      announceStep(
        'Camera access is unavailable. Take a phone photo or upload an image.',
        'camera:' + request + ':error',
      );
    }
  };
  const capture = async () => {
    const active = video.current;
    if (!active || !active.videoWidth) return;
    const canvas = document.createElement('canvas');
    canvas.width = active.videoWidth;
    canvas.height = active.videoHeight;
    canvas.getContext('2d')?.drawImage(active, 0, 0);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', 0.95),
    );
    if (blob) choose(new File([blob], 'currency-note.jpg', { type: 'image/jpeg' }), true);
  };
  const analyze = async () => {
    if (!file || offline) return;
    const id = crypto.randomUUID();
    const signal = owner.current.begin(id);
    setResult(null);
    setError('');
    setPhase('preparing');
    stopCamera();
    announceStep('Analyzing the note.', id + ':processing');
    try {
      const front = await prepareImage(file);
      if (!owner.current.owns(id)) return;
      setPhase('analyzing');
      const response = await api.scan(front, id, signal);
      if (owner.current.owns(id) && response.scanId === id) {
        setResult(response);
        setPhase('idle');
      }
    } catch (e) {
      if (owner.current.owns(id)) {
        setError(e instanceof Error ? e.message : 'Could not analyze this photo.');
        setPhase('idle');
        announceStep('Currency analysis could not be completed. Please try again.', id + ':error');
      }
    }
  };
  return (
    <div className="content-page page-width">
      <div className="page-title">
        <p className="eyebrow">CURRENCYAI / WEB SCANNER</p>
        <h1>
          One note.
          <br />A clearer result.
        </h1>
        <p>
          Take a clear photo of one currency note. Keep the entire note in view, with even light and
          no glare.
        </p>
      </div>
      {offline && (
        <div role="status" className="offline-banner">
          CurrencyAI Web needs an internet connection for this analysis.
        </div>
      )}
      <div className="scanner-layout">
        <section className="scanner-panel">
          <h2>Capture or upload</h2>
          <p>Use your camera, or select an existing photo.</p>
          <div className="scan-area">
            {camera ? (
              <video ref={video} autoPlay playsInline muted aria-label="Live camera preview" />
            ) : preview ? (
              <Image
                src={preview}
                alt="Your selected currency note"
                width={1280}
                height={960}
                unoptimized
                style={{ width: '100%', height: 'auto' }}
              />
            ) : (
              <>
                <Icon name="camera" />
                <p>
                  Place one note against a plain surface.
                  <br />
                  The photo stays separate from decorative visuals.
                </p>
              </>
            )}
            {phase !== 'idle' && (
              <>
                <div className="scan-corners" aria-hidden="true" />
                <div className="scan-beam" aria-hidden="true" />
              </>
            )}
          </div>
          <div className="button-row">
            {camera ? (
              <>
                <button className="button primary" onClick={() => void capture()}>
                  Capture photo
                </button>
                <button className="button secondary" onClick={stopCamera}>
                  Close camera
                </button>
              </>
            ) : (
              <>
                <button
                  className="button secondary"
                  disabled={phase !== 'idle'}
                  onClick={() => void openCamera()}
                >
                  <Icon name="camera" /> Use camera
                </button>
                <button
                  className="button ghost"
                  disabled={phase !== 'idle'}
                  onClick={() => photoInput.current?.click()}
                >
                  Take a phone photo
                </button>
              </>
            )}
          </div>
          <input
            ref={photoInput}
            type="file"
            accept="image/*"
            capture="environment"
            hidden
            onChange={(e) => {
              if (e.target.files?.[0]) choose(e.target.files[0]);
              e.target.value = '';
            }}
          />
          <div className="field" style={{ marginTop: 25 }}>
            <label htmlFor="note-upload">Upload image · JPEG, PNG or WebP</label>
            <input
              className="file-input"
              id="note-upload"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onClick={() =>
                announceStep(
                  'Choose a clear image containing one currency note.',
                  crypto.randomUUID() + ':upload',
                )
              }
              onChange={(e) => {
                if (e.target.files?.[0]) choose(e.target.files[0]);
                e.target.value = '';
              }}
            />
            <small>Up to 12 MB. A landscape photo works best.</small>
          </div>
          {file && phase === 'idle' && !result && (
            <button className="button primary" onClick={() => void analyze()} disabled={offline}>
              <Icon name="scan" /> Analyze note
            </button>
          )}
          {phase !== 'idle' && (
            <button className="button ghost" onClick={clear}>
              Cancel scan
            </button>
          )}
          {error && <ErrorState message={error} retry={file ? () => void analyze() : undefined} />}
          <p className="scan-disclosure">
            Online server analysis. Web does not run Android’s native TFLite or OCR. Your image is
            sent securely through CurrencyAI to its analysis provider.
          </p>
        </section>
        <div>
          {result ? (
            <div ref={resultHeading} tabIndex={-1} aria-live="polite">
              <CurrencyResultCard
                result={result}
                onAnother={() => {
                  clear();
                  announceStep('Ready for another note.', crypto.randomUUID() + ':again');
                }}
              />
            </div>
          ) : phase !== 'idle' ? (
            <section className="glass-card processing-state" role="status" aria-live="polite">
              <NoteCard value={500} />
              <span className="spinner" />
              <h2>{phase === 'preparing' ? 'Preparing your photo' : 'Analyzing the note'}</h2>
              <p>
                {phase === 'preparing'
                  ? 'Creating a smaller image while preserving its shape.'
                  : 'Reading denomination evidence and checking visible features.'}
              </p>
            </section>
          ) : (
            <section className="glass-card scan-guidance">
              <Icon name="shield" />
              <h3>Clarity, without overclaiming.</h3>
              <p>You’ll receive the denomination, a visual assessment and concise reasons.</p>
              <ul className="check-list">
                <li>
                  <Icon name="check" /> Six supported denominations
                </li>
                <li>
                  <Icon name="check" /> Separate specimen and invalid results
                </li>
                <li>
                  <Icon name="check" /> Optional spoken guidance
                </li>
              </ul>
              <p className="fine-print">
                REAL means visually consistent. RGB-camera analysis cannot guarantee authenticity or
                verify every physical feature.
              </p>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
