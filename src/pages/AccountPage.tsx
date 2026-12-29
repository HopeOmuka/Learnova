import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useAuth } from '../AuthContext';
import { api } from '../api';
import { InfoHint } from '../components/InfoHint';

function initials(name?: string) {
  if (!name) return '?';
  return name.split(/\s+/).map(part => part[0]).slice(0, 2).join('').toUpperCase();
}

export function AccountPage() {
  const { user, refresh, logout } = useAuth();
  const navigate = useNavigate();
  const [name, setName] = useState(user?.name ?? '');
  const [email, setEmail] = useState(user?.email ?? '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [msg, setMsg] = useState<{ text: string; tone: 'ok' | 'error' } | null>(null);
  const [editingProfile, setEditingProfile] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);
  const [exporting, setExporting] = useState(false);

  const profile = useMutation({
    mutationFn: () => api.updateProfile({ name: name.trim(), email: email.trim() }),
    onSuccess: async () => {
      await refresh();
      setEditingProfile(false);
      setMsg({ text: 'Profile updated.', tone: 'ok' });
    },
    onError: (e: any) => setMsg({ text: e.message, tone: 'error' }),
  });

  const password = useMutation({
    mutationFn: () => api.changePassword({ currentPassword, newPassword }),
    onSuccess: () => {
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setChangingPassword(false);
      setMsg({ text: 'Password changed. Other sessions were signed out.', tone: 'ok' });
    },
    onError: (e: any) => setMsg({ text: e.message, tone: 'error' }),
  });

  const exportData = async () => {
    setExporting(true);
    try {
      const payload = await api.exportMyData();
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `learnova-data-${user?.role ?? 'user'}-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
      setMsg({ text: 'Your data was exported as a JSON file. Keep it private - it contains your work.', tone: 'ok' });
    } catch (e: any) {
      setMsg({ text: e?.message || 'Could not export your data.', tone: 'error' });
    } finally {
      setExporting(false);
    }
  };

  const studentQ = useQuery({ queryKey: ['student-bootstrap'], queryFn: api.studentBootstrap, enabled: user?.role === 'student' });
  const teacherQ = useQuery({ queryKey: ['teacher-bootstrap'], queryFn: api.teacherBootstrap, enabled: user?.role === 'teacher' });

  if (!user) return null;

  const facts: Array<{ icon: string; value: number | string; label: string }> = [];
  if (user.role === 'student' && studentQ.data) {
    const active = studentQ.data.analysis.tasks.filter((item: any) => item.task.status !== 'completed').length;
    const turned = studentQ.data.taskDetails.filter((item: any) => item.submitted_at || item.submission_status === 'submitted').length;
    facts.push(
      { icon: 'bi-mortarboard', value: studentQ.data.classes.length, label: 'classes' },
      { icon: 'bi-list-task', value: active, label: 'active tasks' },
      { icon: 'bi-send-check', value: turned, label: 'turned in' },
    );
  } else if (user.role === 'teacher' && teacherQ.data) {
    facts.push(
      { icon: 'bi-mortarboard', value: teacherQ.data.classes.length, label: 'classes' },
      { icon: 'bi-people', value: teacherQ.data.students.length, label: 'students' },
      { icon: 'bi-send-check', value: teacherQ.data.submissions.filter((item: any) => item.submitted_at || item.submission_status === 'submitted').length, label: 'submitted' },
    );
  }

  const dirtyProfile = name.trim() !== user.name || email.trim() !== user.email;
  const passwordsMatch = !confirmPassword || newPassword === confirmPassword;

  const replayTour = () => {
    const key = user.role === 'student' ? 'learnova.tour.student.v1' : 'learnova.tour.teacher.v1';
    try { localStorage.removeItem(key); } catch { /* storage may be unavailable */ }
    navigate(user.role === 'student' ? '/student/overview' : '/teacher/overview');
  };

  return (
    <>
      <section className="page-intro">
        <div>
          <h1><i className="bi bi-person-gear" /> Account</h1>
          <p className="muted">Your profile, password and workspace shortcuts.</p>
        </div>
        <div className="btn-row">
          <button className="ghost-btn" onClick={logout}><i className="bi bi-box-arrow-right" /> Sign out</button>
        </div>
      </section>

      <section className="panel-card" style={{background:'linear-gradient(135deg, rgba(5,191,219,.07), rgba(255,107,74,.04))'}}>
        <div className="panel-head"><h2><i className="bi bi-person-badge" /> Workspace mode</h2></div>
        <div className="list-row" style={{paddingTop:0}}>
          <div>
            <strong>{user?.accountMode === 'personal' ? 'Personal workspace' : 'School workspace'}</strong>
            <div className="muted small">{user?.accountMode === 'personal' ? 'Private homework space on this device. No school or teacher connection required.' : (user?.schoolName ? `Connected to ${user.schoolName}.` : 'Connected to a school workspace.')}</div>
          </div>
          <span className="status-badge neutral"><i className={`bi ${user?.accountMode === 'personal' ? 'bi-person-workspace' : 'bi-building'}`} /> {user?.accountMode === 'personal' ? 'Personal' : 'School'}</span>
        </div>
      </section>
      {msg && (
        <div className={msg.tone === 'ok' ? 'notice-box' : 'error-box'}>
          <span><i className={`bi ${msg.tone === 'ok' ? 'bi-check2-circle' : 'bi-exclamation-triangle'}`} /> {msg.text}</span>
          <button className="ghost-btn small" onClick={() => setMsg(null)}><i className="bi bi-x-lg" /> Dismiss</button>
        </div>
      )}

      <section className="account-grid">
        <div className="panel-card account-identity">
          <div className="account-avatar" aria-hidden="true">{initials(user.name)}</div>
          <h2>{user.name}</h2>
          <div className="muted">{user.email}</div>
          <span className="role-badge"><i className={`bi ${user.role === 'teacher' ? 'bi-easel' : 'bi-backpack'}`} /> {user.role}</span>
          {user.createdAt && (
            <div className="muted small">
              Member since {new Date(user.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}
            </div>
          )}

          {facts.length > 0 && (
            <div className="account-facts">
              {facts.map(fact => (
                <div key={fact.label} className="account-fact">
                  <i className={`bi ${fact.icon}`} />
                  <strong>{fact.value}</strong>
                  <span>{fact.label}</span>
                </div>
              ))}
            </div>
          )}

          <div className="account-note">
            <i className="bi bi-shield-lock" />
            <span>Your data stays in the SQLite file on this computer. Nothing is sent to the internet.</span>
          </div>
        </div>

        <div className="account-forms">
          <div className="panel-card">
            <div className="panel-head">
              <h2><i className="bi bi-person-vcard" /> Profile</h2>
              <button className="ghost-btn small" onClick={() => setEditingProfile(value => !value)}>
                <i className={`bi ${editingProfile ? 'bi-x-lg' : 'bi-pencil'}`} /> {editingProfile ? 'Close' : 'Edit profile'}
              </button>
            </div>
            {editingProfile ? (
              <div className="form-stack reveal">
                <label>Full name<input value={name} onChange={e => setName(e.target.value)} maxLength={80} /></label>
                <label>
                  <span>Email<InfoHint tip="Used to sign in. It must be unique, so another account cannot already use it." /></span>
                  <input type="email" value={email} onChange={e => setEmail(e.target.value)} />
                </label>
                <div className="btn-row">
                  <button className="primary-btn" disabled={!dirtyProfile || profile.isPending || !name.trim() || !email.trim()} onClick={() => profile.mutate()}>
                    <i className="bi bi-check2" /> {profile.isPending ? 'Saving…' : 'Save profile'}
                  </button>
                  <button className="ghost-btn" disabled={!dirtyProfile} onClick={() => { setName(user.name); setEmail(user.email); }}>Reset</button>
                </div>
              </div>
            ) : (
              <div className="account-readonly">
                <div><i className="bi bi-person" /><span>Name</span><strong>{user.name}</strong></div>
                <div><i className="bi bi-envelope" /><span>Email</span><strong>{user.email}</strong></div>
                <div><i className="bi bi-shield-check" /><span>Role</span><strong>{user.role}</strong></div>
              </div>
            )}
          </div>

          <div className="panel-card">
            <div className="panel-head">
              <h2><i className="bi bi-shield-lock" /> Password</h2>
              <button className="ghost-btn small" onClick={() => setChangingPassword(value => !value)}>
                <i className={`bi ${changingPassword ? 'bi-x-lg' : 'bi-key'}`} /> {changingPassword ? 'Close' : 'Change password'}
              </button>
            </div>
            {changingPassword ? (
              <div className="form-stack reveal">
                <label>Current password<input type="password" value={currentPassword} onChange={e => setCurrentPassword(e.target.value)} autoComplete="current-password" /></label>
                <div className="two-col">
                  <label>New password<input type="password" value={newPassword} onChange={e => setNewPassword(e.target.value)} autoComplete="new-password" /></label>
                  <label>Confirm new password<input type="password" value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} autoComplete="new-password" /></label>
                </div>
                {!passwordsMatch && <div className="error-box"><i className="bi bi-exclamation-triangle" /> The two new passwords do not match.</div>}
                <div className="btn-row">
                  <button className="primary-btn" disabled={password.isPending || !currentPassword || newPassword.length < 6 || !passwordsMatch || !confirmPassword} onClick={() => password.mutate()}>
                    <i className="bi bi-key" /> {password.isPending ? 'Changing…' : 'Change password'}
                  </button>
                </div>
              </div>
            ) : (
              <div className="muted small"><i className="bi bi-info-circle" /> Use at least 6 characters. Changing it signs out your other sessions.</div>
            )}
          </div>

          <div className="panel-card data-export-card">
            <div className="panel-head">
              <h2><i className="bi bi-download" /> Your data</h2>
              <button className="ghost-btn small" onClick={exportData} disabled={exporting}>
                <i className={`bi ${exporting ? 'bi-arrow-repeat spin' : 'bi-filetype-json'}`} /> {exporting ? 'Preparing...' : 'Download my data'}
              </button>
            </div>
            <p className="muted small" style={{ marginTop: 0 }}>
              <i className="bi bi-shield-check" /> Export everything Learnova stores for your account as one JSON file: profile, {user.role === 'student' ? 'classes, tasks, availability, focus sessions, plan and history' : 'classes, assignments, student submissions and messages'}. Nothing leaves this computer.
            </p>
          </div>

          <div className="panel-card">
            <div className="panel-head"><h2><i className="bi bi-compass" /> Shortcuts</h2></div>
            <div className="account-shortcuts">
              <button className="shortcut" onClick={replayTour}>
                <i className="bi bi-question-circle" />
                <div><strong>Replay the guided tour</strong><span>Walk through the main pages again.</span></div>
                <i className="bi bi-chevron-right" />
              </button>
              <button className="shortcut" onClick={() => navigate(user.role === 'student' ? '/student/overview' : '/teacher/overview')}>
                <i className="bi bi-speedometer2" />
                <div><strong>Open my overview</strong><span>Back to your plan or reports.</span></div>
                <i className="bi bi-chevron-right" />
              </button>
              <button className="shortcut" onClick={logout}>
                <i className="bi bi-box-arrow-right" />
                <div><strong>Sign out</strong><span>End this session on this computer.</span></div>
                <i className="bi bi-chevron-right" />
              </button>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
