import React, { createContext, useContext, useEffect, useState } from 'react';
import { api, type User } from './api';

interface AuthState {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<User>;
  register: (name: string, email: string, password: string, role: 'student' | 'teacher') => Promise<User>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
}

const Ctx = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = async () => {
    try {
      const res = await api.me();
      setUser(res.user);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { refresh(); }, []);

  // React to expired/invalid sessions reported by the API client.
  useEffect(() => {
    const onUnauthorized = () => {
      try {
        sessionStorage.setItem(
          'learnova.authNotice',
          'Your session has expired or the local server was restarted. Please sign in again.',
        );
      } catch { /* storage may be unavailable */ }
      setUser(null);
      setLoading(false);
    };
    window.addEventListener('learnova:unauthorized', onUnauthorized);
    return () => window.removeEventListener('learnova:unauthorized', onUnauthorized);
  }, []);

  const login = async (email: string, password: string) => {
    const res = await api.login({ email, password });
    setUser(res.user);
    return res.user;
  };

  const register = async (name: string, email: string, password: string, role: 'student' | 'teacher') => {
    const res = await api.register({ name, email, password, role });
    setUser(res.user);
    return res.user;
  };

  const logout = async () => {
    await api.logout();
    setUser(null);
  };

  return <Ctx.Provider value={{ user, loading, login, register, logout, refresh }}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
