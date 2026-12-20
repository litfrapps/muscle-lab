import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { createPlatformRepository } from './platform-repository';
import type { MuscleLabRepository } from './types';

interface RepositoryContextValue {
  repository: MuscleLabRepository;
  ready: boolean;
  error: Error | null;
  retry: () => void;
}

const RepositoryContext = createContext<RepositoryContextValue | null>(null);

export function RepositoryProvider({ children }: { children: ReactNode }) {
  const [repository] = useState<MuscleLabRepository>(() => createPlatformRepository());
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [attempt, setAttempt] = useState(0);

  const retry = useCallback(() => {
    setError(null);
    setReady(false);
    setAttempt((n) => n + 1);
  }, []);

  useEffect(() => {
    let active = true;
    repository
      .init()
      .then(() => {
        if (active) setReady(true);
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err : new Error(String(err)));
        }
      });

    return () => {
      active = false;
    };
  }, [repository, attempt]);

  return (
    <RepositoryContext.Provider value={{ repository, ready, error, retry }}>
      {children}
    </RepositoryContext.Provider>
  );
}

export function useRepository(): RepositoryContextValue {
  const ctx = useContext(RepositoryContext);
  if (!ctx) {
    throw new Error('useRepository must be used within RepositoryProvider');
  }
  return ctx;
}
