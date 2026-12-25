import type { AnalysisResult, AvailabilitySlot } from '@shared/engine';

export interface User {
  id: number;
  name: string;
  email: string;
  role: 'student' | 'teacher';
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
    const message = data?.error?.message || data?.error || data?.detail || `Request failed (${res.status})`;
    throw new Error(typeof message === 'string' ? message : JSON.stringify(message));
  }
  return data as T;
}

export const api = {
  me: () => request<{ user: User | null }>('/api/auth/me'),
  login: (body: { email: string; password: string }) => request<{ user: User }>('/api/auth/login', { method: 'POST', body: JSON.stringify(body) }),
  register: (body: { name: string; email: string; password: string; role: 'student' | 'teacher' }) =>
    request<{ user: User }>('/api/auth/register', { method: 'POST', body: JSON.stringify(body) }),
  logout: () => request('/api/auth/logout', { method: 'POST' }),
  updateProfile: (body: { name: string; email: string }) =>
    request<{ user: User }>('/api/auth/profile', { method: 'PATCH', body: JSON.stringify(body) }),
  changePassword: (body: { currentPassword: string; newPassword: string }) =>
    request<{ ok: boolean }>('/api/auth/password', { method: 'POST', body: JSON.stringify(body) }),
  studentBootstrap: () => request<{ classes: any[]; availability: AvailabilitySlot[]; analysis: AnalysisResult; history: any[]; taskDetails: any[] }>('/api/student/bootstrap'),
  refreshAnalysis: (trigger: string) => request<{ analysis: AnalysisResult; changes: any }>('/api/student/analysis/refresh', { method: 'POST', body: JSON.stringify({ trigger }) }),
  updateTask: (taskId: number, body: { progress?: number; remainingHours?: number; status?: 'not_started' | 'in_progress' | 'completed' }) =>
    request<{ analysis: AnalysisResult; changes: any }>(`/api/student/tasks/${taskId}`, { method: 'PATCH', body: JSON.stringify(body) }),
  submitTask: (taskId: number, body: { submissionText?: string; submissionLink?: string }) =>
    request<{ ok: boolean; analysis: AnalysisResult }>(`/api/student/tasks/${taskId}/submit`, { method: 'POST', body: JSON.stringify(body) }),
  unsubmitTask: (taskId: number) =>
    request<{ ok: boolean; analysis: AnalysisResult }>(`/api/student/tasks/${taskId}/unsubmit`, { method: 'POST' }),
  saveAvailability: (slots: AvailabilitySlot[]) =>
    request<{ availability: AvailabilitySlot[]; analysis: AnalysisResult; changes: any }>('/api/student/availability', { method: 'PUT', body: JSON.stringify({ slots }) }),
  teacherBootstrap: () => request<{ classes: any[]; assignments: any[]; students: any[]; enrollments: any[]; studentRisks: any[]; submissions: any[]; report: any }>('/api/teacher/bootstrap'),
  reviewSubmission: (taskId: number, body: { feedback?: string; grade?: string }) =>
    request(`/api/teacher/submissions/${taskId}/review`, { method: 'PATCH', body: JSON.stringify(body) }),
  createClass: (body: { name: string; description?: string }) => request('/api/teacher/classes', { method: 'POST', body: JSON.stringify(body) }),
  enroll: (classId: number, email: string) => request(`/api/teacher/classes/${classId}/enroll`, { method: 'POST', body: JSON.stringify({ email }) }),
  createAssignment: (body: any) => request('/api/teacher/assignments', { method: 'POST', body: JSON.stringify(body) }),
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
