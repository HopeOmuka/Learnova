import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../api';
import { useAuth } from '../../AuthContext';
import { InfoHint } from '../../components/InfoHint';

function fmtDate(iso: string) {
  return new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

function fmtSqlDate(value: string) {
  if (!value) return '';
  const iso = value.includes('T') || value.endsWith('Z') ? value : value.replace(' ', 'T') + 'Z';
  return fmtDate(iso);
}

export function TeacherManage() {
  const qc = useQueryClient();
  const { user } = useAuth();
  const [msg, setMsg] = useState('');
  const [className, setClassName] = useState('');
  const [classDesc, setClassDesc] = useState('');
  const [enrollEmail, setEnrollEmail] = useState<Record<number, string>>({});
  const [assignForm, setAssignForm] = useState({ classId: 0, title: '', description: '', dueAt: '', estimatedHours: 2, dependencyAssignmentIds: '' });
  const [showClassForm, setShowClassForm] = useState(false);
  const [showAssignmentForm, setShowAssignmentForm] = useState(false);
  const [enrollFor, setEnrollFor] = useState<number | null>(null);
  const [memberSearch, setMemberSearch] = useState('');
  const [resetResult, setResetResult] = useState<{ name: string; email: string; temporaryPassword: string } | null>(null);
  const [outboxSearch, setOutboxSearch] = useState('');
  const [outboxStatus, setOutboxStatus] = useState<'all' | 'logged' | 'sent' | 'sending' | 'failed'>('all');
  const [outboxLimit, setOutboxLimit] = useState(8);
  const q = useQuery({ queryKey: ['teacher-bootstrap'], queryFn: api.teacherBootstrap });
  const jr = useQuery({ queryKey: ['school-join-requests'], queryFn: api.schoolJoinRequests });
  const school = useQuery({ queryKey: ['school-info'], queryFn: api.schoolInfo });
  const outbox = useQuery({ queryKey: ['school-outbox'], queryFn: api.schoolOutbox });
  const refresh = () => { qc.invalidateQueries({ queryKey: ['teacher-bootstrap'] }); qc.invalidateQueries({ queryKey: ['school-join-requests'] }); qc.invalidateQueries({ queryKey: ['school-outbox'] }); };

  const createClass = useMutation({
    mutationFn: () => api.createClass({ name: className, description: classDesc }),
    onSuccess: () => { setClassName(''); setClassDesc(''); setMsg('Class created successfully.'); refresh(); },
    onError: (e: any) => setMsg(e.message),
  });
  const enroll = useMutation({
    mutationFn: ({ classId, email }: { classId: number; email: string }) => api.enroll(classId, email),
    onSuccess: () => { setMsg('Student enrolled. Their assignments and plan were updated.'); setEnrollFor(null); refresh(); },
    onError: (e: any) => setMsg(e.message),
  });
  const createAssignment = useMutation({
    mutationFn: () => api.createAssignment({
      classId: Number(assignForm.classId),
      title: assignForm.title,
      description: assignForm.description,
      dueAt: new Date(assignForm.dueAt).toISOString(),
      estimatedHours: Number(assignForm.estimatedHours),
      dependencyAssignmentIds: assignForm.dependencyAssignmentIds.split(',').map(s => Number(s.trim())).filter(Boolean),
    }),
    onSuccess: () => { setMsg('Assignment created. All enrolled students received it and their plans were refreshed.'); setAssignForm({ ...assignForm, title: '', description: '', dueAt: '', estimatedHours: 2, dependencyAssignmentIds: '' }); refresh(); },
    onError: (e: any) => setMsg(e.message),
  });

  const resetPassword = useMutation({
    mutationFn: (memberId: number) => api.resetSchoolMemberPassword(memberId),
    onSuccess: (d) => { setResetResult({ name: d.name, email: d.email, temporaryPassword: d.temporaryPassword }); setMsg(`Temporary password created for ${d.name}. Share it privately.`); refresh(); },
    onError: (e: any) => setMsg(e.message),
  });

  const resolveJoin = useMutation({
    mutationFn: ({ id, action }: { id: number; action: 'approve' | 'reject' }) => api.resolveJoinRequest(id, { action }),
    onSuccess: (_d, v) => { setMsg(v.action === 'approve' ? 'Join request approved. The person can now sign in.' : 'Join request rejected.'); refresh(); },
    onError: (e: any) => setMsg(e.message),
  });

  const deleteAssignment = useMutation({
    mutationFn: (id: number) => api.deleteAssignment(id),
    onSuccess: () => { setMsg('Assignment deleted. Affected student plans were refreshed.'); refresh(); },
    onError: (e: any) => setMsg(e.message),
  });

  const deleteClass = useMutation({
    mutationFn: (id: number) => api.deleteClass(id),
    onSuccess: () => { setMsg('Class and its assignments, tasks and messages were deleted. Student plans were refreshed.'); refresh(); },
    onError: (e: any) => setMsg(e.message),
  });

  if (q.isLoading) return <div className="loading-screen"><div className="spinner" /> Loading…</div>;
  if (q.error || !q.data) return <div className="panel-card">Could not load data.</div>;
  const d = q.data;
  const members: any[] = school.data?.members || [];
  const memberNeedle = memberSearch.trim().toLowerCase();
  const visibleMembers = members.filter((m: any) => !memberNeedle || `${m.name} ${m.email} ${m.role}`.toLowerCase().includes(memberNeedle));
  const outboxMessages: any[] = outbox.data?.messages || [];
  const outboxNeedle = outboxSearch.trim().toLowerCase();
  const outboxStatuses = (['logged', 'sent', 'sending', 'failed'] as const).filter((s) => outboxMessages.some((m: any) => m.status === s));
  const outboxFiltered = outboxMessages.filter((m: any) => {
    const statusOk = outboxStatus === 'all' || m.status === outboxStatus;
    const haystack = `${m.subject} ${m.to_email} ${m.body}`.toLowerCase();
    return statusOk && (!outboxNeedle || haystack.includes(outboxNeedle));
  });
  const outboxShown = outboxFiltered.slice(0, outboxLimit);

  return (
    <>
      <section className="page-intro">
        <div>
          <h1><i className="bi bi-people" /> Classes & assignments</h1>
          <p className="muted">Create classes, enroll students, and post assignments. This is separate from reports so it’s easier to manage.</p>
        </div>
      </section>
      {msg && <div className="notice-box"><span><i className="bi bi-info-circle" /> {msg}</span> <button className="ghost-btn small" onClick={() => setMsg('')}><i className="bi bi-x-lg" /> Dismiss</button></div>}

      {school.data?.school && (
        <section className="panel-card" style={{background:'linear-gradient(135deg, rgba(5,191,219,.08), rgba(10,77,104,.03))'}}>
          <div className="panel-head"><h2><i className="bi bi-building" /> {school.data.school.name}</h2><span className="muted">School workspace</span></div>
          <div className="stats-grid" style={{marginTop:'.5rem'}}>
            <div className="stat-card"><span className="muted small">School code (share for join requests)</span><div style={{display:'flex',gap:'.5rem',alignItems:'center',flexWrap:'wrap'}}><strong>{school.data.school.code}</strong><button className="ghost-btn small" onClick={() => { navigator.clipboard?.writeText(school.data.school.code); setMsg('School code copied.'); }}><i className="bi bi-copy" /> Copy</button></div></div>
            <div className="stat-card"><div className="muted small">Admin contact</div><strong style={{fontSize:'1rem'}}>{school.data.school.contactEmail}</strong></div>
            <div className="stat-card"><div className="muted small">Members</div><strong>{(school.data.members || []).length}</strong></div>
          </div>
          <div className="btn-row" style={{marginTop:'.75rem'}}>
            <button className="ghost-btn small" onClick={() => { const text = `Join ${school.data.school.name} on Learnova: open the app, choose "Join school", enter your details and school code ${school.data.school.code}. The admin will approve your request.`; navigator.clipboard?.writeText(text); setMsg('Join instructions copied.'); }}><i className="bi bi-clipboard" /> Copy join instructions</button>
            <span className="muted small"><i className="bi bi-info-circle" /> Students/teachers use "Join school" on the sign-in page. You approve them here.</span>
          </div>
        </section>
      )}
      <section className="panel-card">
        <div className="panel-head"><h2><i className="bi bi-person-check" /> School join requests</h2><span className="muted">Approve people who asked to join this school.</span></div>
        {(jr.data?.requests || []).length === 0 ? <div className="empty">No join requests.</div> : (
          <div className="list-after">
            {(jr.data?.requests || []).map((r: any) => (
              <div key={r.id} className="list-row">
                <div><strong>{r.name}</strong><div className="muted small">{r.email} · {r.role} · {r.status}</div></div>
                {r.status === 'pending' ? (
                  <div className="btn-row">
                    <button className="primary-btn small" disabled={resolveJoin.isPending} onClick={() => resolveJoin.mutate({ id: r.id, action: 'approve' })}>Approve</button>
                    <button className="ghost-btn small" disabled={resolveJoin.isPending} onClick={() => resolveJoin.mutate({ id: r.id, action: 'reject' })}>Reject</button>
                  </div>
                ) : <span className="muted small">{r.status}</span>}
              </div>
            ))}
          </div>
        )}
        <div className="muted small" style={{marginTop:'.75rem'}}><i className="bi bi-envelope" /> Join requests also create a local email record in Learnova's outbox for the school admin.</div>
      </section>

      <section className="panel-card">
        <div className="panel-head">
          <h2><i className="bi bi-people-fill" /> School members</h2>
          <span className="muted">{members.length} member{members.length === 1 ? '' : 's'} - help someone who forgot their password</span>
        </div>
        <div className="toolbar" style={{ marginBottom: '.75rem' }}>
          <div className="search-field">
            <i className="bi bi-search" />
            <input value={memberSearch} onChange={e => setMemberSearch(e.target.value)} placeholder="Search members by name, email or role..." aria-label="Search school members" />
          </div>
        </div>
        {members.length > 0 && (
          <div className="muted small" style={{ marginBottom: '.55rem' }}>
            {memberNeedle ? `${visibleMembers.length} of ${members.length} members match "${memberSearch.trim()}".` : `All ${members.length} members. Scroll inside the list to browse.`}
          </div>
        )}
        {resetResult && (
          <div className="temp-password-box reveal">
            <div className="temp-password-head">
              <div>
                <strong><i className="bi bi-key" /> Temporary password for {resetResult.name}</strong>
                <div className="muted small">{resetResult.email} - share it privately. Their old sessions were signed out; they can change it on the Account page.</div>
              </div>
              <button className="ghost-btn small" onClick={() => setResetResult(null)}><i className="bi bi-x-lg" /> Hide</button>
            </div>
            <div className="temp-password-row">
              <code>{resetResult.temporaryPassword}</code>
              <button className="ghost-btn small" onClick={() => { navigator.clipboard?.writeText(resetResult.temporaryPassword); setMsg('Temporary password copied.'); }}><i className="bi bi-copy" /> Copy</button>
            </div>
          </div>
        )}
        {members.length === 0 && <div className="empty"><i className="bi bi-people" /> No members yet. Approve a join request to add people.</div>}
        {members.length > 0 && visibleMembers.length === 0 && <div className="empty"><i className="bi bi-search" /> No members match that search.</div>}
        <div className="member-list">
          {visibleMembers.map((m: any) => {
            const initials = String(m.name || '?').split(/\s+/).map((x: string) => x[0]).slice(0, 2).join('').toUpperCase();
            const isSelf = Number(m.id) === Number(user?.id);
            const roleLabel = m.isAdmin || (isSelf && m.role === 'teacher') ? 'Admin' : m.role === 'teacher' ? 'Teacher' : 'Student';
            return (
              <div className="member-row" key={m.id}>
                <span className={`member-avatar role-${m.role}`}>{initials}</span>
                <div className="member-main">
                  <div className="member-name-line">
                    <strong>{m.name}</strong>
                    <span className={`role-chip role-${m.role}`}>{roleLabel}</span>
                  </div>
                  <div className="muted small member-meta">
                    <span><i className="bi bi-envelope" /> {m.email}</span>
                    {m.role === 'student' && <span><i className="bi bi-journal-bookmark" /> {m.classCount || 0} class{m.classCount === 1 ? '' : 'es'}</span>}
                    {m.createdAt && <span><i className="bi bi-calendar3" /> joined {fmtSqlDate(m.createdAt)}</span>}
                  </div>
                </div>
                {isSelf || m.isAdmin ? (
                  <span className="muted small member-you"><i className="bi bi-shield-check" /> {isSelf ? 'You' : 'Admin'}</span>
                ) : (
                  <button
                    className="ghost-btn small"
                    disabled={resetPassword.isPending}
                    onClick={() => { if (confirm(`Reset ${m.name}'s password? Their old sessions will be signed out.`)) resetPassword.mutate(m.id); }}
                  >
                    <i className="bi bi-key" /> Reset password
                  </button>
                )}
              </div>
            );
          })}
        </div>
        <div className="muted small" style={{ marginTop: '.75rem' }}><i className="bi bi-shield-lock" /> Resetting a password ends that person's active sessions and writes a local email record for your outbox.</div>
      </section>

      <section className="panel-card">
        <div className="panel-head">
          <h2><i className="bi bi-envelope-paper" /> Local mail outbox</h2>
          <span className="muted">{outbox.data?.smtpConfigured ? 'SMTP delivery enabled - a copy is still saved locally' : 'Saved on this computer - no internet needed'}</span>
        </div>
        <p className="muted small" style={{marginTop:0}}>
          <i className="bi bi-folder2-open" /> Every join request and approval message is also written as an <code>.eml</code> file in <code>data/outbox</code>.
          {outbox.data?.smtpConfigured ? ' Real email delivery is on, and the local copy stays as the audit trail.' : ' Set SMTP_HOST (and optional SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM) to also deliver real email.'}
        </p>
        <div className="muted small" style={{ marginBottom: '.7rem' }}>
          <i className="bi bi-info-circle" /> What the status means: <strong>logged</strong> = saved on this computer only; <strong>sent</strong> = delivered by your SMTP server; <strong>failed</strong> = the SMTP server refused it, but the copy is still saved here.
        </div>
        {outboxMessages.length > 0 && (
          <div className="btn-row" style={{ marginBottom: '.75rem', alignItems: 'center' }}>
            <button className="ghost-btn small" onClick={() => {
              const rows = [['To','Subject','Status','Sent at','Created at','Error','Body']];
              for (const m of outboxFiltered) rows.push([m.to_email, m.subject, m.status, m.sent_at || '', m.created_at || '', m.error || '', (m.body || '').replace(/\n/g, ' ')]);
              const csv = rows.map(r => r.map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
              const a = document.createElement('a');
              a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
              a.download = 'learnova-outbox.csv';
              a.click();
            }}><i className="bi bi-download" /> Export list (CSV)</button>
            <button className="ghost-btn small" onClick={() => {
              const emails = [...new Set(outboxFiltered.map((m: any) => m.to_email).filter(Boolean))];
              navigator.clipboard?.writeText(emails.join(', '));
              setMsg(`Copied ${emails.length} recipient email${emails.length === 1 ? '' : 's'}.`);
            }}><i className="bi bi-copy" /> Copy visible emails</button>
            <span className="muted small">Exports/copies the messages currently shown by your search/filter.</span>
          </div>
        )}
        {outboxMessages.length > 0 && (
          <div className="btn-row" style={{ marginBottom: '.75rem', flexWrap: 'wrap' }}>
            {(['logged', 'sent', 'sending', 'failed'] as const).map((s) => {
              const count = outboxMessages.filter((m: any) => m.status === s).length;
              if (count === 0) return null;
              return <span key={s} className={`mail-status status-${s}`}>{s} {count}</span>;
            })}
            <span className="muted small">{outboxMessages.length} saved total</span>
          </div>
        )}
        {outboxMessages.length > 0 && (
          <div className="toolbar">
            <div className="search-field">
              <i className="bi bi-search" />
              <input value={outboxSearch} onChange={e => { setOutboxSearch(e.target.value); setOutboxLimit(8); }} placeholder="Search by recipient, subject or message text." aria-label="Search outbox" />
            </div>
            {outboxStatuses.length > 1 && (
              <div className="segmented" role="tablist" aria-label="Filter outbox by status">
                <button className={outboxStatus === 'all' ? 'active' : ''} onClick={() => { setOutboxStatus('all'); setOutboxLimit(8); }}>All ({outboxMessages.length})</button>
                {outboxStatuses.map((s) => (
                  <button key={s} className={outboxStatus === s ? 'active' : ''} onClick={() => { setOutboxStatus(s); setOutboxLimit(8); }}>{s} ({outboxMessages.filter((m: any) => m.status === s).length})</button>
                ))}
              </div>
            )}
          </div>
        )}
        {outboxMessages.length > 0 && (
          <div className="muted small" style={{ marginBottom: '.7rem' }}>
            Showing {outboxShown.length} of {outboxFiltered.length} matching messages{outboxFiltered.length !== outboxMessages.length ? ` (${outboxMessages.length} saved in total)` : ''}
          </div>
        )}
        {outbox.isLoading && <div className="muted small">Loading outbox.</div>}
        {outboxMessages.length === 0 && !outbox.isLoading && <div className="empty"><i className="bi bi-inbox" /> No emails recorded yet.</div>}
        {outboxMessages.length > 0 && outboxFiltered.length === 0 && (
          <div className="empty"><i className="bi bi-search" /> No messages match that search or status. Try a different word or choose All.</div>
        )}
        <div className="mail-list">
          {outboxShown.map((m: any) => (
            <details key={m.id} className="mail-item">
              <summary>
                <span className={`mail-status status-${m.status}`}>{m.status}</span>
                <span className="mail-main">
                  <strong>{m.subject}</strong>
                  <span className="muted small">To {m.to_email} - {fmtSqlDate(m.sent_at || m.created_at)}</span>
                </span>
                <i className="bi bi-chevron-down mail-chevron" />
              </summary>
              <div className="mail-body">
                {m.error && <div className="error-box"><i className="bi bi-exclamation-triangle" /> {m.error}</div>}
                <div className="mail-body-actions">
                  <span className="muted small"><i className="bi bi-envelope" /> Original message saved as an .eml file you can open in any mail app.</span>
                  <div className="btn-row">
                    <button className="ghost-btn small" onClick={() => { navigator.clipboard?.writeText(m.body || ''); setMsg('Message copied.'); }}><i className="bi bi-copy" /> Copy message</button>
                    <a className="ghost-btn small" href={`/api/school/outbox/${m.id}/eml`} download={`learnova-message-${m.id}.eml`}><i className="bi bi-download" /> Download .eml</a>
                  </div>
                </div>
                <pre>{m.body}</pre>
              </div>
            </details>
          ))}
        </div>
        {outboxFiltered.length > outboxLimit && (
          <div style={{ display: 'flex', justifyContent: 'center', marginTop: '.8rem' }}>
            <button className="ghost-btn" onClick={() => setOutboxLimit(v => v + 8)}><i className="bi bi-chevron-down" /> Show 8 more ({outboxFiltered.length - outboxLimit} left)</button>
          </div>
        )}
      </section>

      <section className="panel-card backup-card">
        <div className="backup-row">
          <span className="backup-icon"><i className="bi bi-database-down" /></span>
          <div className="backup-text">
            <h2 style={{ margin: 0 }}>Data backup</h2>
            <p className="muted small" style={{ margin: '.3rem 0 0' }}>
              Download one consistent copy of the whole Learnova database - school profile, members, classes,
              assignments, plans, focus logs, messages and the mail outbox - as a <code>.db</code> file. Save it
              somewhere safe each week. To restore, stop the server and replace <code>data/learnova.db</code> with
              the backup file (and remove any <code>-wal</code>/<code>-shm</code> sidecar files).
            </p>
          </div>
          <a className="primary-btn backup-download" href="/api/school/backup" download="learnova-backup.db">
            <i className="bi bi-download" /> Download backup
          </a>
        </div>
      </section>

      <section className="panel-grid">
        <div className="panel-card">
          <div className="panel-head">
            <h2><i className="bi bi-mortarboard" /> Classes</h2>
            <button className="ghost-btn small" onClick={() => setShowClassForm(value => !value)}>
              <i className={`bi ${showClassForm ? 'bi-x-lg' : 'bi-plus-lg'}`} /> {showClassForm ? 'Close' : 'New class'}
            </button>
          </div>
          {showClassForm && (
            <div className="form-stack reveal">
              <label>Class name<input value={className} onChange={e => setClassName(e.target.value)} placeholder="e.g. Computer Science" /></label>
              <label>Description<input value={classDesc} onChange={e => setClassDesc(e.target.value)} placeholder="Optional short description" /></label>
              <button className="primary-btn" disabled={createClass.isPending || !className.trim()} onClick={() => createClass.mutate()}><i className="bi bi-plus-lg" /> {createClass.isPending ? 'Creating…' : 'Create class'}</button>
            </div>
          )}
          <div className="list-after">
            {d.classes.map((c: any) => (
              <div key={c.id} className="list-row">
                <div><strong>{c.name}</strong><div className="muted small">{c.description || 'No description'}</div></div>
                <div className="inline-form">
                  {enrollFor === c.id ? (
                    <>
                      <input autoFocus placeholder="student@email" value={enrollEmail[c.id] || ''} onChange={e => setEnrollEmail({ ...enrollEmail, [c.id]: e.target.value })} onKeyDown={e => { if (e.key === 'Enter') enroll.mutate({ classId: c.id, email: enrollEmail[c.id] || '' }); }} />
                      <button className="ghost-btn small" onClick={() => enroll.mutate({ classId: c.id, email: enrollEmail[c.id] || '' })}><i className="bi bi-check2" /> Enroll</button>
                      <button className="ghost-btn small" onClick={() => setEnrollFor(null)} aria-label="Cancel enrollment"><i className="bi bi-x-lg" /></button>
                    </>
                  ) : (
                    <button className="ghost-btn small" onClick={() => setEnrollFor(c.id)}><i className="bi bi-person-plus" /> Enroll</button>
                  )}
                  <button
                    type="button"
                    className="icon-btn danger"
                    title={`Delete class ${c.name}`}
                    aria-label={`Delete class ${c.name}`}
                    disabled={deleteClass.isPending}
                    onClick={() => {
                      if (window.confirm(`Delete the class "${c.name}"?\n\nThis permanently removes its assignments, student tasks, submissions, messages and enrolments for every student. This cannot be undone.`)) {
                        deleteClass.mutate(c.id);
                      }
                    }}
                  ><i className="bi bi-trash3" /></button>
                </div>
              </div>
            ))}
            {d.classes.length === 0 && <div className="empty"><i className="bi bi-mortarboard" /> No classes yet. Use “New class” above.</div>}
          </div>
        </div>

        <div className="panel-card">
          <div className="panel-head">
            <h2><i className="bi bi-journal-plus" /> Assignments</h2>
            <button className="ghost-btn small" onClick={() => setShowAssignmentForm(value => !value)}>
              <i className={`bi ${showAssignmentForm ? 'bi-x-lg' : 'bi-plus-lg'}`} /> {showAssignmentForm ? 'Close' : 'Post assignment'}
            </button>
          </div>
          {showAssignmentForm ? (
            <div className="form-stack reveal">
              <label>Class
                <select value={assignForm.classId} onChange={e => setAssignForm({ ...assignForm, classId: Number(e.target.value) })}>
                  <option value={0}>Select class…</option>
                  {d.classes.map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </label>
              <label>Assignment title<input value={assignForm.title} onChange={e => setAssignForm({ ...assignForm, title: e.target.value })} placeholder="e.g. Research report" /></label>
              <label>Instructions / description<textarea value={assignForm.description} onChange={e => setAssignForm({ ...assignForm, description: e.target.value })} placeholder="What should students do?" /></label>
              <div className="two-col">
                <label>Due date & time<input type="datetime-local" value={assignForm.dueAt} onChange={e => setAssignForm({ ...assignForm, dueAt: e.target.value })} /></label>
                <label><span>Estimated effort (hours)<InfoHint tip="The time a typical student needs. It becomes the starting remaining-hours estimate for every enrolled student." /></span><input type="number" min={0.5} step={0.5} value={assignForm.estimatedHours} onChange={e => setAssignForm({ ...assignForm, estimatedHours: Number(e.target.value) })} /></label>
              </div>
              <label><span>Prerequisite assignment IDs (optional)<InfoHint tip="The numeric IDs shown in the table below. A student cannot start this work before those assignments are complete." /></span><input value={assignForm.dependencyAssignmentIds} onChange={e => setAssignForm({ ...assignForm, dependencyAssignmentIds: e.target.value })} placeholder="e.g. 12, 15" /></label>
              <button className="primary-btn" disabled={createAssignment.isPending || !assignForm.classId || !assignForm.title || !assignForm.dueAt} onClick={() => createAssignment.mutate()}><i className="bi bi-send" /> {createAssignment.isPending ? 'Posting…' : 'Post assignment'}</button>
            </div>
          ) : (
            <div className="panel-summary">
              <p className="muted small"><i className="bi bi-info-circle" /> Post work with a due time, an effort estimate and an optional prerequisite. Every enrolled student receives it and their plan updates.</p>
              {d.assignments.length > 0 ? (
                <div className="mini-list">
                  {d.assignments.slice(0, 4).map((a: any) => (
                    <div key={a.id} className="mini-row">
                      <i className="bi bi-journal-text" />
                      <div>
                        <strong>{a.title}</strong>
                        <span className="muted small">{a.class_name} · due {fmtDate(a.due_at)}</span>
                      </div>
                      <span className="muted small">{a.assigned_count} students</span>
                    </div>
                  ))}
                  {d.assignments.length > 4 && <div className="muted small">+{d.assignments.length - 4} more in the table below</div>}
                </div>
              ) : (
                <div className="empty"><i className="bi bi-journal-plus" /> Nothing posted yet. Use “Post assignment”.</div>
              )}
            </div>
          )}
        </div>
      </section>

      <section className="panel-card">
        <div className="panel-head"><h2><i className="bi bi-table" /> Posted assignments</h2></div>
        <div className="table-wrap">
          <table>
            <thead><tr><th>ID</th><th>Assignment</th><th>Class</th><th>Due</th><th>Assigned</th><th>Completed</th><th>Overdue</th><th>Avg progress<InfoHint tip="The mean progress percentage across all students who received this assignment." /></th><th>Actions</th></tr></thead>
            <tbody>
              {d.assignments.map((a: any) => (
                <tr key={a.id}>
                  <td>{a.id}</td>
                  <td><strong>{a.title}</strong><div className="muted small">{a.description || 'No instructions'}</div></td>
                  <td>{a.class_name}</td>
                  <td>{fmtDate(a.due_at)}</td>
                  <td>{a.assigned_count}</td>
                  <td>{a.completed_count}</td>
                  <td>{Number(a.overdue_count) > 0 ? <span className="risk risk-overdue">{a.overdue_count}</span> : '0'}</td>
                  <td>{Math.round(Number(a.avg_progress || 0))}%</td>
                  <td>
                    <button
                      type="button"
                      className="icon-btn danger"
                      title={`Delete assignment ${a.title}`}
                      aria-label={`Delete assignment ${a.title}`}
                      disabled={deleteAssignment.isPending}
                      onClick={() => {
                        if (window.confirm(`Delete the assignment "${a.title}"?\n\nThis removes it from every student's plan, along with their tasks, submissions, grades and focus logs for this assignment. This cannot be undone.`)) {
                          deleteAssignment.mutate(a.id);
                        }
                      }}
                    ><i className="bi bi-trash3" /></button>
                  </td>
                </tr>
              ))}
              {d.assignments.length === 0 && <tr><td colSpan={9} className="muted">No assignments posted yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}