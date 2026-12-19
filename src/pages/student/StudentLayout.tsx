import { useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { useAuth } from '../../AuthContext';
import { OnboardingTour, STUDENT_TOUR } from '../../components/OnboardingTour';

export function StudentLayout() {
  const { user, logout } = useAuth();
  const [tourSignal, setTourSignal] = useState(0);
  return (
    <div className="app-shell">
      <header className="topbar">
        <div>
          <div className="brand-inline"><span className="brand-mark small">L</span><span>Learnova</span></div>
          <div className="muted">Student workspace</div>
        </div>
        <div className="topbar-actions">
          <nav className="topnav" data-tour="nav">
            <NavLink to="/student/overview" className={({ isActive }) => isActive ? 'topnav-link active' : 'topnav-link'}>Overview</NavLink>
            <NavLink to="/student/assignments" className={({ isActive }) => isActive ? 'topnav-link active' : 'topnav-link'}>Assignments</NavLink>
            <NavLink to="/student/calendar" className={({ isActive }) => isActive ? 'topnav-link active' : 'topnav-link'}>Calendar</NavLink>
            <NavLink to="/student/availability" className={({ isActive }) => isActive ? 'topnav-link active' : 'topnav-link'}>Availability</NavLink>
          </nav>
          <button className="ghost-btn tour-btn" onClick={() => setTourSignal((value) => value + 1)} title="Replay the guided tour">
            ? Tour
          </button>
          <span className="user-chip">{user?.name}</span>
          <button className="ghost-btn" onClick={logout}>Sign out</button>
        </div>
      </header>
      <main className="dashboard">
        <Outlet />
      </main>
      <OnboardingTour steps={STUDENT_TOUR} storageKey="learnova.tour.student.v1" startSignal={tourSignal} />
    </div>
  );
}
