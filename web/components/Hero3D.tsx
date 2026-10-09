'use client';
import Image from 'next/image';
import { useRef } from 'react';
import { Icon } from './Icon';
export function NoteCard({ value, className = '' }: { value: number; className?: string }) {
  return (
    <div className={'note-art note-' + value + ' ' + className}>
      <Image
        className="note-art-image"
        src={'/currency-notes/' + value + '.jpg'}
        alt={`Photograph of an Indian ₹${value} banknote`}
        fill
        sizes="(max-width: 700px) 42vw, 210px"
        priority={value === 500}
      />
    </div>
  );
}
export function Hero3D() {
  const ref = useRef<HTMLDivElement>(null);
  const reset = () => {
    ref.current?.style.setProperty('--rx', '0deg');
    ref.current?.style.setProperty('--ry', '0deg');
  };
  return (
    <div
      ref={ref}
      className="hero-scene"
      role="img"
      aria-label="Illustration of CurrencyAI scanning a note, surrounded by abstract denomination cards"
      onPointerMove={(e) => {
        if (
          e.pointerType !== 'mouse' ||
          matchMedia('(prefers-reduced-motion: reduce)').matches ||
          document.documentElement.dataset.motion === 'reduce'
        )
          return;
        const box = e.currentTarget.getBoundingClientRect();
        ref.current?.style.setProperty(
          '--rx',
          ((e.clientY - box.top) / box.height - 0.5) * -4 + 'deg',
        );
        ref.current?.style.setProperty(
          '--ry',
          ((e.clientX - box.left) / box.width - 0.5) * 6 + 'deg',
        );
      }}
      onPointerLeave={reset}
    >
      <div className="scene-orbit orbit-one" />
      <div className="scene-orbit orbit-two" />
      <div className="scene-core" aria-hidden="true">
        {[10, 20, 50, 100, 200, 500].map((v) => (
          <NoteCard key={v} value={v} className={'float-note floating-' + v} />
        ))}
        <div className="phone">
          <div className="phone-edge" />
          <div className="phone-screen">
            <div className="phone-island" />
            <div className="phone-app-head">
              <Icon name="scan" /> CurrencyAI <span>●</span>
            </div>
            <div className="phone-label">A little more independence.</div>
            <div className="phone-scanner">
              <NoteCard value={500} />
              <div className="scan-corners" />
              <div className="scan-beam" />
            </div>
            <div className="demo-processing">Checking visible features…</div>
            <div className="phone-result">
              <span>NOTE IDENTIFIED</span>
              <strong>₹500</strong>
              <b>
                <Icon name="check" /> REAL
              </b>
              <small>Illustrative interface</small>
            </div>
            <div className="waveform">
              {[12, 23, 34, 18, 42, 28, 48, 25, 16, 30, 20].map((h, i) => (
                <i key={i} style={{ height: h, animationDelay: i * 90 + 'ms' }} />
              ))}
            </div>
            <div className="phone-home-line" />
          </div>
        </div>
        <div className="scene-label">
          <span className="live-dot" /> Accessible by design
        </div>
        <div className="scene-label scene-label-right">
          <Icon name="voice" /> Hear your result
        </div>
      </div>
    </div>
  );
}
