import Image from 'next/image';
import Link from 'next/link';
import { Icon } from './Icon';
import { HearIphoneGuide } from './HearIphoneGuide';

function ShareSymbol() {
  return <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M12 15V3m-4 4 4-4 4 4M7 10H4v11h16V10h-3" /></svg>;
}
function PhoneIllustration({ step }: { step: number }) {
  return (
    <div className="iphone-guide-visual" aria-hidden="true">
      <div className="iphone-guide-phone">
        <div className="iphone-guide-status"><span>9:41</span><span>••• ▰</span></div>
        {step <= 2 ? <>
          <div className="iphone-guide-site"><Image src="/apple-touch-icon.png" alt="" width={44} height={44} /><strong>CurrencyAI</strong><span>Currency assistance</span><div className="iphone-guide-scan"><Icon name="scan" /> Scan a note</div></div>
          <div className="iphone-guide-address">CurrencyAI Web</div>
          <div className="iphone-guide-toolbar"><span>‹</span><span>›</span><span className={step === 2 ? 'iphone-guide-highlight' : ''}><ShareSymbol /></span><span>•••</span></div>
          {step === 2 && <div className="iphone-guide-hint">Tap Share ↑</div>}
        </> : step === 3 ? <>
          <div className="iphone-guide-sheet-title"><Image src="/apple-touch-icon.png" alt="" width={30} height={30} /><strong>CurrencyAI</strong></div>
          <div className="iphone-guide-menu-row">Copy link <Icon name="arrow" /></div>
          <div className="iphone-guide-menu-row">Add Bookmark <span>☆</span></div>
          <div className="iphone-guide-menu-row iphone-guide-highlight">Add to Home Screen <span>⊞</span></div>
          <div className="iphone-guide-hint">Choose this option</div>
        </> : <>
          <div className="iphone-guide-confirm"><span>Cancel</span><strong className="iphone-guide-highlight">Add</strong></div>
          <div className="iphone-guide-app"><Image src="/apple-touch-icon.png" alt="" width={52} height={52} /><strong>CurrencyAI</strong></div>
          <div className="iphone-guide-name">CurrencyAI</div>
          <div className="iphone-guide-toggle">Open as Web App <span>●</span></div>
          <div className="iphone-guide-hint">Ready for your Home Screen</div>
        </>}
        <div className="iphone-guide-home-bar" />
      </div>
    </div>
  );
}
const steps = [
  { title: 'Open in Safari', copy: 'Open CurrencyAI in Safari on your iPhone. If you are using another browser or an in-app window, open the website in Safari first.' },
  { title: 'Find the Share button', copy: 'Tap Share: the square with an upward arrow. Depending on your Safari layout, tap More (•••), then Share.' },
  { title: 'Add to Home Screen', copy: 'Scroll through the Share menu and choose Add to Home Screen. If it is missing, tap Edit Actions and add it to the menu.' },
  { title: 'Confirm and open', copy: 'Keep the name CurrencyAI. If Open as Web App appears, leave it on, then tap Add. Tap the new CurrencyAI icon on your Home Screen to open it.' },
];
export function IphoneInstallGuide() {
  return (
    <section id="iphone-install" className="glass-card iphone-install-guide" aria-labelledby="iphone-install-title">
      <div className="iphone-guide-heading">
        <p className="eyebrow">FOR IPHONE · SAFARI</p>
        <h2 id="iphone-install-title">CurrencyAI on your Home Screen.</h2>
        <p>Keep CurrencyAI a tap away. Follow these four steps to add the web app to your iPhone.</p>
        <HearIphoneGuide />
      </div>
      <ol className="iphone-guide-steps" role="list">
        {steps.map((step, index) => <li key={step.title}>
          <PhoneIllustration step={index + 1} />
          <div className="iphone-guide-step-title"><span className="iphone-guide-number" aria-hidden="true">{index + 1}</span><h3>{step.title}</h3></div>
          <p>{step.copy}</p>
        </li>)}
      </ol>
      <div className="iphone-guide-footer">
        <p>Illustrated guide; Safari controls can vary by iOS version. Scanning still needs an internet connection.</p>
        <div className="button-row">
          <Link href="/scan" className="button primary">Use CurrencyAI Web <Icon name="arrow" /></Link>
          <a href="https://support.apple.com/guide/iphone/iphea86e5236/ios" className="text-link" target="_blank" rel="noopener noreferrer">Apple’s Safari guide <span className="sr-only">(opens in a new tab)</span></a>
        </div>
      </div>
    </section>
  );
}
