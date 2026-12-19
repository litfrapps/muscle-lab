import { validateCustomExerciseInput } from '../domain/exercises.ts';
import {
  DEFAULT_SETTINGS,
  type AppSettings,
  type CustomExerciseInput,
  type Exercise,
} from '../domain/types.ts';
import type { ListCustomExercisesOptions, MuscleLabRepository } from './types.ts';

export interface MemoryRepositorySeed {
  settings?: Partial<AppSettings>;
  customExercises?: Exercise[];
  favoriteExerciseIds?: string[];
}

let memoryIdCounter = 0;

function nextMemoryExerciseId(): string {
  memoryIdCounter += 1;
  return `custom-mem-${Date.now().toString(36)}-${memoryIdCounter.toString(36)}`;
}

function cloneExercise(exercise: Exercise): Exercise {
  return {
    ...exercise,
    secondaryMuscles: [...exercise.secondaryMuscles],
    ...(exercise.aliases ? { aliases: [...exercise.aliases] } : {}),
  };
}

function validateSettingsUpdate(
  current: AppSettings,
  patch: Partial<AppSettings>
): AppSettings {
  const preferredUnit = patch.preferredUnit ?? current.preferredUnit;
  if (preferredUnit !== 'kg' && preferredUnit !== 'lbs') {
    throw new Error(`Invalid weight unit: ${String(preferredUnit)}`);
  }

  const defaultRestSeconds =
    patch.defaultRestSeconds ?? current.defaultRestSeconds;
  if (
    !Number.isInteger(defaultRestSeconds) ||
    defaultRestSeconds <= 0 ||
    defaultRestSeconds > 3600
  ) {
    throw new Error('Default rest duration must be a positive integer up to 3600 seconds.');
  }

  return {
    preferredUnit,
    defaultRestSeconds,
    soundEnabled: patch.soundEnabled ?? current.soundEnabled,
    hapticsEnabled: patch.hapticsEnabled ?? current.hapticsEnabled,
  };
}

export function createMemoryRepository(
  seed: MemoryRepositorySeed = {}
): MuscleLabRepository {
  let settings: AppSettings = {
    ...DEFAULT_SETTINGS,
    ...seed.settings,
  };
  const customExercises = new Map<string, Exercise>();
  const customOrder: string[] = [];

  for (const exercise of seed.customExercises ?? []) {
    customExercises.set(exercise.id, cloneExercise(exercise));
    customOrder.push(exercise.id);
  }

  const favorites: string[] = [...new Set(seed.favoriteExerciseIds ?? [])];

  return {
    async init() {
      // No-op for in-memory adapter.
    },

    async getSettings() {
      return { ...settings };
    },

    async updateSettings(patch) {
      settings = validateSettingsUpdate(settings, patch);
      return { ...settings };
    },

    async listCustomExercises(options?: ListCustomExercisesOptions) {
      const includeArchived = Boolean(options?.includeArchived);
      const list: Exercise[] = [];
      for (const id of customOrder) {
        const exercise = customExercises.get(id);
        if (!exercise) continue;
        if (!includeArchived && exercise.archivedAt !== null) continue;
        list.push(cloneExercise(exercise));
      }
      return list;
    },

    async getCustomExercise(id: string) {
      const found = customExercises.get(id);
      return found ? cloneExercise(found) : null;
    },

    async createCustomExercise(input: CustomExerciseInput) {
      const normalized = validateCustomExerciseInput(input);
      const exercise: Exercise = {
        id: nextMemoryExerciseId(),
        name: normalized.name,
        primaryMuscle: normalized.primaryMuscle,
        secondaryMuscles: normalized.secondaryMuscles,
        equipment: normalized.equipment,
        isBodyweight: normalized.isBodyweight,
        isCustom: true,
        archivedAt: null,
      };
      customExercises.set(exercise.id, exercise);
      customOrder.unshift(exercise.id);
      return cloneExercise(exercise);
    },

    async updateCustomExercise(id: string, input: CustomExerciseInput) {
      const existing = customExercises.get(id);
      if (!existing) {
        throw new Error(`Custom Exercise not found: ${id}`);
      }
      const normalized = validateCustomExerciseInput(input);
      const updated: Exercise = {
        ...existing,
        name: normalized.name,
        primaryMuscle: normalized.primaryMuscle,
        secondaryMuscles: normalized.secondaryMuscles,
        equipment: normalized.equipment,
        isBodyweight: normalized.isBodyweight,
      };
      customExercises.set(id, updated);
      return cloneExercise(updated);
    },

    async archiveCustomExercise(id: string) {
      const existing = customExercises.get(id);
      if (!existing) {
        throw new Error(`Custom Exercise not found: ${id}`);
      }
      if (existing.archivedAt !== null) {
        return cloneExercise(existing);
      }
      const archived: Exercise = {
        ...existing,
        archivedAt: new Date().toISOString(),
      };
      customExercises.set(id, archived);
      return cloneExercise(archived);
    },

    async getFavoriteExerciseIds() {
      return [...favorites];
    },

    async toggleFavoriteExercise(exerciseId: string) {
      const trimmed = exerciseId.trim();
      if (!trimmed) {
        throw new Error('Exercise ID is required.');
      }
      const idx = favorites.indexOf(trimmed);
      if (idx >= 0) {
        favorites.splice(idx, 1);
        return false;
      }
      favorites.push(trimmed);
      return true;
    },
  };
}

export function createSeededWebRepository(): MuscleLabRepository {
  return createMemoryRepository({
    favoriteExerciseIds: [
      'flat-barbell-bench-press',
      'incline-dumbbell-press',
      'barbell-squat',
      'pull-ups',
      'romanian-deadlift',
    ],
    customExercises: [
      {
        id: 'custom-pendulum-squat',
        name: 'Pendulum Squat Machine',
        primaryMuscle: 'Quads',
        secondaryMuscles: ['Glutes'],
        equipment: 'Pendulum Squat Machine',
        isBodyweight: false,
        isCustom: true,
        archivedAt: null,
      },
      {
        id: 'custom-chest-supported-tbar',
        name: 'Plate-Loaded Chest-Supported Row',
        primaryMuscle: 'Back',
        secondaryMuscles: ['Biceps', 'Traps'],
        equipment: 'Row Machine, Weight Plates',
        isBodyweight: false,
        isCustom: true,
        archivedAt: null,
      },
      {
        id: 'custom-archived-old-press',
        name: 'Old Gym Converging Press',
        primaryMuscle: 'Chest',
        secondaryMuscles: ['Triceps'],
        equipment: 'Chest Press Machine',
        isBodyweight: false,
        isCustom: true,
        archivedAt: '2026-11-15T08:00:00.000Z',
      },
    ],
  });
}
