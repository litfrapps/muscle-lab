import type { AutoStartRestMode, SetCategory } from './types.ts';

export function shouldAutoStartRest(mode: AutoStartRestMode, category: SetCategory): boolean {
  return mode === 'all' || (mode === 'working_only' && category !== 'warmup');
}

export interface RestTimer {
  entryId: string;
  endTime: number;
  seconds: number;
  notificationId: string | null;
}

export type RestAction =
  | { type: 'start' | 'reset'; entryId: string; seconds: number; remember?: boolean }
  | { type: 'extend' }
  | { type: 'skip' | 'expire' | 'finish' | 'discard' };

export function remaining(timer: RestTimer | null, now: number) {
  return timer ? Math.max(0, Math.ceil((timer.endTime - now) / 1000)) : 0;
}

export function validateRest(timer: RestTimer) {
  if (
    !Number.isSafeInteger(timer.seconds) ||
    timer.seconds <= 0 ||
    !Number.isSafeInteger(timer.endTime)
  )
    throw Error('Invalid Rest Timer duration.');
}

export function transition(
  timer: RestTimer | null,
  action: RestAction,
  now: number
) {
  let next: RestTimer | null = null;
  if (action.type === 'start' || action.type === 'reset') {
    next = {
      entryId: action.entryId,
      endTime: now + 1000 * action.seconds,
      seconds: action.seconds,
      notificationId: null,
    };
  } else if (action.type === 'extend' && timer && remaining(timer, now)) {
    next = {
      ...timer,
      seconds: timer.seconds + 15,
      endTime: timer.endTime + 15000,
      notificationId: null,
    };
  }
  if (next) validateRest(next);
  return {
    next,
    intent: next ? (timer ? 'replace' : 'schedule') : 'cancel',
  } as const;
}
