'use client';
import { useEffect, useRef, useState } from 'react';
type CameraCaps = MediaTrackCapabilities & { torch?: boolean; zoom?: { min:number; max:number; step:number }; focusMode?: string[] };
type Orientation = ScreenOrientation & { lock?: (mode:string) => Promise<void> };
export function CameraCapture({ onCapture, onCancel, onReady, onFallbackPhoto }: { onCapture:(file:File)=>void; onCancel:()=>void; onReady?:()=>void; onFallbackPhoto?:()=>void }) {
  const video = useRef<HTMLVideoElement>(null), panel = useRef<HTMLDivElement>(null), stream = useRef<MediaStream | null>(null);
  const [facing, setFacing] = useState<'environment'|'user'>('environment');
  const [caps, setCaps] = useState<CameraCaps>({}), [zoom,setZoom] = useState(1), [torch,setTorch] = useState(false);
  const [ready,setReady] = useState(false), [error,setError] = useState(''), [portrait,setPortrait] = useState(false), [capturing,setCapturing] = useState(false);
  const captureLock = useRef(false);
  useEffect(() => {
    const media = matchMedia('(pointer: coarse) and (orientation: portrait)');
    const update = () => setPortrait(media.matches); update(); media.addEventListener('change',update);
    return () => media.removeEventListener('change',update);
  }, []);
  useEffect(() => {
    let active = true;
    const open = async () => {
      setReady(false); setError(''); setCaps({}); setTorch(false);
      if (!navigator.mediaDevices?.getUserMedia || !window.isSecureContext) { setError('Camera access requires a secure browser connection. Take a phone photo or upload an image.'); return; }
      try {
        const media = await navigator.mediaDevices.getUserMedia({ audio:false, video:{ facingMode:{ ideal:facing }, width:{ ideal:1600 },height:{ ideal:900 },aspectRatio:{ ideal:16/9 }, frameRate:{ ideal:24, max:30 } } });
        if (!active) { media.getTracks().forEach(track => track.stop()); return; }
        stream.current = media;
        const track = media.getVideoTracks()[0]!;
        const capabilities = track.getCapabilities?.() as CameraCaps | undefined;
        setCaps(capabilities ?? {}); setZoom((track.getSettings() as MediaTrackSettings & { zoom?:number }).zoom ?? capabilities?.zoom?.min ?? 1);
        if (capabilities?.focusMode?.includes('continuous')) await track.applyConstraints({ advanced:[{ focusMode:'continuous' } as MediaTrackConstraintSet] }).catch(() => {});
        if (video.current) { video.current.srcObject = media; await video.current.play(); }
        if (active) { setReady(true); onReady?.(); }
      } catch { if (active) setError('Camera access is unavailable. Check browser camera permission, or take a phone photo or upload an image.'); }
    };
    void open();
    return () => { active=false; stream.current?.getTracks().forEach(track => track.stop()); stream.current=null; };
  }, [facing, onReady]);
  const setting = async (value: Record<string,number|boolean>) => {
    try { await stream.current?.getVideoTracks()[0]?.applyConstraints({ advanced:[value] }); return true; }
    catch { setError('That camera control is unavailable. You can still capture a photo.'); return false; }
  };
  const capture = async () => {
    if (!ready || portrait || captureLock.current || !video.current?.videoWidth) return;
    captureLock.current=true; setCapturing(true);
    try {
      const v=video.current, width=Math.min(v.videoWidth,v.videoHeight*16/9), height=width*9/16;
      const canvas=document.createElement('canvas'); canvas.width=Math.round(width); canvas.height=Math.round(height);
      canvas.getContext('2d')?.drawImage(v,(v.videoWidth-width)/2,(v.videoHeight-height)/2,width,height,0,0,canvas.width,canvas.height);
      const blob=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,'image/jpeg',.86));
      if (!blob) throw new Error('Capture unavailable');
      onCapture(new File([blob],'currency-note.jpg',{type:'image/jpeg'}));
    } catch { setError('The photo could not be captured. Please try again.'); }
    finally { captureLock.current=false; setCapturing(false); }
  };
  return <div className="camera-scanner" ref={panel}>
    <div className="camera-stage"><video ref={video} autoPlay playsInline muted aria-label="Live camera preview" />
      <div className="note-frame" aria-hidden="true" />
      {portrait && <div className="rotate-overlay" role="status">Rotate your phone to landscape to scan the currency note.</div>}
      {!ready && !error && <p role="status">Opening camera…</p>}
    </div>
    <p className="fine-print">Keep one whole note inside the frame. Use even light, avoid glare and hold steady.</p>
    {error && <p role="alert">{error}</p>}
    <div className="button-row">
      <button className="button primary" onClick={()=>void capture()} disabled={!ready || portrait || capturing} aria-label="Capture currency note">{capturing?'Capturing…':'Capture photo'}</button>
      <button className="button secondary" onClick={()=>setFacing(value=>value==='environment'?'user':'environment')} disabled={capturing} aria-label="Switch front and rear camera">Switch camera</button>
      {caps.torch && <button className="button secondary" aria-pressed={torch} onClick={()=>void setting({torch:!torch}).then(ok=>{if(ok)setTorch(!torch);})}>Torch {torch?'off':'on'}</button>}
      {typeof document !== 'undefined' && document.fullscreenEnabled && <button className="button secondary" onClick={()=>void panel.current?.requestFullscreen().then(()=> (screen.orientation as Orientation).lock?.('landscape')).catch(()=>{})}>Full-screen scanner</button>}
      <button className="button ghost" onClick={onCancel}>Cancel camera</button>
      {error && onFallbackPhoto && <button className="button secondary" onClick={onFallbackPhoto}>Take a phone photo</button>}
    </div>
    {caps.zoom && <label className="camera-zoom">Camera zoom <input type="range" min={caps.zoom.min} max={caps.zoom.max} step={caps.zoom.step || .1} value={zoom} onChange={event=>{const value=Number(event.target.value);void setting({zoom:value}).then(ok=>{if(ok)setZoom(value);});}} /></label>}
  </div>;
}
