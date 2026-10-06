'use client';
import Link from 'next/link';
import { useState, useSyncExternalStore } from 'react';
import { useWebVoice } from './WebVoiceGuidanceProvider';
import { androidRelease } from '@/lib/androidRelease';
import { Icon } from './Icon';
const subscribe = () => () => {};
function device() {
  if (
    /iPhone|iPad|iPod/i.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  )
    return 'ios';
  return /Android/i.test(navigator.userAgent) ? 'android' : 'desktop';
}
export function AndroidDownloadLinks({ downloadPage = false }: { downloadPage?: boolean }) {
  const [downloadStarted, setDownloadStarted] = useState(false);
  const { announceStep } = useWebVoice();
  const platform = useSyncExternalStore(subscribe, device, () => 'desktop');
  const androidPrimary = platform !== 'ios' && (downloadPage || platform === 'android');
  return (
    <>
    <div className="button-row" data-device={platform}>
      {platform === 'ios' ? (
        <>
          <Link href="/scan" className="button primary">
            <Icon name="scan" /> Use CurrencyAI Web <Icon name="arrow" />
          </Link>
          {!downloadPage && (
            <Link href="/iphone#iphone-install" className="button secondary">
              Add to iPhone Home Screen
            </Link>
          )}
        </>
      ) : (
        <>
          {!androidPrimary && (
            <Link href="/scan" className="button primary">
              <Icon name="scan" /> Scan a note <Icon name="arrow" />
            </Link>
          )}
          <a
            href={androidRelease.url}
            download={androidRelease.fileName}
            onClick={() => {
              setDownloadStarted(true);
              announceStep('Download started. Check your browser downloads for the CurrencyAI Android app.', crypto.randomUUID() + ':download');
            }}
            className={'button ' + (androidPrimary ? 'primary' : 'secondary')}
          >
            {downloadPage
              ? 'Download APK'
              : platform === 'android'
                ? 'Download CurrencyAI APK'
                : 'Download for Android'}{' '}
            <Icon name="arrow" />
          </a>
          {!downloadPage && (
            <Link href="/iphone#iphone-install" className="button secondary">
              Add to iPhone Home Screen <Icon name="arrow" />
            </Link>
          )}
          {androidPrimary && (
            <Link href="/scan" className="button secondary">
              Open CurrencyAI Web <Icon name="arrow" />
            </Link>
          )}
        </>
      )}
    </div>
    {downloadStarted && <p className="fine-print" role="status">Download started. Check your browser downloads for the CurrencyAI Android app.</p>}
    </>
  );
}
