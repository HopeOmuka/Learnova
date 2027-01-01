import { useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '../../AuthContext';
import { OnboardingTour, TEACHER_TOUR } from '../../components/OnboardingTour';
import { CommandPalette } from '../../components/CommandPalette';
import { ShortcutsHelp } from '../../components/ShortcutsHelp';
import { BackToTop } from '../../components/BackToTop';
import { useChatUnread } from '../../chat';
import { api } from '../../api';
import mark from '../../assets/brand/learnova-mark.png';

export function TeacherLayout() {
  const { user, logout } = useAuth();
  const unread = useChatUnread();
  const [tourSignal, setTourSignal] = useState(0);
  const location = useLocation();
  const jr = useQuery({ queryKey: ['school-join-requests'], queryFn: api.schoolJoinRequests, staleTime: 30000 });
  const pendingJoins = (jr.data?.requests || []).filter((r: any) => r.status === 'pending').length;
  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">Skip to main content</a>
      <header className="topbar">
        <div>
          <div className="brand-inline"><img className="brand-logo" src={mark} alt="" /><span>Learnova</span></div>
          <div className="muted">School workspace{user?.schoolName ? ` · ${user.schoolName}` : ''}</div>
        </div>
        <div className="topbar-actions">
          <nav className="topnav">
            <NavLink to="/teacher/overview" data-tour="teacher-overview" className={({ isActive }) => isActive ? 'topnav-link active' : 'topnav-link'}><i className="bi bi-bar-chart-line" /> Reports</NavLink>
            <NavLink to="/teacher/manage" data-tour="teacher-manage" className={({ isActive }) => isActive ? 'topnav-link active' : 'topnav-link'}><i className="bi bi-people" /> Classes & Assignments{pendingJoins > 0 && <span className="nav-badge" aria-label={`${pendingJoins} pending join requests`}>{pendingJoins}</span>}</NavLink>
            <NavLink to="/teacher/submissions" data-tour="teacher-submissions" className={({ isActive }) => isActive ? 'topnav-link active' : 'topnav-link'}><i className="bi bi-inbox" /> Submissions</NavLink>
            <NavLink to="/teacher/chat" className={({ isActive }) => isActive ? 'topnav-link active' : 'topnav-link'}><i className="bi bi-chat-dots" /> Class chat{unread > 0 && <span className="nav-badge" aria-label={`${unread} unread`}>{unread > 99 ? '99+' : unread}</span>}</NavLink>
            <NavLink to="/teacher/evaluation" data-tour="teacher-evaluation" className={({ isActive }) => isActive ? 'topnav-link active' : 'topnav-link'}><i className="bi bi-clipboard-data" /> Evaluation</NavLink>
          </nav>
          <button type="button" className="icon-btn palette-trigger" onClick={() => window.dispatchEvent(new CustomEvent('learnova:open-palette'))} title="Search (Ctrl+K)" aria-label="Search (Ctrl+K)"><i className="bi bi-search" /></button>
          <Link to={`/${user?.role}/settings`} className="icon-btn" title="Settings" aria-label="Settings"><i className="bi bi-gear" /></Link>
          <button className="ghost-btn tour-btn" onClick={() => setTourSignal((value) => value + 1)} title="Replay the guided tour">
            <i className="bi bi-question-circle" /><span className="tour-label"> Tour</span>
          </button>
          <span className="user-chip"><Link to={`/${user?.role}/account`} className="user-chip-link"><i className="bi bi-person-circle" /> {user?.name}</Link></span>
          <button className="ghost-btn signout-btn" onClick={logout} aria-label="Sign out" title="Sign out"><i className="bi bi-box-arrow-right" /><span className="signout-label"> Sign out</span></button>
        </div>
      </header>
      <main key={location.pathname} id="main-content" tabIndex={-1} className="dashboard page-enter">
        <Outlet />
      </main>
      <nav className="mobile-bottom-nav" aria-label="Teacher navigation">
        <NavLink to="/teacher/overview" className={({ isActive }) => isActive ? 'active' : ''}><i className="bi bi-bar-chart-line" /><span>Reports</span></NavLink>
        <NavLink to="/teacher/manage" className={({ isActive }) => isActive ? 'active' : ''}><i className="bi bi-people" /><span>Classes</span>{pendingJoins > 0 && <em className="m-badge">{pendingJoins}</em>}</NavLink>
        <NavLink to="/teacher/submissions" className={({ isActive }) => isActive ? 'active' : ''}><i className="bi bi-inbox" /><span>Inbox</span></NavLink>
        <NavLink to="/teacher/chat" className={({ isActive }) => isActive ? 'active' : ''}><i className="bi bi-chat-dots" /><span>Chat</span>{unread > 0 && <em className="m-badge">{unread > 99 ? '99+' : unread}</em>}</NavLink>
        <NavLink to="/teacher/evaluation" className={({ isActive }) => isActive ? 'active' : ''}><i className="bi bi-clipboard-data" /><span>Eval</span></NavLink>
      </nav>
      <OnboardingTour steps={TEACHER_TOUR} storageKey="learnova.tour.teacher.v1" startSignal={tourSignal} />
      <CommandPalette role="teacher" accountMode={user?.accountMode} />
      <ShortcutsHelp />
      <BackToTop />
    </div>
  );
}
