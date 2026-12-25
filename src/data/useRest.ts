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

export function useRest(settings: AppSettings) {
  const { repository, ready } = useRepository();
  const [timer, setTimer] = useState<RestTimer | null>(null);
  const [durations, setDurations] = useState<Record<string, number>>({});
  const [message, setMessage] = useState('');
  const current = useRef<RestTimer | null>(null);
  const chime = useChime();
  const reloadReqIdRef = useRef(0);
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
      const old = current.current;
      const { next, intent } = transition(old, action, Date.now());
      current.current = next;
      setTimer(next);
      setMessage('');
      try {
        const remember =
          (action.type === 'start' || action.type === 'reset') &&
          action.remember !== false;
        const saving = repository.setRestTimer(next, remember);
        if (intent !== 'schedule') void cancelAlert(old);
        await saving;
        if (remember) setDurations(await repository.restDurations());
        if (next && current.current === next) {
          const notificationId = await scheduleAlert(next, settings);
          if (notificationId) {
            const scheduled = { ...next, notificationId };
            if (current.current !== next) return cancelAlert(scheduled);
            current.current = scheduled;
            setTimer(scheduled);
            await repository.setRestTimer(scheduled);
          }
        }
        if (action.type === 'expire' && !current.current) {
          setMessage('Rest complete');
          triggerSuccessHaptic(settings.hapticsEnabled);
          if (settings.soundEnabled) void chime();
        }
      } catch {
        setMessage('Unable to save Rest Timer.');
      }
    },
    [repository, settings, chime]
  );

  useEffect(() => {
    if (!timer) return;
    const check = () => {
      if (
        current.current === timer &&
        !remaining(timer, Date.now()) &&
        AppState.currentState !== 'background'
      )
        void change({ type: 'expire' });
    };
    const timeout = setTimeout(check, Math.max(0, timer.endTime - Date.now()));
    const subscription = AppState.addEventListener('change', check);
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
