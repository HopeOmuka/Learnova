import { useSettings, type MotionChoice, type ThemeChoice } from '../SettingsContext';
import { useInstallPrompt } from '../hooks/useInstallPrompt';

const THEMES: Array<{ key: ThemeChoice; icon: string; label: string; description: string }> = [
  { key: 'light', icon: 'bi-sun', label: 'Light', description: 'Bright pages for daylight and projectors.' },
  { key: 'dark', icon: 'bi-moon-stars', label: 'Dark', description: 'Dim pages for evenings and low light.' },
  { key: 'system', icon: 'bi-circle-half', label: 'System', description: 'Follow the computer setting.' },
];

const MOTIONS: Array<{ key: MotionChoice; label: string; icon: string }> = [
  { key: 'full', label: 'Full', icon: 'bi-stars' },
  { key: 'reduced', label: 'Reduced', icon: 'bi-pause-circle' },
];

export function SettingsPage() {
  const { theme, setTheme, motion, setMotion, background, setBackground, technical, setTechnical, reset, resolvedTheme } = useSettings();
  const { canInstall, installed, install } = useInstallPrompt();

  return (
    <>
      <section className="page-intro">
        <div>
          <h1><i className="bi bi-gear" /> Settings</h1>
          <p className="muted">How the app looks and moves. Saved on this computer.</p>
        </div>
        <button className="ghost-btn" onClick={reset}><i className="bi bi-arrow-counterclockwise" /> Reset to defaults</button>
      </section>

      <section className="settings-grid">
        <div className="panel-card">
          <div className="panel-head">
            <h2><i className="bi bi-palette" /> Appearance</h2>
            <span className="muted">Currently {resolvedTheme}</span>
          </div>
          <div className="theme-options">
            {THEMES.map(option => (
              <button
                key={option.key}
                className={`theme-option ${theme === option.key ? 'active' : ''}`}
                onClick={() => setTheme(option.key)}
                aria-pressed={theme === option.key}
              >
                <span className={`theme-swatch ${option.key}`}><i className={`bi ${option.icon}`} /></span>
                <strong>{option.label}</strong>
                <span className="muted small">{option.description}</span>
                {theme === option.key && <i className="bi bi-check-circle-fill theme-check" />}
              </button>
            ))}
          </div>
        </div>

        <div className="panel-card">
          <div className="panel-head"><h2><i className="bi bi-stars" /> Motion & decoration</h2></div>

          <div className="setting-row">
            <div>
              <strong>Animations</strong>
              <span className="muted small">Entrances, hover effects and transitions.</span>
            </div>
            <div className="segmented" role="group" aria-label="Animation level">
              {MOTIONS.map(option => (
                <button key={option.key} className={motion === option.key ? 'active' : ''} onClick={() => setMotion(option.key)}>
                  <i className={`bi ${option.icon}`} /> {option.label}
                </button>
              ))}
            </div>
          </div>

          <div className="setting-row">
            <div>
              <strong>Decorative background</strong>
              <span className="muted small">The Learnova wave artwork behind the pages.</span>
            </div>
            <button
              role="switch"
              aria-checked={background}
              aria-label="Decorative background"
              className={`switch ${background ? 'on' : ''}`}
              onClick={() => setBackground(!background)}
            >
              <span />
            </button>
          </div>

          <div className="setting-row">
            <div>
              <strong>Show technical details</strong>
              <span className="muted small">Show numbers like the 0–100 score, deadline-block rules and simulation counts. Leave this off for the simplest view.</span>
            </div>
            <button
              role="switch"
              aria-checked={technical}
              aria-label="Show technical details"
              className={`switch ${technical ? 'on' : ''}`}
              onClick={() => setTechnical(!technical)}
            >
              <span />
            </button>
          </div>
        </div>

        <div className="panel-card install-card">
          <div className="panel-head"><h2><i className="bi bi-phone" /> Install as an app</h2><span className="muted">{installed ? 'Installed' : 'Optional'}</span></div>
          <div className="install-row">
            <img src="/icons/icon-192.png" alt="Learnova app icon" width={64} height={64} className="install-icon" />
            <div>
              <strong>{installed ? 'Learnova is installed' : 'Use Learnova in its own window'}</strong>
              <div className="muted small">{installed
                ? 'You can open Learnova from your apps list. It still uses this computer\'s Learnova server and never needs the internet.'
                : 'Install it for a full-screen app window and a taskbar/dock icon. It still runs on this computer\'s Learnova server and never needs the internet.'}</div>
              <div className="btn-row" style={{marginTop:'.65rem'}}>
                {canInstall && <button className="primary-btn small" onClick={() => { void install(); }}><i className="bi bi-download" /> Install Learnova</button>}
                {installed && <span className="chip" style={{background:'rgba(46,204,113,.12)',color:'#1B7F4B'}}><i className="bi bi-check-circle" /> Installed on this device</span>}
              </div>
              {!installed && !canInstall && (
                <div className="muted small" style={{marginTop:'.55rem'}}>
                  <strong style={{fontSize:'.82rem'}}>Manual install:</strong> In Edge or Chrome, open the address bar's Install icon (or menu - Apps - Install this site as an app). On Android Chrome choose menu - Add to Home screen. On iPhone Safari use Share - Add to Home Screen.
                </div>
              )}
              {canInstall && <div className="muted small" style={{marginTop:'.45rem'}}>You can also use your browser's Install icon in the address bar.</div>}
            </div>
          </div>
        </div>

        <div className="panel-card">
          <div className="panel-head"><h2><i className="bi bi-info-circle" /> About this build</h2></div>
          <div className="setting-list">
            <div><span>Application</span><strong>Learnova 1.0</strong></div>
            <div><span>Theme</span><strong>{resolvedTheme}</strong></div>
            <div><span>Where settings are kept</span><strong>This computer only</strong></div>
            <div><span>Connection</span><strong>Works offline</strong></div>
          </div>
        </div>

        <div className="panel-card">
          <div className="panel-head"><h2><i className="bi bi-lightbulb" /> Tips</h2></div>
          <div className="report-list">
            <div className="report-item"><strong><i className="bi bi-moon-stars" /> Dark mode is easier at night</strong><span className="muted">It keeps the same colours and contrast, only darker surfaces.</span></div>
            <div className="report-item"><strong><i className="bi bi-pause-circle" /> Reduced motion</strong><span className="muted">Turns off entrances and hover movement without hiding anything.</span></div>
            <div className="report-item"><strong><i className="bi bi-sliders" /> Technical details</strong><span className="muted">Leave this off for plain language only. Turn it on if you want to see the score numbers and how the engine counted them.</span></div>
          </div>
        </div>
      </section>
    </>
  );
}
