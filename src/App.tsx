import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './AuthContext';
import { StudentLayout } from './pages/student/StudentLayout';
import { TeacherLayout } from './pages/teacher/TeacherLayout';
import { NotFound } from './pages/NotFound';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ScrollToTop } from './components/ScrollToTop';

// Route-level code splitting: each page is its own hashed chunk, so the first
// load only downloads the shell plus the current page. Heavy pages (charts,
// the focus timer, the outbox manager) are fetched on demand.
const LoginPage = lazy(() => import('./pages/LoginPage').then((m) => ({ default: m.LoginPage })));
const AccountPage = lazy(() => import('./pages/AccountPage').then((m) => ({ default: m.AccountPage })));
const SettingsPage = lazy(() => import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage })));
const ClassChat = lazy(() => import('./pages/ClassChat').then((m) => ({ default: m.ClassChat })));
const StudentOverview = lazy(() => import('./pages/student/StudentOverview').then((m) => ({ default: m.StudentOverview })));
const StudentAssignments = lazy(() => import('./pages/student/StudentAssignments').then((m) => ({ default: m.StudentAssignments })));
const StudentCalendar = lazy(() => import('./pages/student/StudentCalendar').then((m) => ({ default: m.StudentCalendar })));
const StudentAvailability = lazy(() => import('./pages/student/StudentAvailability').then((m) => ({ default: m.StudentAvailability })));
const TeacherOverview = lazy(() => import('./pages/teacher/TeacherOverview').then((m) => ({ default: m.TeacherOverview })));
const TeacherManage = lazy(() => import('./pages/teacher/TeacherManage').then((m) => ({ default: m.TeacherManage })));
const TeacherSubmissions = lazy(() => import('./pages/teacher/TeacherSubmissions').then((m) => ({ default: m.TeacherSubmissions })));
const TeacherEvaluation = lazy(() => import('./pages/teacher/TeacherEvaluation').then((m) => ({ default: m.TeacherEvaluation })));

function PageLoader() {
  return (
    <div className="loading-screen" role="status" aria-live="polite">
      <div className="spinner" /> Loading Learnova…
    </div>
  );
}

function Protected({ role, children }: { role: 'student' | 'teacher'; children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <PageLoader />;
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== role) return <Navigate to={user.role === 'student' ? '/student' : '/teacher'} replace />;
  return <>{children}</>;
}

function HomeRedirect() {
  const { user, loading } = useAuth();
  if (loading) return <PageLoader />;
  if (!user) return <Navigate to="/login" replace />;
  return <Navigate to={user.role === 'student' ? '/student' : '/teacher'} replace />;
}

function AppRoutes() {
  return (
    <Suspense fallback={<PageLoader />}>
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
    </Suspense>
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
