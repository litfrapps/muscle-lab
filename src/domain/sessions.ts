import { z } from 'zod';
import {
  cloneAvailablePlates,
  defaultAvailablePlates,
  normalizeAvailablePlatesForUnit,
  type AvailablePlates,
} from './plates.ts';
import {
  AUTO_START_REST_MODES,
  SET_CATEGORIES,
  type AddExerciseEntryInput,
  type AppSettings,
  type Exercise,
  type MuscleGroup,
  type ReplaceExerciseEntryInput,
  type Session,
  type SessionSet,
  type SetCategory,
  type SetUpdatePatch,
  type WarmupSetInput,
  type WeightUnit,
} from './types.ts';

const SET_CATEGORY_SET = new Set<string>(SET_CATEGORIES);
const backupTimestamp = z.iso.datetime({ offset: true });

export function validateAddExerciseEntryInput(input: AddExerciseEntryInput) {
  const exerciseId = input.exerciseId.trim();
  const exerciseName = input.exerciseName.trim();
  if (!exerciseId || !exerciseName) {
    throw new Error('Exercise ID and name are required.');
  }
  const initialSetCount = input.initialSetCount ?? 1;
  if (!Number.isInteger(initialSetCount) || initialSetCount < 0) {
    throw new Error('Initial Set count must be a non-negative integer.');
  }
  const defaultWeight = input.defaultWeight ?? null;
  if (defaultWeight !== null) {
    validateSetState({
      weight: defaultWeight,
      reps: null,
      category: 'working',
      completed: false,
    });
  }
  return { exerciseId, exerciseName, initialSetCount, defaultWeight };
}

export function validateReplaceExerciseEntryInput(
  input: ReplaceExerciseEntryInput
) {
  const exerciseId = input.exerciseId.trim();
  const exerciseName = input.exerciseName.trim();
  if (!exerciseId || !exerciseName) {
    throw new Error('Exercise ID and name are required.');
  }
  return { exerciseId, exerciseName };
}

export function validateWarmupSetInputs(
  warmups: readonly WarmupSetInput[]
): WarmupSetInput[] {
  if (!Array.isArray(warmups) || warmups.length === 0) {
    throw new Error('At least one Warmup Set is required.');
  }
  return warmups.map((item) => {
    validateSetState({
      weight: item.weight,
      reps: item.reps,
      category: 'warmup',
      completed: false,
    });
    if (
      typeof item.weight !== 'number' ||
      !Number.isFinite(item.weight) ||
      typeof item.reps !== 'number' ||
      !Number.isInteger(item.reps)
    ) {
      throw new Error('Warmup Sets require a valid weight and rep count.');
    }
    return { weight: item.weight, reps: item.reps };
  });
}

export function validateReorderEntryIds(
  existingIds: ReadonlySet<string>,
  orderedEntryIds: readonly string[]
): void {
  const uniqueOrdered = new Set(orderedEntryIds);
  if (
    orderedEntryIds.length !== existingIds.size ||
    uniqueOrdered.size !== existingIds.size ||
    orderedEntryIds.some((id) => !existingIds.has(id))
  ) {
    throw new Error(
      'Ordered Exercise Entry IDs must match all Exercise Entries in the Session.'
    );
  }
}

export function mergeSetPatch(
  existing: Pick<SessionSet, 'weight' | 'reps' | 'category' | 'completed'>,
  patch: SetUpdatePatch
) {
  const next = {
    weight: patch.weight !== undefined ? patch.weight : existing.weight,
    reps: patch.reps !== undefined ? patch.reps : existing.reps,
    category: patch.category !== undefined ? patch.category : existing.category,
    completed:
      patch.completed !== undefined ? patch.completed : existing.completed,
  };
  validateSetState(next);
  return next;
}

export function computeSessionDurationSeconds(
  startedAt: string,
  completedAt: string
): number {
  const startedMs = Date.parse(startedAt);
  const completedMs = Date.parse(completedAt);
  return Number.isNaN(startedMs) || Number.isNaN(completedMs)
    ? 0
    : Math.max(0, Math.floor((completedMs - startedMs) / 1000));
}

export function validateIsoTimestamp(value: string, label: string): string {
  if (typeof value !== 'string' || !backupTimestamp.safeParse(value).success) {
    throw new Error(`Invalid ${label} timestamp.`);
  }
  return value;
}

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

function isValidSetCategory(value: unknown): value is SetCategory {
  return typeof value === 'string' && SET_CATEGORY_SET.has(value);
}

export function validateWeightUnit(unit: WeightUnit): WeightUnit {
  if (unit !== 'kg' && unit !== 'lbs') {
    throw new Error(`Invalid weight unit: ${String(unit)}`);
  }
  return unit;
}

export function validateSettingsUpdate(
  current: AppSettings,
  patch: Partial<AppSettings>
): AppSettings {
  const preferredUnit = validateWeightUnit(
    patch.preferredUnit ?? current.preferredUnit
  );

  const defaultRestSeconds =
    patch.defaultRestSeconds ?? current.defaultRestSeconds;
  if (
    !Number.isInteger(defaultRestSeconds) ||
    defaultRestSeconds <= 0 ||
    defaultRestSeconds > 3600
  ) {
    throw new Error(
      'Default rest duration must be a positive integer up to 3600 seconds.'
    );
  }

  const {
    keepScreenAwake = current.keepScreenAwake,
    autoStartRestMode = current.autoStartRestMode,
    measurementUnit = current.measurementUnit,
    lastBackupAt = current.lastBackupAt,
  } = patch;
  if (typeof keepScreenAwake !== 'boolean') {
    throw new Error('Keep screen awake must be a boolean.');
  }
  if (!AUTO_START_REST_MODES.includes(autoStartRestMode)) {
    throw new Error('Invalid auto-start rest mode.');
  }
  if (measurementUnit !== 'cm' && measurementUnit !== 'in') {
    throw new Error('Invalid measurement unit.');
  }
  if (
    lastBackupAt !== null &&
    (!backupTimestamp.safeParse(lastBackupAt).success ||
      !Number.isFinite(Date.parse(lastBackupAt)))
  ) {
    throw new Error('Invalid last backup timestamp.');
  }

  let availablePlates: AvailablePlates;
  if (patch.availablePlates !== undefined) {
    if (
      !patch.availablePlates ||
      typeof patch.availablePlates !== 'object' ||
      !Array.isArray(patch.availablePlates.kg) ||
      !Array.isArray(patch.availablePlates.lbs)
    ) {
      throw new Error('Invalid available plates configuration.');
    }
    availablePlates = {
      kg: normalizeAvailablePlatesForUnit('kg', patch.availablePlates.kg),
      lbs: normalizeAvailablePlatesForUnit('lbs', patch.availablePlates.lbs),
    };
  } else {
    availablePlates = current.availablePlates
      ? cloneAvailablePlates(current.availablePlates)
      : defaultAvailablePlates();
  }

  return {
    preferredUnit,
    keepScreenAwake,
    autoStartRestMode,
    measurementUnit,
    lastBackupAt,
    defaultRestSeconds,
    soundEnabled: patch.soundEnabled ?? current.soundEnabled,
    hapticsEnabled: patch.hapticsEnabled ?? current.hapticsEnabled,
    showSetDeleteButton: patch.showSetDeleteButton ?? current.showSetDeleteButton,
    availablePlates,
  };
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

export function formatCompactDuration(totalSeconds: number): string {
  const safeSeconds = Math.max(0, Math.floor(totalSeconds));
  if (safeSeconds === 0) return '0m';
  const totalMinutes = Math.round(safeSeconds / 60);
  if (totalMinutes === 0) return '< 1m';
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours === 0) return `${minutes}m`;
  return minutes === 0 ? `${hours}h` : `${hours}h ${minutes}m`;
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

export function normalizeSessionName(
  name: string | null | undefined
): string | null {
  const trimmed = name?.trim();
  return trimmed ? trimmed : null;
}

export function sessionAutoTitle(
  session: Pick<Session, 'entries'>,
  catalog: ReadonlyMap<string, Pick<Exercise, 'primaryMuscle'>>
): string {
  const tallyBy = (mode: 'qualifying' | 'completed' | 'entries') => {
    const map = new Map<MuscleGroup, number>();
    for (const entry of session.entries) {
      const muscle = catalog.get(entry.exerciseId)?.primaryMuscle;
      if (!muscle) continue;
      const weight =
        mode === 'entries'
          ? 1
          : entry.sets.filter(
              (s) =>
                s.completed &&
                (mode === 'completed' || s.category !== 'warmup')
            ).length;
      if (weight > 0) map.set(muscle, (map.get(muscle) ?? 0) + weight);
    }
    return map;
  };

  let tally = tallyBy('qualifying');
  if (tally.size === 0) tally = tallyBy('completed');
  if (tally.size === 0) tally = tallyBy('entries');

  if (tally.size === 0) return 'Quick Session';
  if (tally.size >= 4) return 'Full Body';

  const ranked = [...tally.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([muscle]) => muscle);

  if (ranked.length === 1) return `${ranked[0]} Session`;
  if (ranked.length === 2) return `${ranked[0]} & ${ranked[1]}`;
  return `${ranked[0]}, ${ranked[1]} & ${ranked[2]}`;
}

export function sessionDisplayTitle(
  session: Pick<Session, 'routineName' | 'entries'>,
  catalog: ReadonlyMap<string, Pick<Exercise, 'primaryMuscle'>>
): string {
  return (
    normalizeSessionName(session.routineName) ??
    sessionAutoTitle(session, catalog)
  );
}
