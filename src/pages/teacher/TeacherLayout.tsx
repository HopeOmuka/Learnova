import { useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { useAuth } from '../../AuthContext';
import { OnboardingTour, TEACHER_TOUR } from '../../components/OnboardingTour';

export function TeacherLayout() {
  const { user, logout } = useAuth();
  const [tourSignal, setTourSignal] = useState(0);
  return (
    <div className="app-shell">
      <header className="topbar">
        <div>
          <div className="brand-inline"><span className="brand-mark small">L</span><span>Learnova</span></div>
          <div className="muted">Teacher workspace</div>
        </div>
        <div className="topbar-actions">
          <nav className="topnav">
            <NavLink to="/teacher/overview" data-tour="teacher-overview" className={({ isActive }) => isActive ? 'topnav-link active' : 'topnav-link'}>Reports</NavLink>
            <NavLink to="/teacher/manage" data-tour="teacher-manage" className={({ isActive }) => isActive ? 'topnav-link active' : 'topnav-link'}>Classes & Assignments</NavLink>
            <NavLink to="/teacher/submissions" data-tour="teacher-submissions" className={({ isActive }) => isActive ? 'topnav-link active' : 'topnav-link'}>Submissions</NavLink>
            <NavLink to="/teacher/evaluation" data-tour="teacher-evaluation" className={({ isActive }) => isActive ? 'topnav-link active' : 'topnav-link'}>Evaluation</NavLink>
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
      <OnboardingTour steps={TEACHER_TOUR} storageKey="learnova.tour.teacher.v1" startSignal={tourSignal} />
    </div>
  );
}
