'use client';
import { usePreferences, type Preferences } from '@/hooks/usePreferences';
import { useWebVoice } from '@/components/WebVoiceGuidanceProvider';
const settings: { key: Exclude<keyof Preferences, 'voiceConsent' | 'language'>; title: string; copy: string }[] = [
  {
    key: 'voice',
    title: 'Voice Guidance',
    copy: 'Hear short scan guidance and results. Browser speech support varies.',
  },
  {
    key: 'reduceMotion',
    title: 'Reduced Motion',
    copy: 'Stop decorative animation and pointer effects. System reduced-motion settings always take priority.',
  },
  {
    key: 'contrast',
    title: 'High Contrast',
    copy: 'Brighter text and stronger surface boundaries.',
  },
  {
    key: 'largeInterface',
    title: 'Larger Interface',
    copy: 'Increase button and form control sizes.',
  },
  {
    key: 'largeText',
    title: 'Larger Text',
    copy: 'Increase readable text size throughout the website.',
  },
];
export function AccessibilitySettings() {
  const { preferences, update } = usePreferences();
  const { setEnabled } = useWebVoice();
  return (
    <div className="content-page page-width">
      <div className="page-title">
        <p className="eyebrow">CURRENCYAI / ACCESSIBILITY</p>
        <h1>
          Your comfort.
          <br />
          Your controls.
        </h1>
        <p>
          Preferences are saved in this browser, including before login. System reduced-motion
          settings are always respected.
        </p>
      </div>
      <section className="glass-card">
        <div className="settings-row">
          <div>
            <h2 id="language-label" style={{ fontSize: '1.1rem' }}>Language / भाषा / ভাষা</h2>
            <p id="language-help">Choose the website text, voice, and microphone recognition language.</p>
          </div>
          <label className="language-select-label" htmlFor="website-language">Website language</label>
          <select
            id="website-language"
            aria-labelledby="language-label"
            aria-describedby="language-help"
            className="language-select"
            value={preferences.language}
            onChange={(event) => update({ language: event.target.value as Preferences['language'] })}
          >
            <option value="en">English</option>
            <option value="hi">हिन्दी · Hindi</option>
            <option value="bn">বাংলা · Bengali</option>
          </select>
        </div>
        {settings.map((setting) => (
          <div className="settings-row" key={setting.key}>
            <div>
              <h2 id={setting.key + '-label'} style={{ fontSize: '1.1rem' }}>
                {setting.title}
              </h2>
              <p id={setting.key + '-help'}>{setting.copy}</p>
            </div>
            <button
              type="button"
              role="switch"
              className="switch"
              aria-checked={preferences[setting.key]}
              aria-labelledby={setting.key + '-label'}
              aria-describedby={setting.key + '-help'}
              onClick={() => {
                if (setting.key === 'voice') setEnabled(!preferences.voice);
                else update({ [setting.key]: !preferences[setting.key] });
              }}
            >
              <span />
            </button>
          </div>
        ))}
      </section>
    </div>
  );
}
