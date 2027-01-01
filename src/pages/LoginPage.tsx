import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../AuthContext';
import { api } from '../api';
import logo from '../assets/brand/learnova-logo-tight.png';
import { PlanPreview } from '../components/PlanPreview';
import { LearnovaMascot } from '../components/LearnovaMascot';

const DEMO = [
  { label: 'Teacher (school)', email: 'teacher@learnova.local', password: 'password123' },
  { label: 'Hope (student)', email: 'hope@learnova.local', password: 'password123' },
];

type View = 'signin' | 'personal' | 'join' | 'setup' | 'pending';

interface PendingInfo {
  name: string;
  school: string;
  role: 'student' | 'teacher';
}

function PasswordField({
  value,
  onChange,
  autoComplete = 'current-password',
  minLength = 1,
  label = 'Password',
  hint,
}: {
  value: string;
  onChange: (v: string) => void;
  autoComplete?: string;
  minLength?: number;
  label?: string;
  hint?: string;
}) {
  const [show, setShow] = useState(false);
  return (
    <label>
      {label}
      <span className="password-field">
        <input
          type={show ? 'text' : 'password'}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          required
          minLength={minLength}
          autoComplete={autoComplete}
          aria-label={label}
        />
        <button
          type="button"
          className="password-toggle"
          onClick={() => setShow((s) => !s)}
          aria-label={show ? 'Hide password' : 'Show password'}
          title={show ? 'Hide password' : 'Show password'}
        >
          <i className={`bi ${show ? 'bi-eye-slash' : 'bi-eye'}`} aria-hidden="true" />
        </button>
      </span>
      {hint && <span className="field-hint">{hint}</span>}
    </label>
  );
}

export function LoginPage() {
  const { login, refresh } = useAuth();
  const nav = useNavigate();
  const [view, setView] = useState<View>('signin');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState<string>(() => {
    try {
      const stored = sessionStorage.getItem('learnova.authNotice');
      if (stored) {
        sessionStorage.removeItem('learnova.authNotice');
        return stored;
      }
    } catch { /* storage may be unavailable */ }
    return '';
  });
  const [hasSchool, setHasSchool] = useState<boolean | null>(null);
  const [schoolName, setSchoolName] = useState<string | null>(null);
  const [schoolCodeInfo, setSchoolCodeInfo] = useState<string | null>(null);
  const [pending, setPending] = useState<PendingInfo | null>(null);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [schoolNameInput, setSchoolNameInput] = useState('');
  const [schoolCode, setSchoolCode] = useState('');
  const [role, setRole] = useState<'student' | 'teacher'>('student');

  useEffect(() => {
    api.setupStatus()
      .then((s) => {
        setHasSchool(s.hasSchool);
        setSchoolName(s.school?.name ?? null);
        const code = (s.school as any)?.code ?? null;
        setSchoolCodeInfo(code);
        // A single-school deployment can prefill its own code for joiners.
        if (code) setSchoolCode(code);
      })
      .catch(() => { /* the form still works; setup status is advisory */ });
  }, []);

  const go = (user: any) => nav(user.role === 'teacher' ? '/teacher/overview' : '/student/overview', { replace: true });

  const switchView = (next: View) => {
    setView(next);
    setError('');
  };

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      if (view === 'signin') {
        const u = await login(email.trim(), password);
        go(u);
      } else if (view === 'personal') {
        const res = await api.setupPersonal({ name: name.trim(), email: email.trim(), password });
        await refresh();
        go(res.user);
      } else if (view === 'setup') {
        const res = await api.setupSchool({
          schoolName: schoolNameInput.trim(),
          adminName: name.trim(),
          adminEmail: email.trim(),
          password,
        });
        await refresh();
        go(res.user);
      } else if (view === 'join') {
        const res = await api.joinSchool({
          name: name.trim(),
          email: email.trim(),
          password,
          role,
          schoolCode: schoolCode.trim(),
        });
        setPending({ name: name.trim(), school: schoolName || schoolCode.trim() || 'your school', role });
        setNotice(res.message || '');
        setView('pending');
      }
    } catch (err: any) {
      setError(err.message || 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  const fillDemo = (d: { email: string; password: string }) => {
    setView('signin');
    setError('');
    setNotice('');
    setEmail(d.email);
    setPassword(d.password);
  };

  return (
    <div className="login-shell">
      <div className="login-hero">
        <div className="hero-blob hero-blob-a" aria-hidden="true" />
        <div className="hero-blob hero-blob-b" aria-hidden="true" />
        <div className="login-hero-top">
          <div>
            <div className="eyebrow">Academic Workload Intelligence</div>
            <img className="login-logo" src={logo} alt="Learnova" />
          </div>
          <div className="hero-mascot" aria-hidden="true"><LearnovaMascot size={170} mood="wave" /></div>
        </div>
        <p className="hero-copy">
          Sign in to your Learnova workspace, or create a private personal study space,
          join your school, or register a new school.
        </p>
        <PlanPreview />
        <div className="demo-note">
          <strong>Demo accounts · password123</strong>
          <div className="demo-chips">
            {DEMO.map((a) => (
              <button key={a.email} type="button" className="demo-chip" onClick={() => fillDemo(a)}>
                <i className="bi bi-person" /><span>{a.label}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="login-panel">
        <div className="panel-card auth-card">

          {/* ------------------------------------------------ sign in */}
          {view === 'signin' && (
            <>
              <div className="auth-heading">
                <span className="auth-icon-tile"><i className="bi bi-box-arrow-in-right" /></span>
                <h2>Welcome back</h2>
                <p className="muted">Sign in to your Learnova workspace.</p>
              </div>

              {notice && <div className="notice-box auth-notice"><i className="bi bi-info-circle" /> <span>{notice}</span></div>}

              <form onSubmit={submit} className="form-stack auth-form">
                <label>
                  Email
                  <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" required autoComplete="email" />
                </label>
                <PasswordField value={password} onChange={setPassword} autoComplete="current-password" />
                {error && <div className="error-box"><i className="bi bi-exclamation-triangle" /> {error}</div>}
                <button className="primary-btn" disabled={busy} type="submit">
                  <i className="bi bi-box-arrow-in-right" /> {busy ? 'Signing in…' : 'Sign in'}
                </button>
              </form>

              <div className="auth-divider"><span>New to Learnova?</span></div>

              <div className="auth-choices" role="group" aria-label="Create an account or join">
                <button type="button" className="auth-choice" onClick={() => switchView('personal')}>
                  <span className="auth-choice-icon teal"><i className="bi bi-person-workspace" /></span>
                  <span className="auth-choice-text">
                    <strong>Create a personal space</strong>
                    <span className="muted small">For independent homework on this device. Start instantly, no school needed.</span>
                  </span>
                  <i className="bi bi-chevron-right auth-choice-arrow" />
                </button>
                <button type="button" className="auth-choice" onClick={() => switchView('join')}>
                  <span className="auth-choice-icon cyan"><i className="bi bi-building" /></span>
                  <span className="auth-choice-text">
                    <strong>Join a school</strong>
                    <span className="muted small">Have a school code from your teacher? Request access and get approved.</span>
                  </span>
                  <i className="bi bi-chevron-right auth-choice-arrow" />
                </button>
                <button type="button" className="auth-choice" onClick={() => switchView('setup')}>
                  <span className="auth-choice-icon coral"><i className="bi bi-gear-wide-connected" /></span>
                  <span className="auth-choice-text">
                    <strong>Set up a school</strong>
                    <span className="muted small">For school administrators: create the school workspace and admin account.</span>
                  </span>
                  <i className="bi bi-chevron-right auth-choice-arrow" />
                </button>
              </div>

              <div className="login-footnote"><i className="bi bi-shield-lock" /> Personal mode stays on this device. School mode requires an administrator's approval.</div>
            </>
          )}

          {/* ------------------------------------------- personal */}
          {view === 'personal' && (
            <>
              <button type="button" className="auth-back" onClick={() => switchView('signin')}><i className="bi bi-arrow-left" /> Back to sign in</button>
              <div className="auth-heading">
                <span className="auth-icon-tile teal"><i className="bi bi-person-workspace" /></span>
                <h2>Your personal space</h2>
                <p className="muted">A private homework planner on this computer. There is no school, no teacher and no approval step — it is ready as soon as you create it.</p>
              </div>
              <form onSubmit={submit} className="form-stack auth-form">
                <label>Full name<input value={name} onChange={(e) => setName(e.target.value)} required minLength={2} maxLength={80} placeholder="e.g. Alex Kamau" autoComplete="name" /></label>
                <label>Email<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required placeholder="you@example.com" autoComplete="email" /></label>
                <PasswordField value={password} onChange={setPassword} autoComplete="new-password" minLength={6} hint="Use at least 6 characters. This account exists only on this Learnova installation." />
                {error && <div className="error-box"><i className="bi bi-exclamation-triangle" /> {error}</div>}
                <button className="primary-btn" disabled={busy} type="submit"><i className="bi bi-check2-circle" /> {busy ? 'Creating…' : 'Create personal space'}</button>
              </form>
              <button type="button" className="auth-switch" onClick={() => switchView('signin')}>Already have an account? <strong>Sign in</strong></button>
            </>
          )}

          {/* ------------------------------------------- join school */}
          {view === 'join' && (
            <>
              <button type="button" className="auth-back" onClick={() => switchView('signin')}><i className="bi bi-arrow-left" /> Back to sign in</button>
              <div className="auth-heading">
                <span className="auth-icon-tile cyan"><i className="bi bi-building" /></span>
                <h2>Join your school</h2>
                <p className="muted">Send a request to your school's Learnova administrator. You can sign in only after they approve it.</p>
              </div>

              {hasSchool === false ? (
                <div className="auth-info-card warn">
                  <i className="bi bi-exclamation-triangle" />
                  <div>
                    <strong>No school workspace exists here yet.</strong>
                    <p className="muted small" style={{ margin: '.25rem 0 .7rem' }}>An administrator must register the school first. If you are setting Learnova up for a school, use the school setup instead.</p>
                    <button type="button" className="primary-btn small" onClick={() => switchView('setup')}><i className="bi bi-gear-wide-connected" /> Set up a school</button>
                  </div>
                </div>
              ) : (
                <>
                  <ol className="auth-steps">
                    <li><span>1</span> Your details</li>
                    <li><span>2</span> School code</li>
                    <li><span>3</span> Admin approval</li>
                  </ol>
                  <form onSubmit={submit} className="form-stack auth-form">
                    <label>Full name<input value={name} onChange={(e) => setName(e.target.value)} required minLength={2} maxLength={80} placeholder="As your teacher knows you" autoComplete="name" /></label>
                    <label>Email<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required placeholder="you@school.example" autoComplete="email" /></label>
                    <PasswordField value={password} onChange={setPassword} autoComplete="new-password" minLength={6} hint="At least 6 characters; you will use it after approval." />
                    <div className="auth-field-row">
                      <label className="auth-field-grow">School code
                        <input value={schoolCode} onChange={(e) => setSchoolCode(e.target.value)} placeholder="e.g. STAREHE-DEMO" autoComplete="organization" />
                        <span className="field-hint">Ask your teacher or school notice. {schoolCodeInfo ? 'This server\'s school code is filled in for the demo.' : 'If your school uses only one workspace, this may be left blank.'}</span>
                      </label>
                      <label>I am a
                        <select value={role} onChange={(e) => setRole(e.target.value as 'student' | 'teacher')}>
                          <option value="student">Student</option>
                          <option value="teacher">Teacher</option>
                        </select>
                      </label>
                    </div>
                    {error && <div className="error-box"><i className="bi bi-exclamation-triangle" /> {error}</div>}
                    <button className="primary-btn" disabled={busy} type="submit"><i className="bi bi-send-check" /> {busy ? 'Sending request…' : 'Send join request'}</button>
                  </form>
                  <button type="button" className="auth-switch" onClick={() => switchView('signin')}>Already approved? <strong>Sign in</strong></button>
                </>
              )}
            </>
          )}

          {/* ------------------------------------------- setup school */}
          {view === 'setup' && (
            <>
              <button type="button" className="auth-back" onClick={() => switchView('signin')}><i className="bi bi-arrow-left" /> Back to sign in</button>
              <div className="auth-heading">
                <span className="auth-icon-tile coral"><i className="bi bi-gear-wide-connected" /></span>
                <h2>Set up your school</h2>
                <p className="muted">Create the shared school workspace and its first administrator account. Teachers and students then request to join and you approve them inside the app.</p>
              </div>

              {hasSchool === true ? (
                <div className="auth-info-card">
                  <i className="bi bi-building-check" />
                  <div>
                    <strong>A school workspace already exists{schoolName ? `: ${schoolName}` : ''}.</strong>
                    <p className="muted small" style={{ margin: '.25rem 0 .7rem' }}>
                      {schoolCodeInfo ? <>Its code is <code>{schoolCodeInfo}</code>. </> : null}
                      Ask an administrator for an account, or request to join with the school code.
                    </p>
                    <div className="btn-row">
                      <button type="button" className="primary-btn small" onClick={() => switchView('join')}><i className="bi bi-building" /> Join school</button>
                      <button type="button" className="ghost-btn small" onClick={() => switchView('signin')}>Back to sign in</button>
                    </div>
                  </div>
                </div>
              ) : (
                <form onSubmit={submit} className="form-stack auth-form">
                  <label>School name<input value={schoolNameInput} onChange={(e) => setSchoolNameInput(e.target.value)} required minLength={2} maxLength={120} placeholder="e.g. Starehe Boys Centre" autoComplete="organization" /></label>
                  <label>Administrator full name<input value={name} onChange={(e) => setName(e.target.value)} required minLength={2} maxLength={80} placeholder="e.g. J. Mwangi" autoComplete="name" /></label>
                  <label>Administrator email<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required placeholder="admin@school.example" autoComplete="email" /></label>
                  <PasswordField value={password} onChange={setPassword} autoComplete="new-password" minLength={6} hint="At least 6 characters for the administrator account." />
                  {error && <div className="error-box"><i className="bi bi-exclamation-triangle" /> {error}</div>}
                  <button className="primary-btn" disabled={busy} type="submit"><i className="bi bi-check2-circle" /> {busy ? 'Creating workspace…' : 'Create school & admin account'}</button>
                </form>
              )}
            </>
          )}

          {/* ------------------------------------------- pending approval */}
          {view === 'pending' && pending && (
            <div className="auth-pending">
              <span className="auth-pending-icon"><i className="bi bi-hourglass-split" /></span>
              <h2>Request sent</h2>
              <p className="muted">
                Your request to join <strong>{pending.school}</strong> as a{' '}
                <strong>{pending.role === 'teacher' ? 'teacher' : 'student'}</strong> is waiting for an administrator.
              </p>
              <ol className="auth-pending-steps">
                <li><i className="bi bi-check2-circle" /> Your details were submitted.</li>
                <li><i className="bi bi-person-check" /> The school admin approves you in Learnova.</li>
                <li><i className="bi bi-box-arrow-in-right" /> Then sign in with the email and password you just chose.</li>
              </ol>
              {notice && <div className="notice-box auth-notice"><i className="bi bi-envelope-check" /> <span>{notice}</span></div>}
              <button type="button" className="primary-btn" onClick={() => switchView('signin')}><i className="bi bi-box-arrow-in-right" /> Back to sign in</button>
            </div>
          )}

        </div>
      </div>
    </div>
  );
}
