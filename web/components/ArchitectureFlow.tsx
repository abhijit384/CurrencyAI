import { Icon } from './Icon';
export function ArchitectureFlow({ detailed = false }: { detailed?: boolean }) {
  const simple = [
    ['camera', 'Capture', 'Camera or image'],
    ['scan', 'Prepare', 'Quality & note area'],
    ['spark', 'Recognize', 'Android: TFLite + OCR'],
    ['shield', 'Assess', 'Server visual analysis'],
    ['voice', 'Assist', 'Accessible result & voice'],
  ];
  const full = [
    ['camera', 'Camera / Image', 'One captured note'],
    ['scan', 'Quality & ROI', 'Android note-area evaluation'],
    ['spark', 'MobileNetV3', 'Android local denomination model'],
    ['scan', 'OCR', 'Read visible denomination text'],
    ['spark', 'Evidence Fusion', 'Combine recognition evidence'],
    ['shield', 'Visual Analysis', 'Online visible consistency'],
    ['check', 'CurrencyAI Decision', 'Clear, distinct result states'],
    ['voice', 'Voice + UI', 'Accessible assistance'],
  ];
  return (
    <ol className={'architecture' + (detailed ? ' architecture-detailed' : '')}>
      {(detailed ? full : simple).map(([icon, title, copy], i) => (
        <li key={title}>
          <span className="architecture-number">0{i + 1}</span>
          <Icon name={icon!} />
          <h3>{title}</h3>
          <p>{copy}</p>
        </li>
      ))}
    </ol>
  );
}
