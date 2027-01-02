import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api } from '../api';
import { useDialogFocus } from '../hooks/useDialogFocus';

interface PaletteProps {
  role: 'student' | 'teacher';
  accountMode?: string;
}

interface PaletteItem {
  id: string;
  group: string;
  label: string;
  sub?: string;
  icon: string;
  to: string;
  keywords?: string;
}

function shortDate(value?: string | null) {
  if (!value) return '';
  const iso = value.includes('T') || value.endsWith('Z') ? value : `${value.replace(' ', 'T')}Z`;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

/**
 * Global quick switcher (Ctrl/Cmd + K). Searches pages, active assignments/tasks,
 * classes and people using data already cached for the workspace, so it works offline.
 */
export function CommandPalette({ role, accountMode }: PaletteProps) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const dialogRef = useDialogFocus<HTMLDivElement>(open);

  const studentQ = useQuery({ queryKey: ['student-bootstrap'], queryFn: api.studentBootstrap, enabled: role === 'student' && open, staleTime: 60000 });
  const teacherQ = useQuery({ queryKey: ['teacher-bootstrap'], queryFn: api.teacherBootstrap, enabled: role === 'teacher' && open, staleTime: 60000 });

  useEffect(() => {
    const openPalette = () => { setOpen(true); setQ(''); setActive(0); };
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setOpen((value) => { if (!value) { setQ(''); setActive(0); } return !value; });
      } else if (event.key === 'Escape') {
        setOpen(false);
      }
    };
    const onOpenEvent = () => openPalette();
    window.addEventListener('keydown', onKey);
    window.addEventListener('learnova:open-palette', onOpenEvent);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('learnova:open-palette', onOpenEvent);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => inputRef.current?.focus(), 30);
    return () => window.clearTimeout(timer);
  }, [open]);

  useEffect(() => { setActive(0); }, [q, open]);

  const items = useMemo<PaletteItem[]>(() => {
    const list: PaletteItem[] = [];
    if (role === 'student') {
      list.push(
        { id: 'page-overview', group: 'Pages', label: 'Overview', sub: 'Plan, focus timer and coach', icon: 'bi-grid-1x2', to: '/student/overview', keywords: 'home dashboard plan focus timer coach' },
        { id: 'page-assignments', group: 'Pages', label: 'Assignments', sub: 'Update progress, turn in work, add personal tasks', icon: 'bi-journal-check', to: '/student/assignments', keywords: 'tasks homework todo submit' },
        { id: 'page-calendar', group: 'Pages', label: 'Calendar', sub: 'Study sessions, deadlines and .ics export', icon: 'bi-calendar3', to: '/student/calendar', keywords: 'schedule export ics' },
        ...(accountMode !== 'personal' ? [{ id: 'page-chat', group: 'Pages', label: 'Class chat', sub: 'Messages from your classes', icon: 'bi-chat-dots', to: '/student/chat', keywords: 'messages class' }] : []),
        { id: 'page-availability', group: 'Pages', label: 'Availability', sub: 'When you can study', icon: 'bi-clock', to: '/student/availability', keywords: 'time study hours' },
        { id: 'page-account', group: 'Pages', label: 'Account', sub: 'Profile, password and data export', icon: 'bi-person-gear', to: '/student/account', keywords: 'profile password export data' },
        { id: 'page-settings', group: 'Pages', label: 'Settings', sub: 'Theme, motion, background and technical details', icon: 'bi-gear', to: '/student/settings', keywords: 'dark light theme motion' },
      );
      const tasks = studentQ.data?.analysis?.tasks ?? [];
      for (const item of tasks as any[]) {
        if (item.task?.status === 'completed') continue;
        const due = shortDate(item.task?.dueAt);
        const rank = item.rank ? `plan #${item.rank}` : '';
        const risk = item.risk?.label ? `${item.risk.label}` : '';
        list.push({
          id: `task-${item.task.id}`,
          group: 'Assignments',
          label: item.task.title,
          sub: [item.task.courseName, due ? `due ${due}` : '', rank, risk].filter(Boolean).join(' · '),
          icon: 'bi-journal-text',
          to: `/student/assignments?q=${encodeURIComponent(item.task.title)}`,
          keywords: `${item.task.courseName} ${item.task.description ?? ''}`,
        });
      }
    } else {
      list.push(
        { id: 'page-overview', group: 'Pages', label: 'Reports', sub: 'Class overview, completion matrix and workload signals', icon: 'bi-bar-chart-line', to: '/teacher/overview', keywords: 'overview dashboard reports' },
        { id: 'page-manage', group: 'Pages', label: 'Classes & Assignments', sub: 'Classes, join requests, members and mail outbox', icon: 'bi-people', to: '/teacher/manage', keywords: 'manage classes members outbox join' },
        { id: 'page-submissions', group: 'Pages', label: 'Submissions', sub: 'Review, grade and export submissions', icon: 'bi-inbox', to: '/teacher/submissions', keywords: 'review grade feedback csv' },
        { id: 'page-chat', group: 'Pages', label: 'Class chat', sub: 'Messages for your classes', icon: 'bi-chat-dots', to: '/teacher/chat', keywords: 'messages class' },
        { id: 'page-evaluation', group: 'Pages', label: 'Evaluation', sub: 'Engine evaluation and statistics', icon: 'bi-clipboard-data', to: '/teacher/evaluation', keywords: 'research stats benchmark' },
        { id: 'page-account', group: 'Pages', label: 'Account', sub: 'Profile, password and data export', icon: 'bi-person-gear', to: '/teacher/account', keywords: 'profile password export data' },
        { id: 'page-settings', group: 'Pages', label: 'Settings', sub: 'Theme, motion, background and technical details', icon: 'bi-gear', to: '/teacher/settings', keywords: 'dark light theme motion' },
      );
      const classes = teacherQ.data?.classes ?? [];
      for (const c of classes as any[]) {
        list.push({ id: `class-${c.id}`, group: 'Classes', label: c.name, sub: c.description || 'Open in Classes & Assignments', icon: 'bi-journal-bookmark', to: '/teacher/manage', keywords: 'class course' });
      }
      const students = teacherQ.data?.students ?? [];
      for (const s of students as any[]) {
        list.push({ id: `student-${s.id}`, group: 'Students', label: s.name, sub: `${s.email} · open in Submissions`, icon: 'bi-person', to: `/teacher/submissions?q=${encodeURIComponent(s.name)}`, keywords: s.email });
      }
      const assignments = teacherQ.data?.assignments ?? [];
      for (const a of assignments as any[]) {
        list.push({ id: `assignment-${a.id}`, group: 'Assignments', label: a.title, sub: [a.class_name, a.due_at ? `due ${shortDate(a.due_at)}` : ''].filter(Boolean).join(' · '), icon: 'bi-journal-check', to: '/teacher/manage', keywords: `${a.class_name} ${a.description ?? ''}` });
      }
    }
    return list;
  }, [role, accountMode, studentQ.data, teacherQ.data]);

  const results = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!needle) {
      // Landing view: pages first, then a few content shortcuts.
      return [...items.filter((i) => i.group === 'Pages'), ...items.filter((i) => i.group !== 'Pages').slice(0, 6)].slice(0, 14);
    }
    const terms = needle.split(/\s+/).filter(Boolean);
    const matched = items.filter((item) => {
      const haystack = `${item.label} ${item.sub ?? ''} ${item.keywords ?? ''} ${item.group}`.toLowerCase();
      return terms.every((term) => haystack.includes(term));
    });
    const labelStart = (item: PaletteItem) => item.label.toLowerCase().startsWith(needle) ? 0 : 1;
    return matched.sort((a, b) => labelStart(a) - labelStart(b)).slice(0, 30);
  }, [items, q]);

  useEffect(() => {
    if (active >= results.length) setActive(0);
  }, [results, active]);

  if (!open) return null;

  const go = (item?: PaletteItem) => {
    if (!item) return;
    setOpen(false);
    navigate(item.to);
  };

  const onInputKey = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') { event.preventDefault(); setActive((i) => results.length ? (i + 1) % results.length : 0); }
    else if (event.key === 'ArrowUp') { event.preventDefault(); setActive((i) => results.length ? (i - 1 + results.length) % results.length : 0); }
    else if (event.key === 'Enter') { event.preventDefault(); go(results[active]); }
  };

  const busy = (role === 'student' && studentQ.isFetching) || (role === 'teacher' && teacherQ.isFetching);
  let lastGroup = '';
  return (
    <div className="palette-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setOpen(false); }}>
      <div className="palette-dialog" role="dialog" aria-modal="true" aria-label="Search Learnova" ref={dialogRef}>
        <div className="palette-search">
          <i className="bi bi-search" />
          <input
            ref={inputRef}
            value={q}
            onChange={(event) => setQ(event.target.value)}
            onKeyDown={onInputKey}
            placeholder={role === 'student' ? 'Search pages, assignments and tasks...' : 'Search pages, students, classes and assignments...'}
            aria-label="Search everything"
            autoComplete="off"
            spellCheck={false}
          />
          <kbd>Esc</kbd>
        </div>
        <div className="palette-results" role="listbox" aria-label="Search results">
          {results.length === 0 && busy && (
            <div className="palette-empty">
              <span className="spinner" />
              <div><strong>Searching your workspace...</strong><span className="muted small">Loading your saved classes, tasks and people.</span></div>
            </div>
          )}
          {results.length === 0 && !busy && (
            <div className="palette-empty">
              <i className="bi bi-search" />
              <div><strong>No matches for "{q.trim()}"</strong><span className="muted small">Try a page name, assignment title, class or person.</span></div>
            </div>
          )}
          {results.map((item, index) => {
            const header = item.group !== lastGroup ? item.group : '';
            lastGroup = item.group;
            const selected = index === active;
            return (
              <div key={item.id}>
                {header && <div className="palette-group-label">{header}</div>}
                <button
                  type="button"
                  role="option"
                  aria-selected={selected}
                  className={`palette-item ${selected ? 'active' : ''}`}
                  onMouseEnter={() => setActive(index)}
                  onClick={() => go(item)}
                >
                  <span className="palette-item-icon"><i className={`bi ${item.icon}`} /></span>
                  <span className="palette-item-text">
                    <strong>{item.label}</strong>
                    {item.sub && <span className="muted small">{item.sub}</span>}
                  </span>
                  <i className="bi bi-arrow-return-left palette-enter" />
                </button>
              </div>
            );
          })}
        </div>
        <div className="palette-footer">
          <span><kbd>↑</kbd><kbd>↓</kbd> move</span>
          <span><kbd>Enter</kbd> open</span>
          <span><kbd>Esc</kbd> close</span>
          <button
            type="button"
            className="palette-footer-btn"
            onClick={() => { setOpen(false); window.dispatchEvent(new CustomEvent('learnova:open-shortcuts')); }}
          >
            <kbd>?</kbd> Shortcuts
          </button>
          <span className="palette-footer-right"><i className="bi bi-lightning-charge" /> Works offline with your saved data</span>
        </div>
      </div>
    </div>
  );
}
