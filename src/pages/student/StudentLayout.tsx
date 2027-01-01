import { useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../../AuthContext';
import { OnboardingTour, STUDENT_TOUR } from '../../components/OnboardingTour';
import { CommandPalette } from '../../components/CommandPalette';
import { ShortcutsHelp } from '../../components/ShortcutsHelp';
import { BackToTop } from '../../components/BackToTop';
import { useChatUnread } from '../../chat';
import mark from '../../assets/brand/learnova-mark.png';

export function StudentLayout() {
  const { user, logout } = useAuth();
  const unread = useChatUnread();
  const [tourSignal, setTourSignal] = useState(0);
  const location = useLocation();
  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">Skip to main content</a>
      <header className="topbar">
        <div>
          <div className="brand-inline"><img className="brand-logo" src={mark} alt="" /><span>Learnova</span></div>
          <div className="muted">{user?.accountMode === 'personal' ? 'Personal workspace' : 'Student workspace'}{user?.schoolName ? ` · ${user.schoolName}` : ''}</div>
        </div>
        <div className="topbar-actions">
          <nav className="topnav" data-tour="nav">
            <NavLink to="/student/overview" className={({ isActive }) => isActive ? 'topnav-link active' : 'topnav-link'}><i className="bi bi-grid-1x2" /> Overview</NavLink>
            <NavLink to="/student/assignments" className={({ isActive }) => isActive ? 'topnav-link active' : 'topnav-link'}><i className="bi bi-journal-check" /> Assignments</NavLink>
            <NavLink to="/student/calendar" className={({ isActive }) => isActive ? 'topnav-link active' : 'topnav-link'}><i className="bi bi-calendar3" /> Calendar</NavLink>
            {user?.accountMode !== 'personal' && <NavLink to="/student/chat" className={({ isActive }) => isActive ? 'topnav-link active' : 'topnav-link'}><i className="bi bi-chat-dots" /> Chat{unread > 0 && <span className="nav-badge" aria-label={`${unread} unread`}>{unread > 99 ? '99+' : unread}</span>}</NavLink>}
            <NavLink to="/student/availability" className={({ isActive }) => isActive ? 'topnav-link active' : 'topnav-link'}><i className="bi bi-clock" /> Availability</NavLink>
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
      <nav className="mobile-bottom-nav" aria-label="Student navigation">
        <NavLink to="/student/overview" className={({ isActive }) => isActive ? 'active' : ''}><i className="bi bi-grid-1x2" /><span>Overview</span></NavLink>
        <NavLink to="/student/assignments" className={({ isActive }) => isActive ? 'active' : ''}><i className="bi bi-journal-check" /><span>Tasks</span></NavLink>
        <NavLink to="/student/calendar" className={({ isActive }) => isActive ? 'active' : ''}><i className="bi bi-calendar3" /><span>Calendar</span></NavLink>
        {user?.accountMode !== 'personal' && <NavLink to="/student/chat" className={({ isActive }) => isActive ? 'active' : ''}><i className="bi bi-chat-dots" /><span>Chat</span>{unread > 0 && <em className="m-badge">{unread > 99 ? '99+' : unread}</em>}</NavLink>}
        <NavLink to="/student/availability" className={({ isActive }) => isActive ? 'active' : ''}><i className="bi bi-clock" /><span>Time</span></NavLink>
      </nav>
      <OnboardingTour steps={STUDENT_TOUR} storageKey="learnova.tour.student.v1" startSignal={tourSignal} />
      <CommandPalette role="student" accountMode={user?.accountMode} />
      <ShortcutsHelp />
      <BackToTop />
    </div>
  );
}
