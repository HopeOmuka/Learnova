import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../AuthContext';
import { PlanPreview } from '../components/PlanPreview';
import logo from '../assets/brand/learnova-logo-tight.png';

const DEMO_ACCOUNTS: Array<{ label: string; email: string; role: string }> = [
  { label: 'Teacher', email: 'teacher@learnova.local', role: 'teacher' },
  { label: 'Hope', email: 'hope@learnova.local', role: 'student' },
  { label: 'Emmanuel', email: 'emmanuel@learnova.local', role: 'student' },
  { label: 'Amina', email: 'amina@learnova.local', role: 'student' },
];

export function LoginPage() {
  const { login, register, user } = useAuth();
  const nav = useNavigate();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<'student' | 'teacher'>('student');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (user) {
    return <Navigate to={user.role === 'student' ? '/student' : '/teacher'} replace />;
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const u = mode === 'login'
        ? await login(email, password)
        : await register(name, email, password, role);
      nav(u.role === 'student' ? '/student' : '/teacher', { replace: true });
    } catch (err: any) {
      setError(err.message || 'Something went wrong');
    } finally {
      setBusy(false);
    }
  }

  function fillDemo(account: (typeof DEMO_ACCOUNTS)[number]) {
    setMode('login');
    setEmail(account.email);
    setPassword('password123');
    setError('');
  }

  return (
    <div className="login-shell">
      <div className="login-hero">
        <div className="hero-blob hero-blob-a" aria-hidden="true" />
        <div className="hero-blob hero-blob-b" aria-hidden="true" />
        <div className="eyebrow">Academic Workload Intelligence</div>
        <img className="login-logo" src={logo} alt="Learnova - Plan, Prioritize, Achieve" />
        <p className="hero-copy">
          A study plan that explains itself: it respects deadlines, limited time and work that must
          be finished first, shows how confident it is, and tells you what would change its advice.
          Local-first Node.js with an internal SQLite database on this PC.
        </p>
        <PlanPreview />
        <div className="hero-grid">
          <div className="hero-card"><span className="hero-num">01</span><strong>Priorities in plain words</strong><span>Deadline pressure, amount of work, unlocks and crowded weeks.</span></div>
          <div className="hero-card"><span className="hero-num">02</span><strong>Honest confidence</strong><span>How often each task still finishes on time when a week goes wrong.</span></div>
          <div className="hero-card"><span className="hero-num">03</span><strong>Plans that explain themselves</strong><span>Every recommendation says why — and what would change it.</span></div>
        </div>
        <div className="demo-note">
          <strong>Demo accounts · password123</strong>
          <div className="demo-chips">
            {DEMO_ACCOUNTS.map((account) => (
              <button key={account.email} type="button" className="demo-chip" onClick={() => fillDemo(account)}>
                <i className={`bi ${account.role === 'teacher' ? 'bi-mortarboard' : 'bi-person'}`} />
                <span>{account.label}</span>
                <small>{account.role}</small>
              </button>
            ))}
          </div>
          <div className="muted-inline">Click a chip to fill the sign-in form.</div>
        </div>
      </div>
      <div className="login-panel">
        <div className="panel-card">
          <div className="mode-switch">
            <button className={mode === 'login' ? 'active' : ''} onClick={() => setMode('login')}><i className="bi bi-box-arrow-in-right" /> Sign in</button>
            <button className={mode === 'register' ? 'active' : ''} onClick={() => setMode('register')}><i className="bi bi-person-plus" /> Create account</button>
          </div>
          <h2>{mode === 'login' ? 'Welcome back' : 'Create your account'}</h2>
          <p className="muted">{mode === 'login' ? 'Sign in to view your workload plan.' : 'Register as a student or teacher.'}</p>
          <form onSubmit={submit} className="form-stack">
            {mode === 'register' && (
              <label>Full name<input value={name} onChange={e => setName(e.target.value)} required minLength={2} /></label>
            )}
            <label>Email<input type="email" value={email} onChange={e => setEmail(e.target.value)} required /></label>
            <label>Password<input type="password" value={password} onChange={e => setPassword(e.target.value)} required minLength={6} /></label>
            {mode === 'register' && (
              <label>Role
                <select value={role} onChange={e => setRole(e.target.value as any)}>
                  <option value="student">Student</option>
                  <option value="teacher">Teacher</option>
                </select>
              </label>
            )}
            {error && <div className="error-box">{error}</div>}
            <button className="primary-btn" disabled={busy} type="submit"><i className="bi bi-box-arrow-in-right" /> {busy ? 'Please wait…' : mode === 'login' ? 'Sign in' : 'Create account'}</button>
          </form>
          <div className="login-footnote"><i className="bi bi-shield-lock" /> Your data stays on this computer. No cloud account, no internet connection required.</div>
        </div>
      </div>
    </div>
  );
}
