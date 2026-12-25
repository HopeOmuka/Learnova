import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import { db } from './db.js';

const SESSION_DAYS = 14;

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  role: 'student' | 'teacher';
  accountMode: 'personal' | 'school';
  schoolId: number | null;
  schoolName: string | null;
  approved: boolean;
  createdAt?: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt:${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [scheme, salt, hash] = stored.split(':');
  if (scheme !== 'scrypt' || !salt || !hash) return false;
  const actual = Buffer.from(hash, 'hex');
  const candidate = crypto.scryptSync(password, salt, 64);
  if (actual.length !== candidate.length) return false;
  return crypto.timingSafeEqual(actual, candidate);
}

export function createSession(userId: number): string {
  // Opportunistic cleanup keeps the session table small without a cron job.
  db.prepare("DELETE FROM sessions WHERE expires_at < datetime('now')").run();
  const id = crypto.randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000).toISOString();
  db.prepare('INSERT INTO sessions (id, user_id, expires_at) VALUES (?, ?, ?)').run(id, userId, expiresAt);
  return id;
}

export function clearSession(sessionId: string | undefined) {
  if (!sessionId) return;
  db.prepare('DELETE FROM sessions WHERE id = ?').run(sessionId);
}

export function getSessionUser(sessionId: string | undefined): AuthUser | null {
  if (!sessionId) return null;
  const row = db.prepare(`
    SELECT u.id, u.name, u.email, u.role, u.created_at, u.account_mode, u.school_id, u.approved,
           sc.name as school_name, s.expires_at
    FROM sessions s
    JOIN users u ON u.id = s.user_id
    LEFT JOIN schools sc ON sc.id = u.school_id
    WHERE s.id = ?
  `).get(sessionId) as any;
  if (!row) return null;
  if (new Date(row.expires_at).getTime() < Date.now()) {
    clearSession(sessionId);
    return null;
  }
  return {
    id: row.id, name: row.name, email: row.email, role: row.role,
    accountMode: (row.account_mode === 'personal' ? 'personal' : 'school'),
    schoolId: row.school_id == null ? null : Number(row.school_id),
    schoolName: row.school_name ?? null,
    approved: Number(row.approved) === 1,
    createdAt: row.created_at,
  };
}

export function setSessionCookie(res: Response, sessionId: string) {
  res.cookie('learnova_session', sessionId, {
    httpOnly: true,
    sameSite: 'lax',
    secure: false,
    maxAge: SESSION_DAYS * 24 * 60 * 60 * 1000,
    path: '/',
  });
}

export function attachUser(req: Request, _res: Response, next: NextFunction) {
  const sessionId = req.cookies?.learnova_session;
  const user = getSessionUser(sessionId);
  if (user) req.user = user;
  next();
}

export function requireAuth(req: Request, res: Response, next: NextFunction) {
  if (!req.user) return res.status(401).json({ error: 'Authentication required' });
  next();
}

export function requireRole(role: 'student' | 'teacher') {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) return res.status(401).json({ error: 'Authentication required' });
    if (req.user.role !== role) return res.status(403).json({ error: `${role} role required` });
    next();
  };
}
