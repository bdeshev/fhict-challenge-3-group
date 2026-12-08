import React, { createContext, useContext, useEffect, useState } from 'react';
import { authApi, getToken, setToken, clearToken, setUnauthorizedHandler } from '../api';
import { User } from '../types';
import { unregisterPush } from '../push';

type Ctx = {
  user: User | null;
  loading: boolean;
  login: (identifier: string, password: string) => Promise<void>;
  register: (username: string, email: string, password: string) => Promise<void>;
  updateUser: (updates: Partial<User>) => void;
  logout: () => Promise<void>;
};

const AuthContext = createContext<Ctx>({} as Ctx);
export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setUnauthorizedHandler(() => { if (active) setUser(null); });
    const watchdog = setTimeout(() => { if (active) setLoading(false); }, 12000);
    (async () => {
      try {
        const t = await getToken();
        if (t) {
          const u = await authApi.me();
          if (active) setUser(u.user);
        }
      } catch {
        // Network failures keep the stored session; apiFetch clears it on a real 401.
      } finally {
        clearTimeout(watchdog);
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
      clearTimeout(watchdog);
    };
  }, []);

  const login = async (identifier: string, password: string) => {
    const res = await authApi.login({ identifier, password });
    await setToken(res.token);
    setUser(res.user);
  };

  const register = async (username: string, email: string, password: string) => {
    await authApi.register({ username, email, password });
    await login(email, password);
  };

  const updateUser = (updates: Partial<User>) => {
    setUser((current) => current ? { ...current, ...updates } : current);
  };

  const logout = async () => {
    await unregisterPush();
    await clearToken();
    setUser(null);
  };

  return <AuthContext.Provider value={{ user, loading, login, register, updateUser, logout }}>{children}</AuthContext.Provider>;
}
