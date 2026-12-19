import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from 'react';
import { DEFAULT_SETTINGS, type AppSettings, type Session } from '@/domain/types';
import { useRepository } from './RepositoryProvider';

interface ActiveSessionContextValue {
  activeSession: Session | null;
  lastCompletedSession: Session | null;
  completedSessionCount: number;
  completedSessions: Session[];
  settings: AppSettings;
  loading: boolean;
  refreshActiveSession: () => Promise<Session | null>;
  setActiveSession: Dispatch<SetStateAction<Session | null>>;
  startEmptySession: () => Promise<Session>;
  finishActiveSession: () => Promise<Session>;
  discardActiveSession: () => Promise<void>;
  dismissLastCompleted: () => void;
}

const ActiveSessionContext = createContext<ActiveSessionContextValue | null>(null);

export function ActiveSessionProvider({ children }: { children: ReactNode }) {
  const { repository, ready } = useRepository();
  const [activeSession, setActiveSession] = useState<Session | null>(null);
  const [lastCompletedSession, setLastCompletedSession] =
    useState<Session | null>(null);
  const [completedSessions, setCompletedSessions] = useState<Session[]>([]);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState(true);
  const startPromiseRef = useRef<Promise<Session> | null>(null);

  useEffect(() => {
    if (!ready) return;
    let mounted = true;
    Promise.all([
      repository.getActiveSession(),
      repository.listCompletedSessions(),
      repository.getSettings(),
    ])
      .then(([active, completed, currentSettings]) => {
        if (!mounted) return;
        setActiveSession(active);
        setCompletedSessions(completed);
        setSettings(currentSettings);
        setLoading(false);
      })
      .catch(() => {
        if (mounted) setLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, [ready, repository]);

  const refreshActiveSession = useCallback(async () => {
    const [active, currentSettings] = await Promise.all([
      repository.getActiveSession(),
      repository.getSettings(),
    ]);
    setActiveSession(active);
    setSettings(currentSettings);
    return active;
  }, [repository]);

  const startEmptySession = useCallback(async () => {
    if (startPromiseRef.current) {
      return startPromiseRef.current;
    }

    const pending = (async () => {
      const existing = await repository.getActiveSession();
      if (existing) {
        setActiveSession(existing);
        return existing;
      }
      const created = await repository.startActiveSession();
      setLastCompletedSession(null);
      setActiveSession(created);
      return created;
    })();

    startPromiseRef.current = pending;
    try {
      return await pending;
    } finally {
      startPromiseRef.current = null;
    }
  }, [repository]);

  const finishActiveSession = useCallback(async () => {
    const current = await repository.getActiveSession();
    if (!current) {
      throw new Error('No Active Session in progress.');
    }
    const completed = await repository.finishActiveSession(current.id);
    setActiveSession(null);
    setLastCompletedSession(completed);
    setCompletedSessions((prev) => [completed, ...prev]);
    return completed;
  }, [repository]);

  const discardActiveSession = useCallback(async () => {
    const current = await repository.getActiveSession();
    if (!current) {
      setActiveSession(null);
      return;
    }
    await repository.discardActiveSession(current.id);
    setActiveSession(null);
  }, [repository]);

  const dismissLastCompleted = useCallback(() => {
    setLastCompletedSession(null);
  }, []);

  return (
    <ActiveSessionContext.Provider
      value={{
        activeSession,
        lastCompletedSession,
        completedSessionCount: completedSessions.length,
        completedSessions,
        settings,
        loading,
        refreshActiveSession,
        setActiveSession,
        startEmptySession,
        finishActiveSession,
        discardActiveSession,
        dismissLastCompleted,
      }}
    >
      {children}
    </ActiveSessionContext.Provider>
  );
}

export function useActiveSession(): ActiveSessionContextValue {
  const ctx = useContext(ActiveSessionContext);
  if (!ctx) {
    throw new Error('useActiveSession must be used within ActiveSessionProvider');
  }
  return ctx;
}
