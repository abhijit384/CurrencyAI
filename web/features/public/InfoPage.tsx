import { IphoneInstallGuide } from '@/components/IphoneInstallGuide';
import { WearableVisual } from '@/components/WearableVisual';
import Link from 'next/link';
import { ArchitectureFlow } from '@/components/ArchitectureFlow';
import { Icon } from '@/components/Icon';
import { AndroidDownloadPanel } from '@/components/AndroidDownloadPanel';
export const info = {
  accessibility: {
    eyebrow: 'DESIGNED FOR INDEPENDENCE',
    title: 'Assistance you can access.',
    intro:
      'Clear controls, spoken results and readable interfaces. Accessibility is a foundation of CurrencyAI.',
    cards: [
      [
        'Screen readers & keyboard',
        'Semantic headings, labelled forms, focus indicators and a skip link make the flow navigable without a pointer.',
      ],
      [
        'Hear the essentials',
        'After sign-in, choose whether spoken guidance is on or off. “Hear result” remains available as a direct playback control. Speech depends on browser support and interaction permissions.',
      ],
      [
        'Comfortable controls',
        'Large touch targets, high-contrast preferences, larger text and interface sizes are available before login.',
      ],
      [
        'Motion on your terms',
        'System reduced motion stops decorative effects. You can also turn animation off in accessibility settings.',
      ],
    ],
    callout: 'Open CurrencyAI → Start Scan → Capture Note → AI Analysis → Hear Result.',
  },
  technology: {
    eyebrow: 'EVIDENCE, NOT OVERCLAIMS',
    title: 'Thoughtful technology. Clear assistance.',
    intro:
      'CurrencyAI combines recognition and visual evidence to make Indian currency easier to identify.',
    cards: [
      [
        'MobileNetV3 & TFLite',
        'Android runs a trained denomination model locally. The web app does not import native React Native TFLite modules.',
      ],
      [
        'OCR & computer vision',
        'Android reads visible denomination text and evaluates note-area candidates before evidence fusion. Browser scans do not pretend to run these native modules.',
      ],
      [
        'Evidence fusion',
        'Android combines model, OCR and secondary evidence under its existing decision rules. Unsupported ₹2000 handling remains separate.',
      ],
      [
        'Server visual analysis',
        'Web images are prepared in the browser, then passed through authenticated CurrencyAI services for denomination evidence and visible consistency.',
      ],
      [
        'Specimen safeguards',
        'Explicit specimen or sample markings receive a non-circulating result. Suspicious issuer text is distinct from a specimen marking.',
      ],
      [
        'A useful limit',
        'RGB analysis cannot establish UV response, magnetic properties, paper composition, tactile printing or forensic authenticity.',
      ],
    ],
    callout:
      'Web analysis requires an internet connection. Android has additional local recognition capabilities.',
  },
  wearable: {
    eyebrow: 'VISION CLIP / PLANNED INTEGRATION',
    title: 'A more hands-free future.',
    intro:
      'CurrencyAI Vision Clip is a wearable assistance concept, not a commercially available product.',
    cards: [
      [
        'A wearable camera',
        'A proposed clip-mounted camera would send a useful view to CurrencyAI Android.',
      ],
      [
        'Distance & haptic guidance',
        'Planned distance sensing and vibration could help users position a note before capture.',
      ],
      [
        'Connected assistance',
        'Android would run the existing recognition pipeline and speak the result. No current hardware integration is implied.',
      ],
      [
        'Beyond the clip',
        'Smart-glasses integration is a future exploration. Availability, hardware choices and performance remain to be validated.',
      ],
    ],
    callout: 'Prototype / Planned Integration. Not for sale. Not a substitute for a mobility aid.',
  },
  download: {
    eyebrow: 'ANDROID + IPHONE WEB',
    title: 'Get CurrencyAI.',
    intro: 'Android is the preferred native experience. On iPhone, use CurrencyAI Web in Safari.',
    cards: [
      [
        'Android native app',
        'Local denomination recognition, camera guidance and accessible scan results. Use the direct APK download on this page.',
      ],
      [
        'Using iPhone?',
        'Open the web scanner. In Safari, tap Share, then Add to Home Screen. Online analysis still requires an internet connection.',
      ],
      [
        'Camera access',
        'Live camera access needs HTTPS and browser permission. If unavailable, take a phone photo or upload an image.',
      ],
      [
        'Browser compatibility',
        'Use a current Safari, Chrome, Edge or Firefox browser. Camera, speech and installation capabilities differ by platform.',
      ],
    ],
    callout: 'No native iOS app is advertised. CurrencyAI Web / PWA is the current iPhone option.',
  },
  privacy: {
    eyebrow: 'PRIVACY / IMPLEMENTATION INFORMATION',
    title: 'Know what your scan uses.',
    intro:
      'This page describes the implemented web flow. Deployment details and final policy wording require developer/legal review.',
    cards: [
      [
        'Camera & uploaded images',
        'Capture is initiated by you. Web images are resized in browser memory and sent through the CurrencyAI backend for analysis. The web adapter does not persist uploaded images in scan history.',
      ],
      [
        'Analysis provider',
        'The backend sends the image to Gemini for online denomination and visual analysis. Provider retention, training use, regional processing and contractual settings: TODO: developer/legal review.',
      ],
      [
        'Account information',
        'CurrencyAI stores your name, email, verification data and a hashed password in its existing backend database. Email delivery uses the configured mail service.',
      ],
      [
        'Scan history',
        'The web adapter saves denomination, result, reasons and scan time to your existing account history. Authenticated users can view their own records. Retention/deletion policy: TODO: developer/legal review.',
      ],
      [
        'Browser storage',
        'The website uses HttpOnly session and verification cookies. Accessibility preferences are stored in this browser. The offline cache stores only an offline page and app icon, never API responses or uploaded photos.',
      ],
      [
        'Deployment security',
        'Use HTTPS for the website and remote API. Access credentials stay on servers. Hosting logs, operator access, backups, contact details and rights-request process: TODO: developer/legal review.',
      ],
    ],
    callout:
      'No promise of zero retention, anonymity or legal compliance is made without deployment review.',
  },
  terms: {
    eyebrow: 'USE WITH UNDERSTANDING',
    title: 'Assistive analysis, with clear limits.',
    intro:
      'CurrencyAI is an assistive AI system. These implementation disclaimers require final developer/legal review before public launch.',
    cards: [
      [
        'Visual assessment',
        'REAL indicates automated visible consistency. FAKE indicates suspicious visible evidence. Neither is forensic authenticity certification.',
      ],
      [
        'Specimen & unsupported notes',
        'Marked specimens are not valid circulating currency and never become REAL. ₹2000 is unsupported by CurrencyAI’s current product rules.',
      ],
      [
        'Use your judgment',
        'Do not rely on this result alone for high-stakes transactions. Use appropriate verification methods when needed.',
      ],
      [
        'Independent product',
        'CurrencyAI does not claim RBI endorsement or certification. Decorative denomination visuals are abstract demonstrations, not banknote reproductions.',
      ],
      [
        'Service availability',
        'Web scans require an online backend and analysis provider. Errors, quota limits and unclear images can prevent a useful result.',
      ],
      [
        'Final terms',
        'Operator details, jurisdiction, account/data deletion, liability wording and service terms: TODO: developer/legal review.',
      ],
    ],
    callout: 'Automated visual assessment — not a guarantee of authenticity.',
  },
};
export function InfoPage({ kind }: { kind: keyof typeof info }) {
  const data = info[kind];
  return (
    <div className="content-page page-width">
      <div className="page-title">
        <p className="eyebrow">{data.eyebrow}</p>
        <h1>{data.title}</h1>
        <p>{data.intro}</p>
      </div>
      {kind === 'technology' && (
        <>
          <ArchitectureFlow detailed />
          <p className="fine-print">
            The full flow illustrates Android. Web uses browser image preparation and server
            analysis; native TFLite, ROI detection and OCR remain Android capabilities.
          </p>
        </>
      )}
      {kind === 'wearable' && <WearableVisual />}
      {kind === 'download' && <><AndroidDownloadPanel /><IphoneInstallGuide /></>}
      <div className="article-grid">
        {data.cards.map(([title, copy]) => (
          <article className="glass-card" key={title}>
            <h2>{title}</h2>
            <p>{copy}</p>
          </article>
        ))}
      </div>
      <aside className="info-callout">
        <p>{data.callout}</p>
      </aside>
      <div className="button-row">
        <Link href="/scan" className="button primary">
          Open web scanner <Icon name="arrow" />
        </Link>
        <Link href="/settings/accessibility" className="button secondary">
          Accessibility controls
        </Link>
      </div>
    </div>
  );
}
