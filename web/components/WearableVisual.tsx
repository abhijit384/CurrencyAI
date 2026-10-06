export function WearableVisual() {
  return (
    <div className="wearable-concept">
      <div
        className="clip-visual"
        role="img"
        aria-label="Proposed Vision Clip: camera, battery module, distance sensor and haptic indicator"
      >
        <div className="clip-body">
          <div className="clip-lens" />
          <div className="clip-led" />
          <span>
            CurrencyAI
            <br />
            <small>VISION CLIP</small>
          </span>
        </div>
        <span className="concept-label">PROTOTYPE · PLANNED INTEGRATION</span>
      </div>
      <ul className="concept-parts">
        <li>Camera clip</li>
        <li>Battery module</li>
        <li>Distance sensor</li>
        <li>Haptic indicator</li>
      </ul>
      <ol className="wearable-flow" aria-label="Planned wearable assistance flow">
        <li>
          Vision Clip <small>Wireless image</small>
        </li>
        <li>
          CurrencyAI Android <small>Existing recognition</small>
        </li>
        <li>
          AI analysis <small>Visible evidence</small>
        </li>
        <li>
          Voice result <small>Accessible assistance</small>
        </li>
      </ol>
    </div>
  );
}
