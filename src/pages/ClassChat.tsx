import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../AuthContext';
import { api } from '../api';

function initials(name: string) {
  return name.split(/\s+/).map(part => part[0]).slice(0, 2).join('').toUpperCase();
}

/** SQLite stores UTC without a timezone marker; make that explicit for the browser. */
function parseTime(value: string) {
  return new Date(value.includes('T') ? value : `${value.replace(' ', 'T')}Z`);
}

function formatTime(value: string) {
  return parseTime(value).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

export function ClassChat() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const teacher = user?.role === 'teacher';

  const bootstrap = useQuery<any>({
    queryKey: [teacher ? 'teacher-bootstrap' : 'student-bootstrap'],
    queryFn: () => (teacher ? api.teacherBootstrap() : api.studentBootstrap()),
  });
  const classes: any[] = (bootstrap.data as any)?.classes ?? [];

  const [classId, setClassId] = useState<number | null>(null);
  const activeClass = classId ?? classes[0]?.id ?? null;
  const [draft, setDraft] = useState('');

  const messages = useQuery({
    queryKey: ['class-messages', activeClass],
    queryFn: () => api.classMessages(activeClass!),
    enabled: !!activeClass,
    refetchInterval: 8000,
  });

  const send = useMutation({
    mutationFn: () => api.postClassMessage(activeClass!, draft.trim()),
    onSuccess: () => {
      setDraft('');
      qc.invalidateQueries({ queryKey: ['class-messages', activeClass] });
    },
  });

  const streamRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = streamRef.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [messages.data]);

  const rows: any[] = messages.data?.messages ?? [];
  const canSend = !!activeClass && draft.trim().length > 0 && !send.isPending;

  const submit = () => {
    if (canSend) send.mutate();
  };

  return (
    <>
      <section className="page-intro">
        <div>
          <h1><i className="bi bi-chat-dots" /> Class chat</h1>
          <p className="muted">Ask a question or share a note with everyone in the class.</p>
        </div>
        <div className="btn-row">
          <span className="user-chip"><i className="bi bi-people" /> {classes.length} classes</span>
        </div>
      </section>

      {bootstrap.isLoading && <div className="loading-screen"><div className="spinner" /> Loading classes…</div>}
      {!bootstrap.isLoading && classes.length === 0 && (
        <section className="panel-card"><div className="empty"><i className="bi bi-mortarboard" /> You are not in any class yet.</div></section>
      )}

      {classes.length > 0 && (
        <>
          <div className="chat-classes" role="tablist" aria-label="Choose a class">
            {classes.map((cls: any) => (
              <button
                key={cls.id}
                className={`chat-class ${activeClass === cls.id ? 'active' : ''}`}
                onClick={() => setClassId(cls.id)}
                role="tab"
                aria-selected={activeClass === cls.id}
              >
                <i className="bi bi-book" /> {cls.name}
              </button>
            ))}
          </div>

          <section className="panel-card chat-panel">
            <div className="panel-head">
              <h2><i className="bi bi-chat-square-text" /> {messages.data?.class?.name ?? 'Class stream'}</h2>
              <span className="muted">
                {rows.length} message{rows.length === 1 ? '' : 's'} · updates every few seconds
                <button className="icon-btn" style={{ marginLeft: '.6rem', width: '2rem', height: '2rem' }} onClick={() => messages.refetch()} title="Refresh now" aria-label="Refresh messages">
                  <i className="bi bi-arrow-repeat" />
                </button>
              </span>
            </div>

            <div className="chat-stream" ref={streamRef}>
              {messages.isLoading && <div className="empty"><i className="bi bi-hourglass-split" /> Loading messages…</div>}
              {!messages.isLoading && rows.length === 0 && (
                <div className="empty"><i className="bi bi-chat-dots" /> No messages yet. Say hello or ask your first question.</div>
              )}
              {rows.map((message: any) => {
                const mine = message.user_id === user?.id;
                const isTeacher = message.role === 'teacher';
                return (
                  <div key={message.id} className={`chat-message ${mine ? 'own' : ''}`}>
                    <span className={`chat-avatar ${isTeacher ? 'teacher' : ''}`}>{initials(message.name)}</span>
                    <div className="chat-content">
                      <div className="chat-head">
                        <strong>{message.name}</strong>
                        {isTeacher && <span className="chat-role"><i className="bi bi-easel" /> Teacher</span>}
                        {mine && <span className="chat-role you">You</span>}
                        <span className="chat-time">{formatTime(message.created_at)}</span>
                      </div>
                      <div className="chat-bubble">{message.body}</div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="chat-composer">
              <textarea
                value={draft}
                onChange={e => setDraft(e.target.value.slice(0, 2000))}
                onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submit(); } }}
                placeholder={`Message ${messages.data?.class?.name ?? 'the class'}… (Enter to send, Shift+Enter for a new line)`}
                rows={2}
                aria-label="Message"
              />
              <div className="chat-actions">
                <span className="muted small">{draft.length}/2000</span>
                <button className="primary-btn small" disabled={!canSend} onClick={submit}>
                  <i className="bi bi-send" /> {send.isPending ? 'Sending…' : 'Send'}
                </button>
              </div>
              {send.isError && <div className="error-box">{(send.error as any)?.message ?? 'Could not send the message.'}</div>}
            </div>
          </section>
        </>
      )}
    </>
  );
}
