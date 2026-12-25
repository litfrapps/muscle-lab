import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { createSimulatedBackup } from '@/domain/simulated-data';
import { createMemoryRepository } from './memory-repository';
import { createPlatformRepository } from './platform-repository';
import type { MuscleLabRepository } from './types';

interface RepositoryContextValue {
  repository: MuscleLabRepository;
  ready: boolean;
  error: Error | null;
  retry: () => void;
  isSimulated: boolean;
  enterSimulatedMode: () => Promise<void>;
  exitSimulatedMode: () => void;
}

const RepositoryContext = createContext<RepositoryContextValue | null>(null);

export function RepositoryProvider({ children }: { children: ReactNode }) {
  const [realRepository] = useState<MuscleLabRepository>(() =>
    createPlatformRepository()
  );
  const [simulatedRepository, setSimulatedRepository] =
    useState<MuscleLabRepository | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [attempt, setAttempt] = useState(0);
  const enteringRef = useRef(false);

  const retry = useCallback(() => {
    setError(null);
    setReady(false);
    setAttempt((n) => n + 1);
  }, []);

  useEffect(() => {
    let active = true;
    realRepository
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
  }, [realRepository, attempt]);

  const enterSimulatedMode = useCallback(async () => {
    if (simulatedRepository || enteringRef.current) return;
    enteringRef.current = true;
    try {
      const active = await realRepository.getActiveSession();
      if (active) {
        throw new Error(
          'Finish or discard your Active Session before loading simulated data.'
        );
      }
      const currentSettings = await realRepository.getSettings();
      const backup = createSimulatedBackup(currentSettings, new Date());
      const sandbox = createMemoryRepository();
      await sandbox.init();
      await sandbox.restoreBackup(backup);
      setSimulatedRepository(sandbox);
    } finally {
      enteringRef.current = false;
    }
  }, [realRepository, simulatedRepository]);

  const exitSimulatedMode = useCallback(() => {
    setSimulatedRepository(null);
  }, []);

  const repository = simulatedRepository ?? realRepository;
  const isSimulated = simulatedRepository !== null;

  return (
    <RepositoryContext.Provider
      key={isSimulated ? 'simulated' : 'real'}
      value={{
        repository,
        ready,
        error,
        retry,
        isSimulated,
        enterSimulatedMode,
        exitSimulatedMode,
      }}
    >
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
