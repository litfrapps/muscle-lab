import { Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRest } from './useRest';
import { Action, ui } from '@/components/Controls';
import { RestToast } from '@/components/RestToast';
import type { BodyMeasurementEntry } from '@/domain/measurements';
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
import {
  DEFAULT_SETTINGS,
  type AppSettings,
  type Session,
} from '@/domain/types';
import { useRepository } from './RepositoryProvider';

interface ActiveSessionContextValue {
  activeSession: Session | null;
  sessionRevision: number;
  getRestoreRevision: () => number;
  lastCompletedSession: Session | null;
  completedSessions: Session[];
  bodyMeasurements: BodyMeasurementEntry[];
  settings: AppSettings;
  rest: ReturnType<typeof useRest>;
  loading: boolean;
  error: Error | null;
  isSimulated: boolean;
  hasTopBanner: boolean;
  setWebBannerVisible: (visible: boolean) => void;
  loadSimulatedData: () => Promise<void>;
  exitSimulatedData: () => Promise<void>;
  invalidateAfterRestore: () => void;
  updateLocalSettings: (next: AppSettings) => void;
  refreshBodyMeasurements: () => Promise<BodyMeasurementEntry[]>;
  refreshActiveSession: (options?: {
    resetDrafts?: boolean;
  }) => Promise<Session | null>;
  setActiveSession: Dispatch<SetStateAction<Session | null>>;
  startEmptySession: () => Promise<Session>;
  finishActiveSession: () => Promise<Session>;
  discardActiveSession: () => Promise<void>;
  dismissLastCompleted: () => void;
}

const ActiveSessionContext = createContext<ActiveSessionContextValue | null>(
  null
);

export function ActiveSessionProvider({ children }: { children: ReactNode }) {
  const {
    repository,
    ready,
    error: repoError,
    retry,
    isSimulated,
    enterSimulatedMode,
    exitSimulatedMode,
  } = useRepository();
  const [activeSession, setActiveSession] = useState<Session | null>(null);
  const [sessionRevision, setSessionRevision] = useState(0);
  const restoreRevisionRef = useRef(0);
  const [lastCompletedSession, setLastCompletedSession] =
    useState<Session | null>(null);
  const [completedSessions, setCompletedSessions] = useState<Session[]>([]);
  const [bodyMeasurements, setBodyMeasurements] = useState<
    BodyMeasurementEntry[]
  >([]);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const rest = useRest(settings);
  const { change, resetForRepositorySwitch } = rest;
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<Error | null>(null);
  const [webBannerVisible, setWebBannerVisible] = useState(false);
  const startPromiseRef = useRef<Promise<Session> | null>(null);
  const storageError = repoError ?? loadError;
  const hasTopBanner = isSimulated || webBannerVisible;

  useEffect(() => {
    if (repoError || !ready) return;
    let mounted = true;
    Promise.all([
      repository.getActiveSession(),
      repository.listCompletedSessions(),
      repository.getSettings(),
      repository.listBodyMeasurements(),
    ])
      .then(([active, completed, currentSettings, measurements]) => {
        if (!mounted) return;
        setActiveSession(active);
        setCompletedSessions(completed);
        setBodyMeasurements(measurements);
        setSettings(currentSettings);
        setLoadError(null);
        setLoading(false);
      })
      .catch((err) => {
        if (mounted) {
          setLoadError(err instanceof Error ? err : new Error(String(err)));
          setLoading(false);
        }
      });

    return () => {
      mounted = false;
    };
  }, [ready, repoError, repository]);

  const getRestoreRevision = useCallback(() => restoreRevisionRef.current, []);

  const invalidateAfterRestore = useCallback(() => {
    restoreRevisionRef.current += 1;
    setActiveSession(null);
    setSessionRevision((rev) => rev + 1);
  }, []);

  const updateLocalSettings = useCallback((next: AppSettings) => {
    setSettings(next);
  }, []);

  const refreshBodyMeasurements = useCallback(async () => {
    const measurements = await repository.listBodyMeasurements();
    setBodyMeasurements(measurements);
    setLoadError(null);
    return measurements;
  }, [repository]);

  const refreshActiveSession = useCallback(
    async (options?: { resetDrafts?: boolean }) => {
      const [active, currentSettings, history, measurements] =
        await Promise.all([
          repository.getActiveSession(),
          repository.getSettings(),
          repository.listCompletedSessions(),
          repository.listBodyMeasurements(),
        ]);
      setCompletedSessions(history);
      setBodyMeasurements(measurements);
      setLastCompletedSession(
        (prev) => history.find((s) => s.id === prev?.id) ?? null
      );
      setActiveSession(active);
      setSettings(currentSettings);
      if (options?.resetDrafts) {
        setSessionRevision((rev) => rev + 1);
      }
      setLoadError(null);
      return active;
    },
    [repository]
  );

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
    await change({ type: 'finish' });
    setActiveSession(null);
    setLastCompletedSession(completed);
    setCompletedSessions((prev) => [completed, ...prev]);
    return completed;
  }, [repository, change]);

  const discardActiveSession = useCallback(async () => {
    const current = await repository.getActiveSession();
    if (!current) {
      setActiveSession(null);
      return;
    }
    await repository.discardActiveSession(current.id);
    await change({ type: 'discard' });
    setActiveSession(null);
  }, [repository, change]);

  const dismissLastCompleted = useCallback(() => {
    setLastCompletedSession(null);
  }, []);

  const loadSimulatedData = useCallback(async () => {
    if (isSimulated) return;
    if (activeSession) {
      throw new Error(
        'Finish or discard your Active Session before loading simulated data.'
      );
    }
    await enterSimulatedMode();
    setLastCompletedSession(null);
    invalidateAfterRestore();
  }, [
    isSimulated,
    activeSession,
    enterSimulatedMode,
    invalidateAfterRestore,
  ]);

  const exitSimulatedData = useCallback(async () => {
    if (!isSimulated) return;
    await resetForRepositorySwitch();
    invalidateAfterRestore();
    setLastCompletedSession(null);
    exitSimulatedMode();
  }, [
    isSimulated,
    resetForRepositorySwitch,
    invalidateAfterRestore,
    exitSimulatedMode,
  ]);

  return (
    <ActiveSessionContext.Provider
      value={{
        activeSession,
        sessionRevision,
        getRestoreRevision,
        lastCompletedSession,
        completedSessions,
        bodyMeasurements,
        rest,
        settings,
        loading: loading && !repoError,
        error: storageError,
        isSimulated,
        hasTopBanner,
        setWebBannerVisible,
        loadSimulatedData,
        exitSimulatedData,
        invalidateAfterRestore,
        updateLocalSettings,
        refreshBodyMeasurements,
        refreshActiveSession,
        setActiveSession,
        startEmptySession,
        finishActiveSession,
        discardActiveSession,
        dismissLastCompleted,
      }}
    >
      {repoError ? (
        <SafeAreaView
          edges={['top', 'bottom']}
          style={[
            ui.stack,
            {
              flex: 1,
              justifyContent: 'center',
              paddingHorizontal: 20,
              backgroundColor: '#08080A',
            },
          ]}
        >
          <Text accessibilityRole="alert" style={ui.error}>
            Storage unavailable: {repoError.message}
          </Text>
          <Action label="Retry" onPress={retry} />
        </SafeAreaView>
      ) : (
        <>
          {children}
          {loadError ? (
            <SafeAreaView edges={['bottom']} style={ui.stack}>
              <Text accessibilityRole="alert" style={ui.error}>
                Storage unavailable: {loadError.message}
              </Text>
              <Action
                label="Retry"
                onPress={() => {
                  void refreshActiveSession().catch((err) => {
                    setLoadError(
                      err instanceof Error ? err : new Error(String(err))
                    );
                  });
                }}
              />
            </SafeAreaView>
          ) : null}
        </>
      )}
      <RestToast
        message={rest.message}
        hasTopBanner={hasTopBanner}
        onDismiss={() => rest.setMessage('')}
      />
    </ActiveSessionContext.Provider>
  );
}

export function useActiveSession(): ActiveSessionContextValue {
  const ctx = useContext(ActiveSessionContext);
  if (!ctx) {
    throw new Error(
      'useActiveSession must be used within ActiveSessionProvider'
    );
  }
  return ctx;
}
