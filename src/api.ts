import type { AnalysisResult, AvailabilitySlot } from '@shared/engine';

export interface FocusDay {
  date: string;
  label: string;
  minutes: number;
  isToday: boolean;
  isFuture: boolean;
}

export interface FocusSummary {
  todayMinutes: number;
  weekMinutes: number;
  totalMinutes: number;
  sessions: number;
  byTask: Record<string, number>;
  daily?: FocusDay[];
  recent: Array<{ id: number; taskId: number | null; title: string; className: string; minutes: number; completedAt: string }>;
}

export interface User {
  id: number;
  name: string;
  email: string;
  role: 'student' | 'teacher';
  accountMode?: 'personal' | 'school';
  schoolId?: number | null;
  schoolName?: string | null;
  approved?: boolean;
  createdAt?: string;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
    credentials: 'include',
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) {
    // A protected call returning 401 means the session expired or the server
    // database was reset. Let AuthContext return the user to sign-in with an
    // explanation, instead of leaving them on a broken page. Auth endpoints
    // (e.g. a wrong password) handle their own 401s inline.
    if (res.status === 401 && typeof window !== 'undefined' && !path.includes('/auth/')) {
      try {
        window.dispatchEvent(new CustomEvent('learnova:unauthorized', { detail: { path } }));
      } catch { /* custom events are optional */ }
    }
    const message = data?.error?.message || data?.error || data?.detail || `Request failed (${res.status})`;
    throw new Error(typeof message === 'string' ? message : JSON.stringify(message));
  }
  return data as T;
}

export const api = {
  me: () => request<{ user: User | null }>('/api/auth/me'),
  setupStatus: () => request<{ hasSchool: boolean; school: { id: number; name: string; code: string } | null; hasUsers: boolean }>('/api/setup/status'),
  setupPersonal: (body: { name: string; email: string; password: string }) => request<{ user: User }>('/api/setup/personal', { method: 'POST', body: JSON.stringify(body) }),
  setupSchool: (body: { schoolName: string; adminName: string; adminEmail: string; password: string }) => request<{ user: User; schoolCode: string }>('/api/setup/school', { method: 'POST', body: JSON.stringify(body) }),
  joinSchool: (body: { name: string; email: string; password: string; role: 'student' | 'teacher'; schoolCode?: string }) => request<{ ok: boolean; pending: boolean; message: string }>('/api/school/join-request', { method: 'POST', body: JSON.stringify(body) }),
  schoolOutbox: () => request<{ messages: any[]; smtpConfigured: boolean }>('/api/school/outbox'),
  schoolJoinRequests: () => request<{ requests: any[]; school?: any }>('/api/school/join-requests'),
  schoolInfo: () => request<{ school: any; members?: any[] }>('/api/school/info'),
  exportMyData: () => request<any>('/api/account/export'),
  resetSchoolMemberPassword: (memberId: number) => request<{ ok: boolean; memberId: number; name: string; email: string; temporaryPassword: string }>(`/api/school/members/${memberId}/reset-password`, { method: 'POST', body: JSON.stringify({}) }),
  resolveJoinRequest: (id: number, body: { action: 'approve' | 'reject'; note?: string }) => request(`/api/school/join-requests/${id}/resolve`, { method: 'POST', body: JSON.stringify(body) }),
  login: (body: { email: string; password: string }) => request<{ user: User }>('/api/auth/login', { method: 'POST', body: JSON.stringify(body) }),
  register: (body: { name: string; email: string; password: string; role: 'student' | 'teacher'; mode?: 'personal' }) =>
    request<{ user: User }>('/api/auth/register', { method: 'POST', body: JSON.stringify(body) }),
  logout: () => request('/api/auth/logout', { method: 'POST' }),
  updateProfile: (body: { name: string; email: string }) =>
    request<{ user: User }>('/api/auth/profile', { method: 'PATCH', body: JSON.stringify(body) }),
  changePassword: (body: { currentPassword: string; newPassword: string }) =>
    request<{ ok: boolean }>('/api/auth/password', { method: 'POST', body: JSON.stringify(body) }),
  studentBootstrap: () => request<{ classes: any[]; availability: AvailabilitySlot[]; analysis: AnalysisResult; history: any[]; taskDetails: any[] }>('/api/student/bootstrap'),
  refreshAnalysis: (trigger: string) => request<{ analysis: AnalysisResult; changes: any }>('/api/student/analysis/refresh', { method: 'POST', body: JSON.stringify({ trigger }) }),
  coach: (question: string) => request<{ answer: string; model: string; source: string; contextUsed?: { tasks: number; bottlenecks?: number } }>('/api/student/coach', { method: 'POST', body: JSON.stringify({ question }) }),
  updateTask: (taskId: number, body: { progress?: number; remainingHours?: number; status?: 'not_started' | 'in_progress' | 'completed' }) =>
    request<{ analysis: AnalysisResult; changes: any }>(`/api/student/tasks/${taskId}`, { method: 'PATCH', body: JSON.stringify(body) }),
  updatePersonalTask: (taskId: number, body: { title?: string; description?: string; dueAt?: string; estimatedHours?: number }) => request<{ ok: boolean; analysis: AnalysisResult; changes: any; task: any }>(`/api/student/personal-tasks/${taskId}`, { method: 'PATCH', body: JSON.stringify(body) }),
  deletePersonalTask: (taskId: number) => request(`/api/student/tasks/${taskId}`, { method: 'DELETE' }),
    submitTask: (taskId: number, body: { submissionText?: string; submissionLink?: string }) =>
    request<{ ok: boolean; analysis: AnalysisResult }>(`/api/student/tasks/${taskId}/submit`, { method: 'POST', body: JSON.stringify(body) }),
  unsubmitTask: (taskId: number) =>
    request<{ ok: boolean; analysis: AnalysisResult }>(`/api/student/tasks/${taskId}/unsubmit`, { method: 'POST' }),
  studentFocus: () => request<FocusSummary>('/api/student/focus'),
  logFocus: (body: { taskId: number; minutes: number; startedAt?: string }) => request<{ ok: boolean; focus: FocusSummary }>('/api/student/focus-sessions', { method: 'POST', body: JSON.stringify(body) }),
  saveAvailability: (slots: AvailabilitySlot[]) =>
    request<{ availability: AvailabilitySlot[]; analysis: AnalysisResult; changes: any }>('/api/student/availability', { method: 'PUT', body: JSON.stringify({ slots }) }),
  teacherBootstrap: () => request<{ classes: any[]; assignments: any[]; students: any[]; enrollments: any[]; studentRisks: any[]; submissions: any[]; report: any }>('/api/teacher/bootstrap'),
  reviewSubmission: (taskId: number, body: { feedback?: string; grade?: string }) =>
    request(`/api/teacher/submissions/${taskId}/review`, { method: 'PATCH', body: JSON.stringify(body) }),
  suggestFeedback: (taskId: number) => request<{ note: string; model: string; source: string }>(`/api/teacher/submissions/${taskId}/suggest-feedback`, { method: 'POST' }),
  createClass: (body: { name: string; description?: string }) => request('/api/teacher/classes', { method: 'POST', body: JSON.stringify(body) }),
  enroll: (classId: number, email: string) => request(`/api/teacher/classes/${classId}/enroll`, { method: 'POST', body: JSON.stringify({ email }) }),
  createAssignment: (body: any) => request('/api/teacher/assignments', { method: 'POST', body: JSON.stringify(body) }),
  deleteAssignment: (id: number) => request(`/api/teacher/assignments/${id}`, { method: 'DELETE' }),
  deleteClass: (id: number) => request(`/api/teacher/classes/${id}`, { method: 'DELETE' }),
  createPersonalTask: (body: { title: string; description?: string; dueAt: string; estimatedHours: number }) => request('/api/student/personal-tasks', { method: 'POST', body: JSON.stringify(body) }),
  studentAnalysis: (studentId: number) => request<{ student: any; analysis: AnalysisResult }>(`/api/teacher/student/${studentId}/analysis`),
  evaluation: () => request('/api/evaluation'),
  deepEvaluation: () => request('/api/evaluation/deep'),
  classMessages: (classId: number) =>
    request<{ class: any; canManage: boolean; lastReadId: number; messages: any[] }>(`/api/classes/${classId}/messages`),
  postClassMessage: (classId: number, body: string, pinned = false) =>
    request<{ message: any }>(`/api/classes/${classId}/messages`, { method: 'POST', body: JSON.stringify({ body, pinned }) }),
  editClassMessage: (messageId: number, body: string) =>
    request<{ message: any }>(`/api/messages/${messageId}`, { method: 'PATCH', body: JSON.stringify({ body }) }),
  pinClassMessage: (messageId: number, pinned: boolean) =>
    request<{ message: any }>(`/api/messages/${messageId}`, { method: 'PATCH', body: JSON.stringify({ pinned }) }),
  deleteClassMessage: (messageId: number) =>
    request<{ ok: boolean }>(`/api/messages/${messageId}`, { method: 'DELETE' }),
  postClassComment: (messageId: number, body: string) =>
    request<{ comment: any }>(`/api/messages/${messageId}/comments`, { method: 'POST', body: JSON.stringify({ body }) }),
  deleteClassComment: (commentId: number) =>
    request<{ ok: boolean }>(`/api/comments/${commentId}`, { method: 'DELETE' }),
  markClassRead: (classId: number, lastMessageId: number) =>
    request<{ ok: boolean; lastReadId: number }>(`/api/classes/${classId}/read`, { method: 'POST', body: JSON.stringify({ lastMessageId }) }),
  chatSummary: () =>
    request<{ classes: any[]; totalUnread: number }>('/api/chat/summary'),
};
