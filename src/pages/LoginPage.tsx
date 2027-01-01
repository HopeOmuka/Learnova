import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../AuthContext';
import { api } from '../api';
import logo from '../assets/brand/learnova-logo-tight.png';
import { PlanPreview } from '../components/PlanPreview';
import { LearnovaMascot } from '../components/LearnovaMascot';

const DEMO = [
  { label: 'Teacher (school)', email: 'teacher@learnova.local' },
  { label: 'Hope (student)', email: 'hope@learnova.local' },
];

type Mode = 'signin' | 'personal' | 'school-setup' | 'school-join';

export function LoginPage() {
  const { login, refresh } = useAuth();
  const nav = useNavigate();
  const [mode, setMode] = useState<Mode>('signin');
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
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('password123');
  const [schoolNameInput, setSchoolNameInput] = useState('');
  const [schoolCode, setSchoolCode] = useState('');
  const [role, setRole] = useState<'student'|'teacher'>('student');

  useEffect(() => { api.setupStatus().then(s => { setHasSchool(s.hasSchool); setSchoolName(s.school?.name ?? null); setSchoolCodeInfo((s.school as any)?.code ?? null); }).catch(() => {}); }, []);

  const go = (user: any) => nav(user.role === 'teacher' ? '/teacher/overview' : '/student/overview', { replace: true });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError(''); setNotice('');
    try {
      if (mode === 'signin') {
        const u = await login(email, password);
        go(u);
      } else if (mode === 'personal') {
        const res = await api.setupPersonal({ name, email, password });
        await refresh(); go(res.user);
      } else if (mode === 'school-setup') {
        const res = await api.setupSchool({ schoolName: schoolNameInput, adminName: name, adminEmail: email, password });
        await refresh(); go(res.user);
      } else {
        const res = await api.joinSchool({ name, email, password, role, schoolCode });
        setNotice(res.message || 'Request sent. Wait for school approval, then sign in.');
        setMode('signin');
      }
    } catch (err: any) { setError(err.message || 'Something went wrong'); }
    finally { setBusy(false); }
  }

  return (
    <div className="login-shell">
      <div className="login-hero">
        <div className="hero-blob hero-blob-a" aria-hidden="true" />
        <div className="hero-blob hero-blob-b" aria-hidden="true" />
        <div className="login-hero-top"><div><div className="eyebrow">Academic Workload Intelligence</div>
        <img className="login-logo" src={logo} alt="Learnova" /></div><div className="hero-mascot" aria-hidden="true"><LearnovaMascot size={170} mood="wave" /></div></div>
        <p className="hero-copy">Choose how you want to use Learnova: a private personal homework space, or a school workspace managed by a school admin.</p>
        <PlanPreview />
        <div className="demo-note">
          <strong>Demo accounts · password123</strong>
          <div className="demo-chips">
            {DEMO.map(a => <button key={a.email} type="button" className="demo-chip" onClick={() => { setMode('signin'); setEmail(a.email); setPassword('password123'); }}><i className="bi bi-person" /><span>{a.label}</span></button>)}
          </div>
        </div>
      </div>
      <div className="login-panel">
        <div className="panel-card">
          <div className="mode-switch" style={{flexWrap:'wrap'}}>
            <button className={mode==='signin'?'active':''} onClick={()=>setMode('signin')}><i className="bi bi-box-arrow-in-right" /> Sign in</button>
            <button className={mode==='personal'?'active':''} onClick={()=>setMode('personal')}><i className="bi bi-person-workspace" /> Personal</button>
            <button className={mode==='school-join'?'active':''} onClick={()=>setMode('school-join')}><i className="bi bi-building" /> Join school</button>
            <button className={mode==='school-setup'?'active':''} onClick={()=>setMode('school-setup')}><i className="bi bi-gear" /> Set up school</button>
          </div>
          <h2>{mode==='signin'?'Welcome back':mode==='personal'?'Personal homework space':mode==='school-join'?'Request to join a school':'Set up this school'}</h2>
          <p className="muted">
            {mode==='signin' && 'Sign in to your account.'}
            {mode==='personal' && 'For your own homework. No school, no teacher, no approvals needed.'}
            {mode==='school-join' && (hasSchool ? `Ask to join ${schoolName || 'this school'}. The school admin will approve you in the web app before you can sign in.${schoolCodeInfo ? ` School code: ${schoolCodeInfo}.` : ''}` : 'No school is set up on this system yet. A school admin must set it up first.')}
            {mode==='school-setup' && (hasSchool ? `A school is already set up (${schoolName}). Use Join school to request access.` : 'Create the school workspace and the school admin account. Students will request to join and you will approve them.')}
          </p>
          {notice && <div className="notice-box"><i className="bi bi-info-circle" /> {notice}</div>}
          <form onSubmit={submit} className="form-stack">
            {mode!=='signin' && <label>{mode==='school-setup'?'Admin name':'Full name'}<input value={name} onChange={e=>setName(e.target.value)} required minLength={2} /></label>}
            {mode==='school-setup' && <label>School name<input value={schoolNameInput} onChange={e=>setSchoolNameInput(e.target.value)} required minLength={2} placeholder="e.g. Starehe Boys Centre" /></label>}
            <label>Email<input type="email" value={email} onChange={e=>setEmail(e.target.value)} required /></label>
            <label>Password<input type="password" value={password} onChange={e=>setPassword(e.target.value)} required minLength={mode==='signin'?1:6} /></label>
            {mode==='school-join' && <label>School code (if given)<input value={schoolCode} onChange={e=>setSchoolCode(e.target.value)} placeholder="Optional school code" /></label>}
            {mode==='school-join' && <label>I am a<select value={role} onChange={e=>setRole(e.target.value as any)}><option value="student">Student</option><option value="teacher">Teacher</option></select></label>}
            {error && <div className="error-box"><i className="bi bi-exclamation-triangle" /> {error}</div>}
            <button className="primary-btn" disabled={busy} type="submit"><i className="bi bi-check2-circle" /> {busy?'Please wait…':mode==='signin'?'Sign in':mode==='personal'?'Create personal space':mode==='school-setup'?'Create school workspace':'Send join request'}</button>
          </form>
          <div className="login-footnote"><i className="bi bi-shield-lock" /> Personal mode stays on this device. School mode requires admin approval.</div>
        </div>
      </div>
    </div>
  );
}
