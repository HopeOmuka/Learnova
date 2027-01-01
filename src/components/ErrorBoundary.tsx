import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  error: Error | null;
}

/**
 * Catches unexpected render errors so a single broken panel never leaves the
 * whole app on a blank white screen. The fallback keeps the Learnova look and
 * offers safe recovery actions (reload, or go back to the sign-in page).
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // Kept for local debugging; no network reporting in a local-first app.
    console.error('Learnova interface error:', error, info.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="error-boundary-screen">
        <div className="error-boundary-card panel-card">
          <span className="error-boundary-icon"><i className="bi bi-shield-exclamation" /></span>
          <h1>Something did not load correctly</h1>
          <p className="muted">
            Learnova hit an unexpected interface error. Your data is safe in the local database.
            Reloading the page usually fixes it; if it keeps happening, restart the Learnova server.
          </p>
          <div className="btn-row" style={{ justifyContent: 'center' }}>
            <button className="primary-btn" onClick={() => window.location.reload()}>
              <i className="bi bi-arrow-repeat" /> Reload page
            </button>
            <a className="ghost-btn" href="/login"><i className="bi bi-house" /> Back to sign in</a>
          </div>
          <details className="error-boundary-details">
            <summary>Technical details</summary>
            <pre>{String(this.state.error?.message || this.state.error)}</pre>
          </details>
        </div>
      </div>
    );
  }
}
