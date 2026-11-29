import { useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, tokenStore } from './api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const queryClient = useQueryClient();
  const [user, setUser] = useState(() => tokenStore.get()?.user || null);

  const store = useCallback((data) => {
    tokenStore.set({ user: data.user, accessToken: data.accessToken, refreshToken: data.refreshToken });
    setUser(data.user);
  }, []);

  const logout = useCallback(() => {
    tokenStore.clear();
    setUser(null);
    queryClient.clear();
  }, [queryClient]);

  useEffect(() => {
    const onLogout = () => {
      setUser(null);
      queryClient.clear();
    };
    window.addEventListener('auth:logout', onLogout);
    return () => window.removeEventListener('auth:logout', onLogout);
  }, [queryClient]);

  // Refresh the cached profile (role/tier may have changed).
  useEffect(() => {
    if (!tokenStore.get()?.accessToken) return;
    api('/v1/auth/me')
      .then(({ user: u }) => {
        const t = tokenStore.get();
        if (t) tokenStore.set({ ...t, user: u });
        setUser(u);
      })
      .catch(() => {});
  }, []);

  const value = useMemo(
    () => ({
      user,
      async login(email, password) {
        store(await api('/v1/auth/login', { method: 'POST', body: { email, password }, auth: false }));
      },
      async register(email, password, name) {
        store(await api('/v1/auth/register', { method: 'POST', body: { email, password, name: name || undefined }, auth: false }));
      },
      logout,
    }),
    [user, store, logout],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
