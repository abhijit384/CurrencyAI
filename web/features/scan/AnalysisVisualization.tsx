import { Icon } from '@/components/Icon';

export function AnalysisVisualization({ analyzing }: { analyzing: boolean }) {
  return (
    <section className={`glass-card scan-guidance${analyzing ? ' is-analyzing' : ''}`}>
      <div className="scan-guidance-heading">
        <p className="eyebrow">
          <span className="live-dot" /> WEB ANALYSIS
        </p>
        <h3>From image to insight.</h3>
        <p>
          A focused visual review, with a clear explanation of what the image can and cannot show.
        </p>
      </div>

      <div className="analysis-visual" aria-hidden="true">
        <div className="analysis-visual-aura" />
        <div className="analysis-visual-orbit analysis-visual-orbit-one" />
        <div className="analysis-visual-orbit analysis-visual-orbit-two" />
        <div className="analysis-visual-grid" />
        <div className="analysis-visual-note">
          <span className="analysis-note-heading"><i /> CURRENCYAI · INR</span>
          <strong>₹</strong>
          <span className="analysis-note-lines"><i /><i /><i /></span>
          <span className="analysis-note-caption">ONE NOTE IN FOCUS</span>
        </div>
        <span className="analysis-visual-sweep" />
        <span className="analysis-visual-chip analysis-visual-chip-top">
          <Icon name="scan" /> Denomination
        </span>
        <span className="analysis-visual-chip analysis-visual-chip-bottom">
          <Icon name="shield" /> Visible details
        </span>
        <span className="analysis-visual-node analysis-visual-node-one" />
        <span className="analysis-visual-node analysis-visual-node-two" />
      </div>

      <ol className="analysis-steps" aria-label="What the web analysis covers">
        <li>
          <span>01</span>
          <div><strong>Identify</strong><small>Read the visible denomination</small></div>
        </li>
        <li>
          <span>02</span>
          <div><strong>Review</strong><small>Look at visible note features</small></div>
        </li>
        <li>
          <span>03</span>
          <div><strong>Explain</strong><small>Share a result and its limits</small></div>
        </li>
      </ol>

      <p className="analysis-visual-footnote">
        Web analysis uses the image you submit. It is visual assistance, not a guarantee of authenticity.
      </p>
    </section>
  );
}
