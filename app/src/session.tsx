import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import {
  api,
  clearSession,
  hasStoredSession,
  refreshSession,
  saveSession,
  setSessionLostHandler,
  type Session,
  type User,
} from './lib/api';

interface SessionState {
  user: User | null;
  isLoading: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (input: { name: string; email: string; password: string; acceptTerms: boolean }) => Promise<void>;
  signOut: () => Promise<void>;
  setUser: (u: User | null) => void;
}

const SessionContext = createContext<SessionState | null>(null);

export function useSession() {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error('useSession precisa estar dentro de <SessionProvider>');
  return ctx;
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setLoading] = useState(true);

  // Ao abrir o app: se há refresh token guardado, retoma a sessão.
  useEffect(() => {
    setSessionLostHandler(() => setUser(null));
    (async () => {
      try {
        if ((await hasStoredSession()) && (await refreshSession())) {
          setUser(await api.get<User>('/me'));
        }
      } catch {
        setUser(null);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    const session = await api.post<Session>('/auth/login', { email, password });
    await saveSession(session);
    setUser(session.user);
  }, []);

  const signUp = useCallback(
    async (input: { name: string; email: string; password: string; acceptTerms: boolean }) => {
      const session = await api.post<Session>('/auth/register', input);
      await saveSession(session);
      setUser(session.user);
    },
    [],
  );

  const signOut = useCallback(async () => {
    await clearSession();
    setUser(null);
  }, []);

  return (
    <SessionContext.Provider value={{ user, isLoading, signIn, signUp, signOut, setUser }}>
      {children}
    </SessionContext.Provider>
  );
}
