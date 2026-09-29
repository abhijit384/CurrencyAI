import { createContext, useContext, useEffect, useMemo, useState, type PropsWithChildren } from 'react';
import { apiRequest } from '@/api/client';
import { tokenStorage } from '@/storage/tokenStorage';

interface User { id: string; name: string; email: string; }
const AuthContext = createContext<{ user: User | null; loading: boolean; login: (email: string, password: string) => Promise<void>; signup: (name: string, email: string, password: string) => Promise<void>; logout: () => Promise<void> }>({ user: null, loading: true, login: async () => undefined, signup: async () => undefined, logout: async () => undefined });

export function AuthProvider({ children }: PropsWithChildren) {
  const [user, setUser] = useState<User | null>(null); const [loading, setLoading] = useState(true);
  useEffect(() => { tokenStorage.get().then(async (token) => { if (token) { try { const r = await apiRequest<{ user: User }>('/auth/me'); setUser(r.user); } catch { await tokenStorage.clear(); } } }).finally(() => setLoading(false)); }, []);
  const authenticate = async (path: string, body: object) => { const result = await apiRequest<{ token: string; user: User }>(path, { method: 'POST', body: JSON.stringify(body) }); await tokenStorage.set(result.token); setUser(result.user); };
  const value = useMemo(() => ({ user, loading, login: (email: string, password: string) => authenticate('/auth/login', { email, password }), signup: (name: string, email: string, password: string) => authenticate('/auth/signup', { name, email, password }), logout: async () => { await tokenStorage.clear(); setUser(null); } }), [user, loading]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
export const useAuth = () => useContext(AuthContext);
