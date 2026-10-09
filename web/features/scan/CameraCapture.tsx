'use client';

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';

const subscribeToDeviceChanges = () => () => {};
const getAppleMobileSnapshot = () =>
  typeof navigator !== 'undefined' &&
  (/iPhone|iPad|iPod/i.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));

type CameraCaps = MediaTrackCapabilities & {
  torch?: boolean;
  zoom?: { min: number; max: number; step: number };
  focusMode?: string[];
};

export function CameraCapture({
  onCapture,
  onCancel,
  onReady,
}: {
  onCapture: (file: File) => void;
  onCancel: () => void;
  onReady?: () => void;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const captureLock = useRef(false);
  const [facing, setFacing] = useState<'environment' | 'user'>('environment');
  const [caps, setCaps] = useState<CameraCaps>({});
  const [zoom, setZoom] = useState(1);
  const [torch, setTorch] = useState(false);
  const [torchUnavailable, setTorchUnavailable] = useState(false);
  const appleMobile = useSyncExternalStore(
    subscribeToDeviceChanges,
    getAppleMobileSnapshot,
    () => false,
  );
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const [portrait, setPortrait] = useState(false);
  const [capturing, setCapturing] = useState(false);

  useEffect(() => {
    const media = matchMedia('(pointer: coarse) and (orientation: portrait)');
    const update = () => setPortrait(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    let active = true;
    const open = async () => {
      setReady(false);
      setError('');
      setCaps({});
      setTorch(false);
      setTorchUnavailable(false);
      if (!navigator.mediaDevices?.getUserMedia || !window.isSecureContext) {
        setError('Camera access requires a secure browser connection. You can upload an image instead.');
        return;
      }
      try {
        const media = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            facingMode: { ideal: facing },
            width: { ideal: 1600 },
            height: { ideal: 1200 },
            frameRate: { ideal: 24, max: 30 },
          },
        });
        if (!active) {
          media.getTracks().forEach((track) => track.stop());
          return;
        }
        stream.current = media;
        const track = media.getVideoTracks()[0]!;
        const capabilities = track.getCapabilities?.() as CameraCaps | undefined;
        setCaps(capabilities ?? {});
        setZoom(
          (track.getSettings() as MediaTrackSettings & { zoom?: number }).zoom ??
            capabilities?.zoom?.min ??
            1,
        );
        if (capabilities?.focusMode?.includes('continuous')) {
          await track
            .applyConstraints({ advanced: [{ focusMode: 'continuous' } as MediaTrackConstraintSet] })
            .catch(() => {});
        }
        if (video.current) {
          video.current.srcObject = media;
          await video.current.play();
        }
        if (active) {
          setReady(true);
          onReady?.();
        }
      } catch {
        if (active) {
          setError('Camera access is unavailable. Check browser camera permission, or upload an image.');
        }
      }
    };
    void open();
    return () => {
      active = false;
      stream.current?.getTracks().forEach((track) => track.stop());
      stream.current = null;
    };
  }, [facing, onReady]);

  const setting = async (value: Record<string, number | boolean>) => {
    try {
      await stream.current?.getVideoTracks()[0]?.applyConstraints({ advanced: [value] });
      return true;
    } catch {
      setError('That camera control is unavailable. You can still capture a photo.');
      return false;
    }
  };

  const toggleTorch = useCallback(async () => {
    const track = stream.current?.getVideoTracks()[0];
    if (!track) return;
    try {
      await track.applyConstraints({ advanced: [{ torch: !torch } as MediaTrackConstraintSet] });
      setTorch(!torch);
      setError('');
    } catch {
      setTorchUnavailable(true);
      setError('This iPhone browser does not expose camera flash control. Use a well-lit room or upload a photo.');
    }
  }, [torch]);

  const capture = useCallback(async () => {
    if (!ready || captureLock.current || !video.current?.videoWidth) return;
    captureLock.current = true;
    setCapturing(true);
    try {
      const currentVideo = video.current;
      const width = currentVideo.videoWidth;
      const height = currentVideo.videoHeight;
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      canvas.getContext('2d')?.drawImage(currentVideo, 0, 0, width, height);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.88));
      if (!blob) throw new Error('Capture unavailable');
      onCapture(new File([blob], 'currency-note.jpg', { type: 'image/jpeg' }));
    } catch {
      setError('The photo could not be captured. Please try again.');
    } finally {
      captureLock.current = false;
      setCapturing(false);
    }
  }, [onCapture, ready]);

  useEffect(() => {
    const onVoiceAction = (event: Event) => {
      const action = (event as CustomEvent<{ action?: string }>).detail?.action;
      if (action === 'capture' || action === 'hands-free-capture') void capture();
      else if (action === 'toggle-flash') void toggleTorch();
      else if (action === 'cancel-countdown') onCancel();
    };
    window.addEventListener('currencyai-camera-action', onVoiceAction);
    return () => window.removeEventListener('currencyai-camera-action', onVoiceAction);
  }, [capture, toggleTorch, onCancel]);

  return (
    <div className="camera-scanner" ref={panel}>
      <div className={`camera-stage${portrait ? ' is-portrait' : ''}`}>
        <video ref={video} autoPlay playsInline muted aria-label="Live camera preview" />
        <div className="note-frame" aria-hidden="true" />
        {!ready && !error && <p role="status">Opening camera…</p>}
      </div>

      <div className="camera-capture-slot">
        <button
          type="button"
          className="camera-capture-control"
          onClick={() => void capture()}
          disabled={!ready || capturing}
          aria-label="Capture currency note"
          title="Capture currency note"
        >
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none">
            <path d="M4 8.5A1.5 1.5 0 0 1 5.5 7H8l1.2-2h5.6L16 7h2.5A1.5 1.5 0 0 1 20 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 17.5v-9Z" />
            <circle cx="12" cy="13" r="3.3" />
          </svg>
          <span className="sr-only">{capturing ? 'Capturing note' : 'Capture note'}</span>
        </button>
        <span aria-hidden="true" className="camera-capture-caption">{capturing ? 'Capturing…' : 'Capture note'}</span>
      </div>

      <p className="fine-print">Keep one whole note inside the frame. Use even light, avoid glare and hold steady.</p>
      {error && <p role="alert">{error}</p>}
      <div className="button-row">
        <button
          type="button"
          className="button secondary"
          onClick={() => setFacing((value) => (value === 'environment' ? 'user' : 'environment'))}
          disabled={capturing}
          aria-label="Switch front and rear camera"
        >
          Switch camera
        </button>
        {facing === 'environment' && (caps.torch === true || appleMobile) && (
          <button
            type="button"
            className="button secondary"
            aria-pressed={torch}
            disabled={caps.torch === false || torchUnavailable}
            title={torchUnavailable || caps.torch === false ? 'Flash control is unavailable in this camera browser' : undefined}
            onClick={() => void toggleTorch()}
          >
            {torchUnavailable || caps.torch === false ? 'Flash unavailable' : `Flash ${torch ? 'off' : 'on'}`}
          </button>
        )}
        {typeof document !== 'undefined' && document.fullscreenEnabled && (
          <button
            type="button"
            className="button secondary"
            onClick={() => void panel.current?.requestFullscreen().catch(() => {})}
          >
            Full-screen scanner
          </button>
        )}
        <button type="button" className="button ghost" onClick={onCancel}>
          Cancel camera
        </button>
      </div>
      {facing === 'environment' && (caps.torch === false || torchUnavailable) && (
        <p role="status">This camera browser does not expose flash control. Use a well-lit room or upload a photo.</p>
      )}
      {caps.zoom && (
        <label className="camera-zoom">
          Camera zoom
          <input
            type="range"
            min={caps.zoom.min}
            max={caps.zoom.max}
            step={caps.zoom.step || 0.1}
            value={zoom}
            onChange={(event) => {
              const value = Number(event.target.value);
              void setting({ zoom: value }).then((ok) => {
                if (ok) setZoom(value);
              });
            }}
          />
        </label>
      )}
    </div>
  );
}
