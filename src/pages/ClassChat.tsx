import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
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

function formatWhen(value: string) {
  const date = parseTime(value);
  const now = new Date();
  const clock = date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  if (date.toDateString() === now.toDateString()) return `Today · ${clock}`;
  return date.toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

function formatDue(value: string) {
  return new Date(value).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : 'Something went wrong. Please try again.';
}

/** Open the class with unread news first, then the one with the newest post. */
function mostActiveClassId(classes: any[]): number | null {
  if (!classes.length) return null;
  const sorted = [...classes].sort((a, b) => {
    const unread = Number(b.unread_count || 0) - Number(a.unread_count || 0);
    if (unread !== 0) return unread;
    const at = (cls: any) => (cls.last_message_at ? parseTime(cls.last_message_at).getTime() : 0);
    return at(b) - at(a);
  });
  return sorted[0].id;
}

interface UpcomingItem {
  key: string;
  title: string;
  dueAt: string;
  tag: string;
  tone: 'overdue' | 'open' | 'done';
  to: string;
}

export function ClassChat() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const isTeacher = user?.role === 'teacher';

  // Same query the navigation badge uses, so the two always agree.
  const summary = useQuery({
    queryKey: ['chat-summary', user?.id],
    queryFn: api.chatSummary,
    refetchInterval: 15000,
  });
  const classes: any[] = summary.data?.classes ?? [];

  // Only used for the "Upcoming" panel next to the active class.
  const bootstrap = useQuery<any>({
    queryKey: [isTeacher ? 'teacher-bootstrap' : 'student-bootstrap'],
    queryFn: () => (isTeacher ? api.teacherBootstrap() : api.studentBootstrap()),
  });

  const [classId, setClassId] = useState<number | null>(null);
  // Pick a sensible first class once, then leave the choice alone even after
  // reading clears the unread counts and the summary refetches.
  const pickedRef = useRef<number | null>(null);
  if (pickedRef.current === null && classes.length > 0) pickedRef.current = mostActiveClassId(classes);
  const activeClass = classId ?? pickedRef.current ?? null;
  const activeIndex = Math.max(0, classes.findIndex((cls: any) => cls.id === activeClass));
  const activeInfo = classes.find((cls: any) => cls.id === activeClass) ?? null;

  const [draft, setDraft] = useState('');
  const [pinNew, setPinNew] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [commentFor, setCommentFor] = useState<number | null>(null);
  const [commentDraft, setCommentDraft] = useState('');
  const [actionError, setActionError] = useState('');

  const messages = useQuery({
    queryKey: ['class-messages', activeClass],
    queryFn: () => api.classMessages(activeClass!),
    enabled: !!activeClass,
    refetchInterval: 8000,
  });
  const rows: any[] = messages.data?.messages ?? [];
  const maxMessageId = rows.reduce((max, row) => Math.max(max, Number(row.id)), 0);

  const refreshChat = () => {
    qc.invalidateQueries({ queryKey: ['class-messages'] });
    qc.invalidateQueries({ queryKey: ['chat-summary'] });
  };

  const sendPost = useMutation({
    mutationFn: () => api.postClassMessage(activeClass!, draft.trim(), isTeacher && pinNew),
    onSuccess: () => { setDraft(''); setPinNew(false); setActionError(''); refreshChat(); },
    onError: (e) => setActionError(errorMessage(e)),
  });
  const editPost = useMutation({
    mutationFn: ({ id, body }: { id: number; body: string }) => api.editClassMessage(id, body),
    onSuccess: () => { setEditingId(null); setEditDraft(''); setActionError(''); refreshChat(); },
    onError: (e) => setActionError(errorMessage(e)),
  });
  const pinPost = useMutation({
    mutationFn: ({ id, pinned }: { id: number; pinned: boolean }) => api.pinClassMessage(id, pinned),
    onSuccess: () => { setActionError(''); refreshChat(); },
    onError: (e) => setActionError(errorMessage(e)),
  });
  const deletePost = useMutation({
    mutationFn: (id: number) => api.deleteClassMessage(id),
    onSuccess: () => { setActionError(''); refreshChat(); },
    onError: (e) => setActionError(errorMessage(e)),
  });
  const postComment = useMutation({
    mutationFn: ({ id, body }: { id: number; body: string }) => api.postClassComment(id, body),
    onSuccess: () => { setCommentFor(null); setCommentDraft(''); setActionError(''); refreshChat(); },
    onError: (e) => setActionError(errorMessage(e)),
  });
  const deleteComment = useMutation({
    mutationFn: (id: number) => api.deleteClassComment(id),
    onSuccess: () => { setActionError(''); refreshChat(); },
    onError: (e) => setActionError(errorMessage(e)),
  });

  // Mark the stream as read once it is actually on screen, so the navigation
  // badge only counts messages the student or teacher has not seen yet.
  const markedRef = useRef<Record<number, number>>({});
  const serverLastRead = messages.data?.lastReadId ?? 0;
  useEffect(() => {
    if (!activeClass || maxMessageId <= 0) return;
    if (document.visibilityState !== 'visible') return;
    const known = Math.max(markedRef.current[activeClass] ?? 0, serverLastRead);
    if (maxMessageId <= known) return;
    markedRef.current[activeClass] = maxMessageId;
    api.markClassRead(activeClass, maxMessageId)
      .then(() => qc.invalidateQueries({ queryKey: ['chat-summary'] }))
      .catch(() => { markedRef.current[activeClass] = known; });
  }, [activeClass, maxMessageId, serverLastRead, qc]);

  const upcoming = useMemo<UpcomingItem[]>(() => {
    if (!activeClass || !activeInfo) return [];
    const now = Date.now();
    if (isTeacher) {
      const all = ((bootstrap.data as any)?.assignments ?? []).filter((a: any) => a.class_id === activeClass) as any[];
      const future = all.filter((a) => new Date(a.due_at).getTime() >= now - 12 * 3600000);
      const pool = (future.length ? future : all)
        .slice()
        .sort((a, b) => new Date(a.due_at).getTime() - new Date(b.due_at).getTime())
        .slice(0, 4);
      return pool.map((a) => {
        const due = new Date(a.due_at).getTime();
        const done = Number(a.assigned_count) > 0 && Number(a.completed_count) >= Number(a.assigned_count);
        return {
          key: `a-${a.id}`,
          title: a.title,
          dueAt: a.due_at,
          tag: `${a.completed_count}/${a.assigned_count} done`,
          tone: done ? 'done' : due < now ? 'overdue' : 'open',
          to: '/teacher/manage',
        };
      });
    }
    const tasks = ((bootstrap.data as any)?.taskDetails ?? []).filter((t: any) => t.class_name === activeInfo.name) as any[];
    return tasks
      .filter((t) => !t.submitted_at)
      .sort((a, b) => new Date(a.due_at).getTime() - new Date(b.due_at).getTime())
      .slice(0, 4)
      .map((t) => {
        const due = new Date(t.due_at).getTime();
        const progress = Math.round(Number(t.progress || 0));
        const overdue = due < now;
        return {
          key: `t-${t.task_id}`,
          title: t.title,
          dueAt: t.due_at,
          tag: overdue ? 'Overdue' : progress >= 100 ? 'Ready to turn in' : `${progress}% done`,
          tone: overdue ? 'overdue' : 'open',
          to: '/student/assignments',
        };
      });
  }, [activeClass, activeInfo, isTeacher, bootstrap.data]);

  const selectClass = (id: number) => {
    setClassId(id);
    setEditingId(null);
    setEditDraft('');
    setCommentFor(null);
    setCommentDraft('');
    setActionError('');
    setPinNew(false);
  };

  const canSend = !!activeClass && draft.trim().length > 0 && !sendPost.isPending;
  const submitPost = () => { if (canSend) sendPost.mutate(); };

  const startEdit = (message: any) => {
    setEditingId(message.id);
    setEditDraft(message.body);
    setActionError('');
  };
  const cancelEdit = () => { setEditingId(null); setEditDraft(''); };
  const saveEdit = (id: number) => {
    const body = editDraft.trim();
    if (body) editPost.mutate({ id, body });
  };
  const askDeletePost = (message: any) => {
    const what = message.comments?.length ? 'This post and all of its comments' : 'This post';
    if (window.confirm(`${what} will be deleted. Continue?`)) deletePost.mutate(message.id);
  };
  const startComment = (id: number) => { setCommentFor(id); setCommentDraft(''); setActionError(''); };
  const closeComment = () => { setCommentFor(null); setCommentDraft(''); };
  const submitComment = (id: number) => {
    const body = commentDraft.trim();
    if (body) postComment.mutate({ id, body });
  };

  const header = (
    <section className="page-intro">
      <div>
        <h1><i className="bi bi-chat-dots" /> Class chat</h1>
        <p className="muted">Announcements, questions and replies for each of your classes — like a classroom wall.</p>
      </div>
      <div className="btn-row">
        <span className="user-chip"><i className="bi bi-collection" /> {classes.length} class{classes.length === 1 ? '' : 'es'}</span>
        {(summary.data?.totalUnread ?? 0) > 0 && (
          <span className="user-chip unread-chip"><i className="bi bi-bell" /> {summary.data!.totalUnread} unread</span>
        )}
      </div>
    </section>
  );

  if (summary.isLoading) {
    return (
      <>
        {header}
        <section className="panel-card"><div className="empty"><span className="spinner" /> Loading classes…</div></section>
      </>
    );
  }

  if (summary.isError) {
    return (
      <>
        {header}
        <section className="panel-card">
          <div className="empty">
            <i className="bi bi-exclamation-triangle" /> Could not load your classes.
            <button className="ghost-btn small" onClick={() => summary.refetch()}>Try again</button>
          </div>
        </section>
      </>
    );
  }

  if (classes.length === 0) {
    return (
      <>
        {header}
        <section className="panel-card">
          <div className="empty">
            <i className="bi bi-mortarboard" /> {isTeacher ? 'You have not created a class yet. Add one from Classes & Assignments.' : 'You are not enrolled in any class yet. Ask your teacher to add you.'}
          </div>
        </section>
      </>
    );
  }

  const canManage = !!messages.data?.canManage;

  return (
    <>
      {header}

      <div className="stream-layout">
        <aside className="panel-card stream-classes" aria-label="Your classes">
          <div className="panel-head">
            <h2><i className="bi bi-collection" /> Classes</h2>
            <span className="muted small">{classes.length}</span>
          </div>
          <div className="class-card-list" role="tablist" aria-label="Choose a class">
            {classes.map((cls: any, index: number) => (
              <button
                key={cls.id}
                role="tab"
                aria-selected={activeClass === cls.id}
                className={`class-card tone-${index % 6} ${activeClass === cls.id ? 'active' : ''}`}
                onClick={() => selectClass(cls.id)}
              >
                <span className="class-card-band"><i className="bi bi-mortarboard" /></span>
                <span className="class-card-body">
                  <strong>{cls.name}</strong>
                  <span className="muted small">{isTeacher ? `${cls.student_count} students` : `${cls.teacher_name} · ${cls.student_count} students`}</span>
                  {cls.last_message && <span className="class-card-last">{cls.last_message}</span>}
                </span>
                {Number(cls.unread_count) > 0 && (
                  <span className="unread-pill" aria-label={`${cls.unread_count} unread`}>{cls.unread_count}</span>
                )}
              </button>
            ))}
          </div>
        </aside>

        <div className="stream-main">
          <section className={`stream-banner tone-${activeIndex % 6}`}>
            <div className="stream-banner-main">
              <span className="stream-banner-icon"><i className="bi bi-mortarboard" /></span>
              <div>
                <h2>{activeInfo?.name ?? messages.data?.class?.name ?? 'Class stream'}</h2>
                <p>{activeInfo?.description || 'No description yet.'}</p>
                <div className="stream-banner-meta">
                  <span><i className="bi bi-person-badge" /> {activeInfo?.teacher_name ?? messages.data?.class?.teacher_name}</span>
                  <span><i className="bi bi-people" /> {activeInfo?.student_count ?? messages.data?.class?.student_count} students</span>
                </div>
              </div>
            </div>
          </section>

          <section className="panel-card stream-composer">
            <div className="composer-row">
              <span className={`chat-avatar ${isTeacher ? 'teacher' : ''}`}>{initials(user?.name ?? 'You')}</span>
              <textarea
                value={draft}
                onChange={(e) => setDraft(e.target.value.slice(0, 2000))}
                onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submitPost(); } }}
                placeholder={isTeacher
                  ? `Announce something to ${activeInfo?.name ?? 'your class'}…`
                  : `Ask a question or share a note with ${activeInfo?.name ?? 'your class'}…`}
                rows={2}
                aria-label="Write a post"
              />
            </div>
            <div className="composer-actions">
              {canManage ? (
                <button
                  type="button"
                  className={`pin-toggle ${pinNew ? 'on' : ''}`}
                  onClick={() => setPinNew((value) => !value)}
                  aria-pressed={pinNew}
                  title="Enter to post · Shift+Enter for a new line"
                >
                  <i className={`bi ${pinNew ? 'bi-pin-fill' : 'bi-pin-angle'}`} /> {pinNew ? 'Will be pinned' : 'Pin announcement'}
                </button>
              ) : (
                <span className="muted small"><i className="bi bi-keyboard" /> Enter to post · Shift+Enter for a new line</span>
              )}
              <div className="composer-right">
                <span className="muted small">{draft.length}/2000</span>
                <button className="primary-btn small" disabled={!canSend} onClick={submitPost}>
                  <i className="bi bi-send" /> {sendPost.isPending ? 'Posting…' : canManage ? 'Post' : 'Send'}
                </button>
              </div>
            </div>
          </section>

          {actionError && (
            <div className="error-box stream-error">
              <span><i className="bi bi-exclamation-circle" /> {actionError}</span>
              <button className="ghost-btn small" onClick={() => setActionError('')}><i className="bi bi-x-lg" /> Dismiss</button>
            </div>
          )}

          <div className="stream-posts">
            {messages.isLoading && (
              <section className="panel-card"><div className="empty"><span className="spinner" /> Loading the stream…</div></section>
            )}
            {messages.isError && !messages.isLoading && (
              <section className="panel-card">
                <div className="empty">
                  <i className="bi bi-exclamation-triangle" /> Could not load the messages.
                  <button className="ghost-btn small" onClick={() => messages.refetch()}>Try again</button>
                </div>
              </section>
            )}
            {!messages.isLoading && !messages.isError && rows.length === 0 && (
              <section className="panel-card">
                <div className="empty">
                  <i className="bi bi-chat-square-dots" /> No posts yet. {canManage ? 'Start with a welcome announcement.' : 'Ask the first question or say hello.'}
                </div>
              </section>
            )}

            {!messages.isLoading && rows.map((message: any) => {
              const mine = message.user_id === user?.id;
              const fromTeacher = message.role === 'teacher';
              const canPin = canManage;
              const canEdit = mine;
              const canDelete = mine || canManage;
              const comments: any[] = message.comments ?? [];
              const isEditing = editingId === message.id;

              return (
                <article key={message.id} className={`panel-card stream-post ${message.pinned ? 'pinned' : ''} ${mine ? 'own' : ''}`}>
                  <header className="post-head">
                    <span className={`chat-avatar ${fromTeacher ? 'teacher' : ''}`}>{initials(message.name)}</span>
                    <div className="post-byline">
                      <div className="post-name">
                        <strong>{message.name}</strong>
                        {fromTeacher && <span className="chat-role"><i className="bi bi-easel" /> Teacher</span>}
                        {mine && <span className="chat-role you">You</span>}
                        {message.pinned && <span className="pin-badge"><i className="bi bi-pin-fill" /> Pinned</span>}
                      </div>
                      <span className="post-time">{formatWhen(message.created_at)}{message.edited_at ? ' · edited' : ''}</span>
                    </div>
                    <div className="post-actions">
                      {canPin && (
                        <button
                          className="icon-btn sm"
                          onClick={() => pinPost.mutate({ id: message.id, pinned: !message.pinned })}
                          title={message.pinned ? 'Unpin this post' : 'Pin this post to the top'}
                          aria-label={message.pinned ? 'Unpin post' : 'Pin post'}
                          aria-pressed={!!message.pinned}
                        >
                          <i className={`bi ${message.pinned ? 'bi-pin-fill' : 'bi-pin-angle'}`} />
                        </button>
                      )}
                      {canEdit && !isEditing && (
                        <button className="icon-btn sm" onClick={() => startEdit(message)} title="Edit your post" aria-label="Edit post">
                          <i className="bi bi-pencil" />
                        </button>
                      )}
                      {canDelete && (
                        <button className="icon-btn sm danger" onClick={() => askDeletePost(message)} title="Delete post" aria-label="Delete post">
                          <i className="bi bi-trash3" />
                        </button>
                      )}
                    </div>
                  </header>

                  {isEditing ? (
                    <div className="post-edit">
                      <textarea
                        autoFocus
                        value={editDraft}
                        onChange={(e) => setEditDraft(e.target.value.slice(0, 2000))}
                        rows={3}
                        aria-label="Edit post text"
                      />
                      <div className="post-edit-actions">
                        <span className="muted small">{editDraft.length}/2000</span>
                        <button className="ghost-btn small" onClick={cancelEdit}>Cancel</button>
                        <button className="primary-btn small" disabled={!editDraft.trim() || editPost.isPending} onClick={() => saveEdit(message.id)}>
                          <i className="bi bi-check2" /> {editPost.isPending ? 'Saving…' : 'Save changes'}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="post-body">{message.body}</div>
                  )}

                  {(comments.length > 0 || commentFor === message.id) && (
                    <div className="post-comments">
                      {comments.map((reply: any) => {
                        const replyMine = reply.user_id === user?.id;
                        const canDeleteReply = replyMine || canManage;
                        return (
                          <div key={reply.id} className="post-comment">
                            <span className={`comment-avatar ${reply.role === 'teacher' ? 'teacher' : ''}`}>{initials(reply.name)}</span>
                            <div className="comment-main">
                              <div className="comment-head">
                                <strong>{reply.name}</strong>
                                {reply.role === 'teacher' && <span className="chat-role"><i className="bi bi-easel" /> Teacher</span>}
                                {replyMine && <span className="chat-role you">You</span>}
                                <span className="post-time">{formatWhen(reply.created_at)}</span>
                                {canDeleteReply && (
                                  <button
                                    className="comment-delete"
                                    onClick={() => deleteComment.mutate(reply.id)}
                                    title="Delete comment"
                                    aria-label="Delete comment"
                                  >
                                    <i className="bi bi-x-lg" />
                                  </button>
                                )}
                              </div>
                              <div className="comment-body">{reply.body}</div>
                            </div>
                          </div>
                        );
                      })}

                      {commentFor === message.id && (
                        <div className="comment-form">
                          <textarea
                            autoFocus
                            rows={1}
                            value={commentDraft}
                            onChange={(e) => setCommentDraft(e.target.value.slice(0, 1000))}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submitComment(message.id); }
                              if (e.key === 'Escape') closeComment();
                            }}
                            placeholder="Write a comment…"
                            aria-label="Write a comment"
                          />
                          <div className="comment-form-actions">
                            <button className="ghost-btn small" onClick={closeComment}>Cancel</button>
                            <button
                              className="primary-btn small"
                              disabled={!commentDraft.trim() || postComment.isPending}
                              onClick={() => submitComment(message.id)}
                            >
                              <i className="bi bi-send" /> {postComment.isPending ? 'Replying…' : 'Reply'}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {commentFor !== message.id && (
                    <div className="post-footer">
                      <button className="post-comment-btn" onClick={() => startComment(message.id)}>
                        <i className="bi bi-chat" /> {comments.length > 0 ? 'Add a comment' : 'Comment'}
                      </button>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </div>

        <aside className="stream-side">
          <section className="panel-card side-card">
            <div className="panel-head">
              <h2><i className="bi bi-calendar-event" /> Upcoming</h2>
            </div>
            {upcoming.length === 0 ? (
              <div className="empty side-empty">
                <i className="bi bi-check2-circle" /> {isTeacher ? 'No assignments for this class yet.' : 'Nothing pending in this class.'}
              </div>
            ) : (
              <ul className="upcoming-list">
                {upcoming.map((item) => (
                  <li key={item.key} className={`upcoming-item ${item.tone}`}>
                    <Link to={item.to} className="upcoming-link">
                      <span className="upcoming-icon">
                        <i className={`bi ${item.tone === 'overdue' ? 'bi-exclamation-circle' : item.tone === 'done' ? 'bi-check2-circle' : 'bi-journal-text'}`} />
                      </span>
                      <span className="upcoming-main">
                        <strong>{item.title}</strong>
                        <span className="muted small">Due {formatDue(item.dueAt)}</span>
                      </span>
                      <span className={`upcoming-tag ${item.tone}`}>{item.tag}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            <Link to={isTeacher ? '/teacher/manage' : '/student/assignments'} className="side-link">
              Open assignments <i className="bi bi-arrow-right" />
            </Link>
          </section>

          <section className="panel-card side-card">
            <div className="panel-head">
              <h2><i className="bi bi-info-circle" /> How the stream works</h2>
            </div>
            <ul className="stream-rules">
              <li><i className="bi bi-people" /> Everyone in the class can read posts and comments.</li>
              <li><i className="bi bi-pin-angle" /> The class teacher can pin announcements to the top.</li>
              <li><i className="bi bi-pencil" /> You can edit or delete your own posts and comments.</li>
              <li><i className="bi bi-shield-check" /> Be respectful: the teacher can remove anything unsuitable.</li>
            </ul>
          </section>
        </aside>
      </div>
    </>
  );
}
