import { Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './AuthContext';
import { LoginPage } from './pages/LoginPage';
import { AccountPage } from './pages/AccountPage';
import { SettingsPage } from './pages/SettingsPage';
import { ClassChat } from './pages/ClassChat';
import { StudentLayout } from './pages/student/StudentLayout';
import { StudentOverview } from './pages/student/StudentOverview';
import { StudentAssignments } from './pages/student/StudentAssignments';
import { StudentCalendar } from './pages/student/StudentCalendar';
import { StudentAvailability } from './pages/student/StudentAvailability';
import { TeacherLayout } from './pages/teacher/TeacherLayout';
import { TeacherOverview } from './pages/teacher/TeacherOverview';
import { TeacherManage } from './pages/teacher/TeacherManage';
import { TeacherSubmissions } from './pages/teacher/TeacherSubmissions';
import { TeacherEvaluation } from './pages/teacher/TeacherEvaluation';
import { NotFound } from './pages/NotFound';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ScrollToTop } from './components/ScrollToTop';

function Protected({ role, children }: { role: 'student' | 'teacher'; children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="loading-screen"><div className="spinner" /> Loading Learnova…</div>;
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== role) return <Navigate to={user.role === 'student' ? '/student' : '/teacher'} replace />;
  return <>{children}</>;
}

function HomeRedirect() {
  const { user, loading } = useAuth();
  if (loading) return <div className="loading-screen"><div className="spinner" /> Loading Learnova…</div>;
  if (!user) return <Navigate to="/login" replace />;
  return <Navigate to={user.role === 'student' ? '/student' : '/teacher'} replace />;
}

function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<HomeRedirect />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/student" element={<Protected role="student"><StudentLayout /></Protected>}>
        <Route index element={<Navigate to="/student/overview" replace />} />
        <Route path="overview" element={<StudentOverview />} />
        <Route path="assignments" element={<StudentAssignments />} />
        <Route path="calendar" element={<StudentCalendar />} />
        <Route path="chat" element={<ClassChat />} />
        <Route path="availability" element={<StudentAvailability />} />
        <Route path="account" element={<AccountPage />} />
        <Route path="settings" element={<SettingsPage />} />
      </Route>
      <Route path="/teacher" element={<Protected role="teacher"><TeacherLayout /></Protected>}>
        <Route index element={<Navigate to="/teacher/overview" replace />} />
        <Route path="overview" element={<TeacherOverview />} />
        <Route path="manage" element={<TeacherManage />} />
        <Route path="submissions" element={<TeacherSubmissions />} />
        <Route path="chat" element={<ClassChat />} />
        <Route path="evaluation" element={<TeacherEvaluation />} />
        <Route path="account" element={<AccountPage />} />
        <Route path="settings" element={<SettingsPage />} />
      </Route>
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}

export function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <ScrollToTop />
        <AppRoutes />
      </AuthProvider>
    </ErrorBoundary>
  );
}
