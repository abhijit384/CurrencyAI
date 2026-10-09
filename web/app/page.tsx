import { IphoneInstallGuide } from '@/components/IphoneInstallGuide';
import type { Metadata } from 'next';
export const metadata: Metadata = { alternates: { canonical: '/' } };
import Link from 'next/link';
import { Hero3D, NoteCard } from '@/components/Hero3D';
import { ArchitectureFlow } from '@/components/ArchitectureFlow';
import { Icon } from '@/components/Icon';
import { AndroidDownloadLinks } from '@/components/AndroidDownloadLinks';
export default function Home() {
  return (
    <>
      <section className="hero page-width">
        <div className="hero-copy">
          <div className="eyebrow">
            <span className="live-dot" /> INDEPENDENCE, IN YOUR HANDS
          </div>
          <h1>
            Currency<span>AI</span>
          </h1>
          <p className="hero-tagline">
            AI-Powered Indian Currency
            <br className="desktop-break" /> Recognition & Assistance
          </p>
          <p className="hero-description">
            Recognize Indian currency with AI-powered denomination detection, accessible voice
            guidance, and visual consistency analysis.
          </p>
          <AndroidDownloadLinks />
          <a href="#how-it-works" className="quiet-link">
            Explore how it works <span>↓</span>
          </a>
          <div className="hero-assurances">
            <span>
              <Icon name="voice" /> Voice guidance
            </span>
            <span>
              <Icon name="shield" /> Thoughtful privacy
            </span>
          </div>
        </div>
        <Hero3D />
      </section>
      <div className="product-strip">
        <span>BUILT AROUND YOUR EVERYDAY</span>
        <p>Indian currency. Accessible assistance. A little more independence.</p>
        <span className="gold">₹10 — ₹500</span>
      </div>
      <section id="how-it-works" className="section page-width">
        <div className="section-heading">
          <div>
            <p className="eyebrow">01 / SIMPLE BY DESIGN</p>
            <h2>
              Scan. Identify.
              <br />
              <em>Hear the result.</em>
            </h2>
          </div>
          <p>One clear photo. A readable result. Voice assistance when you need it.</p>
        </div>
        <ArchitectureFlow />
        <p className="fine-print">
          Android recognizes denominations locally with TFLite and OCR. CurrencyAI Web uses online
          server analysis.
        </p>
      </section>
      <section className="section denomination-section">
        <div className="page-width">
          <div className="section-heading">
            <div>
              <p className="eyebrow">02 / MADE FOR INDIAN CURRENCY</p>
              <h2>
                The notes you use
                <br />
                <em>every day.</em>
              </h2>
            </div>
            <p>
              Six supported denominations.
              <br />
              One familiar way to recognize them.
            </p>
          </div>
          <div className="denomination-grid">
            {[10, 20, 50, 100, 200, 500].map((v) => (
              <article key={v} className="denomination-card" tabIndex={0}>
                <NoteCard value={v} />
                <div>
                  <h3>₹{v}</h3>
                  <p>{v} rupees</p>
                  <Icon name="arrow" />
                </div>
              </article>
            ))}
          </div>
          <p className="fine-print denomination-attribution">
            Reference photos only; not reproductions for verification and not an RBI endorsement.
            Sources: <a href="https://commons.wikimedia.org/wiki/File:India_new_10_INR,_MG_series,_2018,_obverse.jpg" target="_blank" rel="noreferrer">₹10</a> and <a href="https://commons.wikimedia.org/wiki/File:India_new_50_INR,_MG_series,_2018,_obverse.jpg" target="_blank" rel="noreferrer">₹50</a> photos via Wikimedia Commons; <a href="https://commons.wikimedia.org/wiki/File:5-500_Indian_Rupees.jpg" target="_blank" rel="noreferrer">₹20, ₹100, ₹200 and ₹500</a> photo by HuangWending18072009 (CC0). ₹2000 remains unsupported.
          </p>
        </div>
      </section>
      <section className="section page-width">
        <div className="feature-split">
          <div className="assist-visual" aria-hidden="true">
            <div className="assist-rings" />
            <div className="assist-orb">
              <Icon name="voice" />
            </div>
            <span className="assist-chip">₹500 · Result spoken</span>
            <div className="visual-caption">A result you can hear.</div>
          </div>
          <div>
            <p className="eyebrow">03 / ACCESSIBILITY FIRST</p>
            <h2>
              Built for
              <br />
              <em>eyes-free use.</em>
            </h2>
            <p className="body-copy">
              CurrencyAI is designed primarily to assist blind and visually impaired users. Clear
              controls and concise voice guidance put the result within reach.
            </p>
            <ul className="check-list">
              <li>
                <Icon name="check" /> Keyboard and screen-reader support
              </li>
              <li>
                <Icon name="check" /> Large controls and strong contrast
              </li>
              <li>
                <Icon name="check" /> Motion and text-size preferences
              </li>
            </ul>
            <Link href="/accessibility" className="text-link">
              Explore accessibility <Icon name="arrow" />
            </Link>
          </div>
        </div>
      </section>
      <section className="section page-width">
        <div className="section-heading">
          <div>
            <p className="eyebrow">04 / ASSISTANCE WITH CONTEXT</p>
            <h2>
              More than a number.
              <br />
              <em>A clearer next step.</em>
            </h2>
          </div>
          <Link href="/technology" className="text-link">
            Behind the technology <Icon name="arrow" />
          </Link>
        </div>
        <div className="three-grid">
          <article className="glass-card">
            <Icon name="spark" />
            <h3>Recognition with evidence</h3>
            <p>
              Android combines MobileNetV3, visible note text and evidence fusion. Web scans reuse
              CurrencyAI’s server analysis.
            </p>
          </article>
          <article className="glass-card">
            <Icon name="shield" />
            <h3>Visible consistency</h3>
            <p>
              Understand visible features and suspicious differences with concise reasons. REAL is
              not a guarantee of authenticity.
            </p>
            <span className="mini-badge">Automated assessment</span>
          </article>
          <article className="glass-card">
            <Icon name="scan" />
            <h3>Specimens stay distinct</h3>
            <p>
              A marked specimen is never presented as REAL. Unsupported notes and unclear images
              receive clear, separate results.
            </p>
            <span className="mini-badge amber">SPECIMEN ≠ REAL</span>
          </article>
        </div>
      </section>
      <section className="section page-width">
        <div className="platform-grid">
          <article className="platform-card android">
            <p className="eyebrow">ANDROID / NATIVE EXPERIENCE</p>
            <h2>
              Your everyday
              <br />
              CurrencyAI.
            </h2>
            <p>
              On-device denomination recognition, camera guidance and accessible results. The
              preferred Android experience.
            </p>
            <Link href="/download" className="button secondary">
              Get CurrencyAI for Android <Icon name="arrow" />
            </Link>
            <span className="platform-symbol" aria-hidden="true">
              ₹
            </span>
          </article>
          <article className="platform-card iphone">
            <p className="eyebrow">IPHONE / WEB EXPERIENCE</p>
            <h2>
              Same assistance.
              <br />
              In your browser.
            </h2>
            <p>
              Using iPhone? Use CurrencyAI Web. Capture or upload a note, then add the site to your
              Home Screen.
            </p>
            <Link href="/scan" className="button primary">
              Open web scanner <Icon name="arrow" />
            </Link>
            <span className="platform-symbol" aria-hidden="true">
              ↗
            </span>
          </article>
        </div>
      </section>
      <section className="section page-width">
        <div className="wearable-teaser">
          <div>
            <p className="eyebrow">LOOKING AHEAD / PROTOTYPE</p>
            <h2>
              Assistance that
              <br />
              <em>moves with you.</em>
            </h2>
            <p>
              A wearable camera concept, connected to CurrencyAI Android. Planned distance guidance,
              haptics and voice assistance.
            </p>
            <Link href="/wearable" className="text-link">
              Meet the Vision Clip concept <Icon name="arrow" />
            </Link>
          </div>
          <div className="clip-visual" aria-hidden="true">
            <div className="clip-body">
              <div className="clip-lens" />
              <div className="clip-led" />
              <span>
                CurrencyAI
                <br />
                <small>VISION CLIP</small>
              </span>
            </div>
            <span className="concept-label">CONCEPT · NOT FOR SALE</span>
          </div>
        </div>
      </section>
      <section className="section page-width">
        <aside className="privacy-strip">
          <Icon name="lock" />
          <div>
            <h2>Your scan. Your control.</h2>
            <p>Understand camera access, account storage and online analysis before you scan.</p>
          </div>
          <Link href="/privacy" className="text-link">
            Privacy &amp; security <Icon name="arrow" />
          </Link>
        </aside>
        <div className="faq-layout">
          <div>
            <p className="eyebrow">A FEW USEFUL ANSWERS</p>
            <h2>
              Clarity,
              <br />
              <em>before you scan.</em>
            </h2>
            <p>
              Learn how we handle your scans in our <Link href="/privacy">privacy information</Link>
              .
            </p>
          </div>
          <div className="faq">
            {[
              [
                'What denominations are supported?',
                '₹10, ₹20, ₹50, ₹100, ₹200 and ₹500. ₹2000 is unsupported.',
              ],
              [
                'Can I use CurrencyAI on iPhone?',
                'Yes. Use Safari with camera capture or image upload. Analysis needs an internet connection.',
              ],
              [
                'Does it work for blind users?',
                'The web experience supports screen readers, keyboard navigation, large controls and optional spoken guidance.',
              ],
              [
                'Does it detect specimen notes?',
                'Visible specimen/sample markings receive a separate SPECIMEN result, never REAL.',
              ],
              [
                'Does it work offline?',
                'Web analysis requires an internet connection. Android has local denomination capabilities; visual security analysis is online.',
              ],
              [
                'Is REAL a guarantee of authenticity?',
                'No. RGB images cannot verify UV response, magnetic properties, paper composition or tactile features.',
              ],
            ].map(([question, answer]) => (
              <details key={question}>
                <summary>
                  {question}
                  <span>+</span>
                </summary>
                <p>{answer}</p>
              </details>
            ))}
          </div>
        </div>
      </section>
      <div className="page-width"><IphoneInstallGuide /></div>
      <section className="final-cta page-width">
        <p className="eyebrow">AI ASSISTANCE WHEN YOU NEED IT</p>
        <h2>
          A clear result.
          <br />
          <em>A confident next step.</em>
        </h2>
        <Link href="/scan" className="button primary">
          <Icon name="scan" /> Scan a note <Icon name="arrow" />
        </Link>
      </section>
    </>
  );
}
