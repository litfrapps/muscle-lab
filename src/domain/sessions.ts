import {
  SET_CATEGORIES,
  type Session,
  type SessionSet,
  type SetCategory,
} from './types.ts';

const SET_CATEGORY_SET = new Set<string>(SET_CATEGORIES);

export type ParsedNumberInput =
  | { kind: 'empty' }
  | { kind: 'valid'; value: number }
  | { kind: 'invalid' };

export function parseWeightInput(raw: string): ParsedNumberInput {
  const trimmed = raw.trim();
  if (!trimmed) return { kind: 'empty' };
  const normalized = trimmed.replace(',', '.');
  // Accept integers, decimals, and leading-dot decimals (e.g. ".5", "62,5"); reject partial trailing dot ("62.").
  if (!/^(\d+(\.\d+)?|\.\d+)$/.test(normalized)) return { kind: 'invalid' };
  const value = Number(normalized);
  if (!Number.isFinite(value) || value < 0) return { kind: 'invalid' };
  return { kind: 'valid', value };
}

export function parseRepsInput(raw: string): ParsedNumberInput {
  const trimmed = raw.trim();
  if (!trimmed) return { kind: 'empty' };
  if (!/^\d+$/.test(trimmed)) return { kind: 'invalid' };
  const value = Number(trimmed);
  if (!Number.isSafeInteger(value) || value < 1) return { kind: 'invalid' };
  return { kind: 'valid', value };
}

export function nextSetCategory(current: SetCategory): SetCategory {
  const index = SET_CATEGORIES.indexOf(current);
  return SET_CATEGORIES[(index + 1) % SET_CATEGORIES.length];
}

export function isValidSetCategory(value: unknown): value is SetCategory {
  return typeof value === 'string' && SET_CATEGORY_SET.has(value);
}

export function validateSetState(state: {
  weight: number | null;
  reps: number | null;
  category: SetCategory;
  completed: boolean;
}): void {
  if (!isValidSetCategory(state.category)) {
    throw new Error(`Invalid Set category: ${String(state.category)}`);
  }

  if (
    state.weight !== null &&
    (typeof state.weight !== 'number' || !Number.isFinite(state.weight) || state.weight < 0)
  ) {
    throw new Error('Set weight must be a finite number greater than or equal to 0.');
  }

  if (
    state.reps !== null &&
    (typeof state.reps !== 'number' || !Number.isSafeInteger(state.reps) || state.reps < 1)
  ) {
    throw new Error('Set reps must be a positive integer.');
  }

  if (state.completed && (state.weight === null || state.reps === null)) {
    throw new Error('Completed Sets must have valid weight and reps.');
  }
}

export function isSetCompleteable(
  set: Pick<SessionSet, 'weight' | 'reps'>,
  isBodyweight: boolean = false
): boolean {
  const effectiveWeight = set.weight === null && isBodyweight ? 0 : set.weight;
  return (
    effectiveWeight !== null &&
    Number.isFinite(effectiveWeight) &&
    effectiveWeight >= 0 &&
    set.reps !== null &&
    Number.isSafeInteger(set.reps) &&
    set.reps >= 1
  );
}

export function formatElapsedDuration(totalSeconds: number): string {
  const safeSeconds = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safeSeconds / 3600);
  const minutes = Math.floor((safeSeconds % 3600) / 60);
  const seconds = safeSeconds % 60;
  const mm = String(minutes).padStart(2, '0');
  const ss = String(seconds).padStart(2, '0');
  if (hours > 0) {
    return `${hours}:${mm}:${ss}`;
  }
  return `${mm}:${ss}`;
}

export function getElapsedSeconds(startedAtIso: string, nowMs: number = Date.now()): number {
  const startedMs = Date.parse(startedAtIso);
  if (Number.isNaN(startedMs)) return 0;
  return Math.max(0, Math.floor((nowMs - startedMs) / 1000));
}

export interface CompletedSessionSummary {
  exerciseCount: number;
  completedSets: number;
  qualifyingSets: number;
  warmupSets: number;
  durationSeconds: number;
}

export function summarizeCompletedSession(session: Session): CompletedSessionSummary {
  let completedSets = 0;
  let qualifyingSets = 0;
  let warmupSets = 0;

  for (const entry of session.entries) {
    for (const set of entry.sets) {
      if (!set.completed) continue;
      completedSets += 1;
      if (set.category === 'warmup') {
        warmupSets += 1;
      } else {
        qualifyingSets += 1;
      }
    }
  }

  return {
    exerciseCount: session.entries.length,
    completedSets,
    qualifyingSets,
    warmupSets,
    durationSeconds: session.durationSeconds ?? 0,
  };
}
