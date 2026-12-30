import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import {
  remaining,
  transition,
  type RestAction,
  type RestTimer,
} from '@/domain/rest';
import type { AppSettings } from '@/domain/types';
import { triggerSuccessHaptic } from '@/utils/haptics';
import { useChime } from '@/utils/useChime';
import { scheduleAlert, cancelAlert } from '@/utils/restAlert';
import { useRepository } from './RepositoryProvider';

const REST_MESSAGE_TIMEOUT_MS = 4000;

export function useRest(settings: AppSettings) {
  const { repository, ready } = useRepository();
  const [timer, setTimer] = useState<RestTimer | null>(null);
  const [durations, setDurations] = useState<Record<string, number>>({});
  const [message, setMessage] = useState('');
  const current = useRef<RestTimer | null>(null);
  const chime = useChime();
  const reloadReqIdRef = useRef(0);
  const changeGenRef = useRef(0);
  const failedExpireKeyRef = useRef<string | null>(null);
  const reload = useCallback(async () => {
    const reqId = ++reloadReqIdRef.current;
    const [saved, prefs] = await Promise.all([
      repository.getRestTimer(),
      repository.restDurations(),
    ]);
    if (reqId !== reloadReqIdRef.current) return;
    current.current = saved;
    setTimer(saved);
    setDurations(prefs);
  }, [repository]);
  useEffect(() => {
    if (ready)
      void Promise.resolve()
        .then(reload)
        .catch(() => setMessage('Unable to load Rest Timer.'));
  }, [ready, reload]);

  const resetForRepositorySwitch = useCallback(async () => {
    reloadReqIdRef.current += 1;
    const old = current.current;
    current.current = null;
    setTimer(null);
    setMessage('');
    if (old) {
      await cancelAlert(old);
    }
  }, []);

  const change = useCallback(
    async (action: RestAction) => {
      reloadReqIdRef.current += 1;
      const gen = ++changeGenRef.current;
      const old = current.current;
      if (action.type !== 'expire') {
        failedExpireKeyRef.current = null;
      }
      const { next, intent } = transition(old, action, Date.now());
      current.current = next;
      setTimer(next);
      setMessage('');
      let newlyScheduled: RestTimer | null = null;
      try {
        const remember =
          (action.type === 'start' || action.type === 'reset') &&
          action.remember !== false;
        await repository.setRestTimer(next, remember);
        if (intent !== 'schedule') void cancelAlert(old);
        if (remember && gen === changeGenRef.current) {
          setDurations(await repository.restDurations());
        }
        if (next && current.current === next) {
          const notificationId = await scheduleAlert(next, settings);
          if (notificationId) {
            const scheduled = { ...next, notificationId };
            if (current.current !== next) return cancelAlert(scheduled);
            newlyScheduled = scheduled;
            current.current = scheduled;
            setTimer(scheduled);
            await repository.setRestTimer(scheduled);
            newlyScheduled = null;
          }
        }
        if (action.type === 'expire' && !current.current) {
          failedExpireKeyRef.current = null;
          setMessage('Rest complete');
          triggerSuccessHaptic(settings.hapticsEnabled);
          if (settings.soundEnabled) void chime();
        }
      } catch {
        if (newlyScheduled) {
          void cancelAlert(newlyScheduled);
        }
        if (action.type === 'expire' && old) {
          failedExpireKeyRef.current = `${old.entryId}:${old.endTime}`;
        }
        if (gen === changeGenRef.current) {
          try {
            const persisted = await repository.getRestTimer();
            if (gen === changeGenRef.current) {
              current.current = persisted;
              setTimer(persisted);
            }
          } catch {
            if (gen === changeGenRef.current) {
              current.current = old;
              setTimer(old);
            }
          }
        }
        setMessage('Unable to save Rest Timer.');
      }
    },
    [repository, settings, chime]
  );

  useEffect(() => {
    if (!message) return;
    const timeout = setTimeout(() => setMessage(''), REST_MESSAGE_TIMEOUT_MS);
    return () => clearTimeout(timeout);
  }, [message]);

  useEffect(() => {
    if (!timer) return;
    const timerKey = `${timer.entryId}:${timer.endTime}`;
    const check = () => {
      if (
        current.current === timer &&
        failedExpireKeyRef.current !== timerKey &&
        !remaining(timer, Date.now()) &&
        AppState.currentState !== 'background'
      )
        void change({ type: 'expire' });
    };
    const timeout = setTimeout(check, Math.max(0, timer.endTime - Date.now()));
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        failedExpireKeyRef.current = null;
        check();
      }
    });
    return () => {
      clearTimeout(timeout);
      subscription.remove();
    };
  }, [timer, change]);
  const clearDuration = useCallback(
    async (exerciseId: string) => {
      await repository.clearRestDuration(exerciseId);
      setDurations(await repository.restDurations());
    },
    [repository]
  );

  const clearAllDurations = useCallback(async () => {
    await repository.clearAllRestDurations();
    setDurations({});
  }, [repository]);

  return {
    timer,
    durations,
    change,
    reload,
    resetForRepositorySwitch,
    clearDuration,
    clearAllDurations,
    message,
    setMessage,
  };
}

export function useRemaining(timer: RestTimer | null) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!timer) return;
    const sync = setTimeout(() => setNow(Date.now()), 0);
    const tick = setInterval(() => setNow(Date.now()), 500);
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') setNow(Date.now());
    });
    return () => {
      clearTimeout(sync);
      clearInterval(tick);
      sub.remove();
    };
  }, [timer]);
  return remaining(
    timer,
    Math.max(now, timer ? timer.endTime - timer.seconds * 1000 : 0)
  );
}
