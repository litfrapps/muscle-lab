import { validateCustomExerciseInput } from '../domain/exercises.ts';
import {
  DEFAULT_SETTINGS,
  type AppSettings,
  type CustomExerciseInput,
  type Exercise,
  type MuscleGroup,
  type WeightUnit,
} from '../domain/types.ts';
import { runMigrations } from './migrations.ts';
import type {
  ListCustomExercisesOptions,
  MuscleLabRepository,
  SqlExecutor,
} from './types.ts';

interface SettingsRow {
  preferred_unit: WeightUnit;
  default_rest_seconds: number;
  sound_enabled: number;
  haptics_enabled: number;
}

interface CustomExerciseRow {
  id: string;
  name: string;
  primary_muscle: MuscleGroup;
  secondary_muscles_json: string;
  equipment: string;
  is_bodyweight: number;
  archived_at: string | null;
}

let idCounter = 0;

function nextCustomExerciseId(): string {
  idCounter += 1;
  return `custom-${Date.now().toString(36)}-${idCounter.toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 7)}`;
}

function mapCustomExerciseRow(row: CustomExerciseRow): Exercise {
  let secondaryMuscles: MuscleGroup[] = [];
  try {
    const parsed = JSON.parse(row.secondary_muscles_json);
    if (Array.isArray(parsed)) {
      secondaryMuscles = parsed as MuscleGroup[];
    }
  } catch {
    secondaryMuscles = [];
  }

  return {
    id: row.id,
    name: row.name,
    primaryMuscle: row.primary_muscle,
    secondaryMuscles,
    equipment: row.equipment,
    isBodyweight: row.is_bodyweight === 1,
    isCustom: true,
    archivedAt: row.archived_at,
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

export function createSqliteRepository(executor: SqlExecutor): MuscleLabRepository {
  let initPromise: Promise<void> | null = null;

  function ensureInit(): Promise<void> {
    if (!initPromise) {
      initPromise = runMigrations(executor).catch((error) => {
        initPromise = null;
        throw error;
      });
    }
    return initPromise;
  }

  async function readSettings(query: Pick<SqlExecutor, 'getFirst'>): Promise<AppSettings> {
    const row = await query.getFirst<SettingsRow>(
      'SELECT preferred_unit, default_rest_seconds, sound_enabled, haptics_enabled FROM settings WHERE id = 1;'
    );
    if (!row) {
      return { ...DEFAULT_SETTINGS };
    }
    return {
      preferredUnit: row.preferred_unit,
      defaultRestSeconds: row.default_rest_seconds,
      soundEnabled: row.sound_enabled === 1,
      hapticsEnabled: row.haptics_enabled === 1,
    };
  }

  async function getSettings(): Promise<AppSettings> {
    await ensureInit();
    return readSettings(executor);
  }

  async function getCustomExercise(id: string): Promise<Exercise | null> {
    await ensureInit();
    const row = await executor.getFirst<CustomExerciseRow>(
      'SELECT id, name, primary_muscle, secondary_muscles_json, equipment, is_bodyweight, archived_at FROM custom_exercises WHERE id = ?;',
      [id]
    );
    return row ? mapCustomExerciseRow(row) : null;
  }

  return {
    async init() {
      await ensureInit();
    },

    getSettings,

    async updateSettings(patch) {
      await ensureInit();
      return executor.withTransaction(async (txn) => {
        const current = await readSettings(txn);
        const next = validateSettingsUpdate(current, patch);
        await txn.run(
          `UPDATE settings
           SET preferred_unit = ?, default_rest_seconds = ?, sound_enabled = ?, haptics_enabled = ?
           WHERE id = 1;`,
          [
            next.preferredUnit,
            next.defaultRestSeconds,
            next.soundEnabled ? 1 : 0,
            next.hapticsEnabled ? 1 : 0,
          ]
        );
        return next;
      });
    },

    async listCustomExercises(options?: ListCustomExercisesOptions) {
      await ensureInit();
      const includeArchived = Boolean(options?.includeArchived);
      const sql = includeArchived
        ? 'SELECT id, name, primary_muscle, secondary_muscles_json, equipment, is_bodyweight, archived_at FROM custom_exercises ORDER BY created_at DESC, id ASC;'
        : 'SELECT id, name, primary_muscle, secondary_muscles_json, equipment, is_bodyweight, archived_at FROM custom_exercises WHERE archived_at IS NULL ORDER BY created_at DESC, id ASC;';
      const rows = await executor.getAll<CustomExerciseRow>(sql);
      return rows.map(mapCustomExerciseRow);
    },

    getCustomExercise,

    async createCustomExercise(input: CustomExerciseInput) {
      await ensureInit();
      const normalized = validateCustomExerciseInput(input);
      const id = nextCustomExerciseId();
      const now = new Date().toISOString();

      await executor.run(
        `INSERT INTO custom_exercises (
          id, name, primary_muscle, secondary_muscles_json, equipment, is_bodyweight, created_at, updated_at, archived_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL);`,
        [
          id,
          normalized.name,
          normalized.primaryMuscle,
          JSON.stringify(normalized.secondaryMuscles),
          normalized.equipment,
          normalized.isBodyweight ? 1 : 0,
          now,
          now,
        ]
      );

      return {
        id,
        name: normalized.name,
        primaryMuscle: normalized.primaryMuscle,
        secondaryMuscles: normalized.secondaryMuscles,
        equipment: normalized.equipment,
        isBodyweight: normalized.isBodyweight,
        isCustom: true,
        archivedAt: null,
      };
    },

    async updateCustomExercise(id: string, input: CustomExerciseInput) {
      await ensureInit();
      const existing = await getCustomExercise(id);
      if (!existing) {
        throw new Error(`Custom Exercise not found: ${id}`);
      }
      const normalized = validateCustomExerciseInput(input);
      const now = new Date().toISOString();

      await executor.run(
        `UPDATE custom_exercises
         SET name = ?, primary_muscle = ?, secondary_muscles_json = ?, equipment = ?, is_bodyweight = ?, updated_at = ?
         WHERE id = ?;`,
        [
          normalized.name,
          normalized.primaryMuscle,
          JSON.stringify(normalized.secondaryMuscles),
          normalized.equipment,
          normalized.isBodyweight ? 1 : 0,
          now,
          id,
        ]
      );

      return {
        ...existing,
        name: normalized.name,
        primaryMuscle: normalized.primaryMuscle,
        secondaryMuscles: normalized.secondaryMuscles,
        equipment: normalized.equipment,
        isBodyweight: normalized.isBodyweight,
      };
    },

    async archiveCustomExercise(id: string) {
      await ensureInit();
      const existing = await getCustomExercise(id);
      if (!existing) {
        throw new Error(`Custom Exercise not found: ${id}`);
      }
      if (existing.archivedAt !== null) {
        return existing;
      }
      const now = new Date().toISOString();
      await executor.run(
        'UPDATE custom_exercises SET archived_at = ?, updated_at = ? WHERE id = ?;',
        [now, now, id]
      );
      return {
        ...existing,
        archivedAt: now,
      };
    },

    async getFavoriteExerciseIds() {
      await ensureInit();
      const rows = await executor.getAll<{ exercise_id: string }>(
        'SELECT exercise_id FROM favorite_exercises ORDER BY created_at ASC, exercise_id ASC;'
      );
      return rows.map((row) => row.exercise_id);
    },

    async toggleFavoriteExercise(exerciseId: string) {
      await ensureInit();
      const trimmed = exerciseId.trim();
      if (!trimmed) {
        throw new Error('Exercise ID is required.');
      }

      return executor.withTransaction(async (txn) => {
        const existing = await txn.getFirst<{ exercise_id: string }>(
          'SELECT exercise_id FROM favorite_exercises WHERE exercise_id = ?;',
          [trimmed]
        );
        if (existing) {
          await txn.run('DELETE FROM favorite_exercises WHERE exercise_id = ?;', [trimmed]);
          return false;
        }
        await txn.run(
          'INSERT INTO favorite_exercises (exercise_id, created_at) VALUES (?, ?);',
          [trimmed, new Date().toISOString()]
        );
        return true;
      });
    },
  };
}
