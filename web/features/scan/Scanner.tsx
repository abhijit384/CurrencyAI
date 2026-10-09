'use client';
import Image from 'next/image';
import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Protected } from '@/features/account/Protected';
import { useAuth } from '@/components/Providers';
import { api } from '@/services/api';
import { prepareImage, UPLOAD_ACCEPT } from '@/lib/image';
import { storeResult, clearResult } from '@/lib/resultSession';
import { ScanRequestOwner } from '@/lib/scanRequest';
import { Icon } from '@/components/Icon';
import { ErrorState } from '@/components/States';
import { useWebVoice } from '@/components/WebVoiceGuidanceProvider';
import { CameraCapture } from './CameraCapture';
import { ResultView } from './ResultView';
import { AnalysisVisualization } from './AnalysisVisualization';
import type { WebVoiceAction } from '@/lib/voiceCommands';
export function Scanner() { return <Protected><Suspense fallback={<p role="status">Loading scanner…</p>}><ScannerContent /></Suspense></Protected>; }
function ScannerContent() {
  const { user } = useAuth(), router=useRouter(), query=useSearchParams();
  const resultId=query.get('result');
  const [front,setFront]=useState<Awaited<ReturnType<typeof prepareImage>>|null>(null);
  const [camera,setCamera]=useState(false), [phase,setPhase]=useState<'idle'|'preparing'|'analyzing'>('idle');
  const [error,setError]=useState(''), [offline,setOffline]=useState(false);
  const owner=useRef(new ScanRequestOwner()), lock=useRef(false), photoInput=useRef<HTMLInputElement>(null);
  const pendingCameraAction = useRef<WebVoiceAction | null>(null);
  const { announceStep,cancel }=useWebVoice();
  const announceCameraReady=useCallback(()=>{
    announceStep('Camera ready. Position one currency note clearly in view.','camera:ready');
    const action = pendingCameraAction.current;
    if (action) {
      pendingCameraAction.current = null;
      window.setTimeout(() => window.dispatchEvent(new CustomEvent('currencyai-camera-action', { detail: { action } })), 120);
    }
  },[announceStep]);
  useEffect(()=>{const current=owner.current;const sync=()=>setOffline(!navigator.onLine);sync();window.addEventListener('online',sync);window.addEventListener('offline',sync);return()=>{current.cancel();window.removeEventListener('online',sync);window.removeEventListener('offline',sync);};},[]);
  const clear=useCallback(()=>{owner.current.cancel();lock.current=false;cancel();pendingCameraAction.current=null;setFront(null);setCamera(false);setError('');setPhase('idle');try{clearResult(sessionStorage);}catch{}},[cancel]);
  const choose=async(file:File,captured=false)=>{
    clear();const id=crypto.randomUUID();owner.current.begin(id);setPhase('preparing');
    try {const prepared=await prepareImage(file);if(!owner.current.owns(id))return;setFront(prepared);setPhase('idle');announceStep(captured?'Image captured.':'Image ready. Choose Analyze note to continue.',id+':image');}
    catch(error){if(owner.current.owns(id)){setError(error instanceof Error?error.message:'This image could not be opened.');setPhase('idle');}}
  };
  const analyze=useCallback(async()=>{
    if(!front || offline || lock.current || !user)return;
    lock.current=true;const id=crypto.randomUUID(),signal=owner.current.begin(id);setPhase('analyzing');setError('');announceStep('Analyzing the note.',id+':processing');
    try {const result=await api.scan(front,id,signal);if(!owner.current.owns(id)||result.scanId!==id)return;storeResult(sessionStorage,user.id,result);setPhase('idle');router.replace('/scan?result='+encodeURIComponent(id));}
    catch(error){if(owner.current.owns(id)){setError(error instanceof Error?error.message:'Could not analyze this image.');setPhase('idle');announceStep('Currency analysis could not be completed. Please try again.',id+':error');}}
    finally{lock.current=false;}
  },[front,offline,user,router,announceStep]);
  useEffect(()=>{
    const onVoiceAction=(event:Event)=>{
      const action=(event as CustomEvent<{action?:WebVoiceAction}>).detail?.action;
      if(!action)return;
      if(action==='capture'||action==='hands-free-capture'||action==='allow-camera'||action==='toggle-flash'){
        setError('');
        if(camera)window.dispatchEvent(new CustomEvent('currencyai-camera-action',{detail:{action}}));
        else {pendingCameraAction.current=action;setCamera(true);}
        return;
      }
      if(action==='analyze'){
        if(front)void analyze();
        else if(camera)window.dispatchEvent(new CustomEvent('currencyai-camera-action',{detail:{action:'capture'}}));
        else {pendingCameraAction.current='capture';setCamera(true);}
        return;
      }
      if(action==='retake'){
        if(camera&&!front){window.dispatchEvent(new CustomEvent('currencyai-camera-action',{detail:{action:'capture'}}));return;}
        clear();
        pendingCameraAction.current='capture';
        setCamera(true);
        return;
      }
      if(action==='cancel-countdown')window.dispatchEvent(new CustomEvent('currencyai-camera-action',{detail:{action}}));
    };
    window.addEventListener('currencyai-voice-action',onVoiceAction);
    return()=>window.removeEventListener('currencyai-voice-action',onVoiceAction);
  },[front,camera,analyze,clear]);
  if(resultId)return <ResultView scanId={resultId}/>;
  return <><div className="content-page page-width" inert={phase === 'analyzing'}><div className="page-title"><p className="eyebrow">CURRENCYAI / WEB SCANNER</p><h1>One note.<br/>A clearer result.</h1><p>Keep the whole note in view with even light and no glare.</p></div>
    {offline&&<p className="offline-banner" role="status">CurrencyAI Web needs an internet connection for analysis.</p>}
    <div className="scanner-layout"><section className="scanner-panel"><h2>Capture or upload</h2><p>Use your camera, image or a single-page PDF.</p>
      {camera?<CameraCapture onCapture={file=>void choose(file,true)} onCancel={()=>setCamera(false)} onReady={announceCameraReady}/>:<>
        <div className={`scan-area${phase === 'analyzing' ? ' is-analyzing' : ''}`}>
          {front ? (
            <div className="scan-image-wrap">
              <Image
                className="scan-image-preview"
                src={'data:image/jpeg;base64,' + front.imageBase64}
                width={front.width}
                height={front.height}
                alt="Your selected currency note"
                unoptimized
              />
              {phase === 'analyzing' && (
                <div className="scan-image-analysis" aria-hidden="true">
                  <div className="scan-analysis-frame" />
                  <div className="scan-analysis-beam" />
                  <div className="scan-analysis-label"><span /> Reading visible details</div>
                </div>
              )}
            </div>
          ) : (
            <><Icon name="camera"/><p>Place one note against a plain surface.</p></>
          )}
        </div>
        <div className="button-row"><button className="button secondary" disabled={phase!=='idle'} onClick={()=>{setError('');setCamera(true);}}><Icon name="camera"/>{front?'Retake photo':'Use camera'}</button></div>
      </>}
      <input ref={photoInput} type="file" accept="image/*" capture="environment" hidden onChange={event=>{const file=event.target.files?.[0];if(file)void choose(file);event.target.value='';}}/>
      <div className="field" style={{marginTop:25}}><label htmlFor="note-upload">Upload image or document</label><input id="note-upload" className="file-input" type="file" accept={UPLOAD_ACCEPT} disabled={phase!=='idle'} onChange={event=>{const file=event.target.files?.[0];if(file)void choose(file);event.target.value='';}}/><small>JPEG, PNG, WebP, HEIC, HEIF or a one-page PDF. Up to 12 MB. One note at a time.</small></div>
      {front&&phase==='idle'&&<button className="button primary" disabled={offline} onClick={()=>void analyze()}><Icon name="scan"/>Analyze note</button>}
      {phase!=='idle'&&<><p role="status" aria-live="polite">{phase==='preparing'?'Preparing your image or document…':'Analyzing the note…'}</p><button className="button ghost" onClick={clear}>Cancel scan</button></>}
      {error&&<ErrorState message={error} retry={front?()=>void analyze():undefined}/>}
      <p className="scan-disclosure">Online server analysis. Web does not run Android’s native TFLite or OCR. Your prepared image is sent securely through CurrencyAI to its analysis provider.</p>
    </section><AnalysisVisualization analyzing={phase === 'analyzing'} /></div></div>{phase === 'analyzing' && front && <div className="scan-processing-overlay" role="dialog" aria-modal="true" aria-labelledby="scan-processing-title" onKeyDown={event=>{if(event.key==='Escape'){clear();}else if(event.key==='Tab'){event.preventDefault();}}}>
      <section className="scan-processing-card">
        <div className="scan-processing-visual" aria-hidden="true">
          <div className="scan-processing-orbit scan-processing-orbit-one" />
          <div className="scan-processing-orbit scan-processing-orbit-two" />
          <div className="scan-processing-note">
            <Image src={'data:image/jpeg;base64,' + front.imageBase64} width={front.width} height={front.height} alt="" unoptimized />
            <span className="scan-processing-beam" />
          </div>
          <span className="scan-processing-particle scan-processing-particle-one" />
          <span className="scan-processing-particle scan-processing-particle-two" />
        </div>
        <div className="scan-processing-copy">
          <p className="eyebrow">CURRENCYAI / VISUAL ANALYSIS</p>
          <h2 id="scan-processing-title">Analyzing your note</h2>
          <p id="scan-processing-description">Checking the visible denomination and note details.</p>
          <p className="scan-processing-live" role="status" aria-live="polite"><span /> CurrencyAI is reviewing your image</p>
          <button className="button ghost" type="button" autoFocus onClick={clear}>Cancel analysis</button>
        </div>
      </section>
    </div>}</>;
}
