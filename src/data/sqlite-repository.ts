import { validateBackup } from '../domain/backup.ts';
import {
  defaultAvailablePlates,
  parseAvailablePlates,
} from '../domain/plates.ts';
import { convertWeight } from '../domain/progression.ts';
import {
  validateBodyMeasurement,
  type BodyMeasurementEntry,
} from '../domain/measurements.ts';
import { planCsvImport } from '../domain/csv-import.ts';
import { editHistory } from '../domain/history.ts';
import {
  routineEntries,
  validateRoutine,
  type Routine,
} from '../domain/routines.ts';
import { validateRest, type RestTimer } from '../domain/rest.ts';
import {
  isBuiltinExerciseId,
  validateCustomExerciseInput,
} from '../domain/exercises.ts';
import {
  computeSessionDurationSeconds,
  mergeSetPatch,
  normalizeSessionName,
  validateAddExerciseEntryInput,
  validateIsoTimestamp,
  validateReorderEntryIds,
  validateReplaceExerciseEntryInput,
  validateSetState,
  validateSettingsUpdate,
  validateWarmupSetInputs,
  validateWeightUnit,
} from '../domain/sessions.ts';
import {
  DEFAULT_SETTINGS,
  type AddExerciseEntryInput,
  type AddSetInput,
  type AppSettings,
  type AutoStartRestMode,
  type CustomExerciseInput,
  type Exercise,
  type ExerciseEntry,
  type MeasurementUnit,
  type MuscleGroup,
  type PrependWarmupSetsOptions,
  type ReplaceExerciseEntryInput,
  type Session,
  type SessionSet,
  type SessionStatus,
  type SetCategory,
  type SetUpdatePatch,
  type StartSessionInput,
  type WarmupSetInput,
  type WeightUnit,
} from '../domain/types.ts';
import { insertCustomExercise, runMigrations } from './migrations.ts';
import type {
  ListCustomExercisesOptions,
  MuscleLabRepository,
  SqlBindValue,
  SqlExecutor,
  SqlQueryExecutor,
} from './types.ts';

interface SettingsRow {
  preferred_unit: WeightUnit;
  default_rest_seconds: number;
  sound_enabled: number;
  haptics_enabled: number;
  show_set_delete_button: number;
  keep_screen_awake: number;
  auto_start_rest_mode: AutoStartRestMode;
  measurement_unit: MeasurementUnit;
  last_backup_at: string | null;
  available_plates_json: string | null;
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

interface SessionRow {
  id: string;
  status: SessionStatus;
  started_at: string;
  completed_at: string | null;
  duration_seconds: number | null;
  note: string;
  routine_name: string | null;
}

interface ExerciseEntryRow {
  id: string;
  session_id: string;
  exercise_id: string;
  exercise_name: string;
  source_log_id: string | null;
  note: string | null;
  unit: WeightUnit;
  entry_order: number;
}

interface SessionSetRow {
  id: string;
  exercise_entry_id: string;
  set_order: number;
  source_set_number: number | null;
  weight: number | null;
  reps: number | null;
  category: SetCategory;
  completed: number;
}

let idCounter = 0;

function nextId(prefix: string): string {
  idCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${idCounter.toString(36)}-${Math.random()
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

function mapSetRow(row: SessionSetRow): SessionSet {
  return {
    id: row.id,
    exerciseEntryId: row.exercise_entry_id,
    setOrder: row.set_order,
    ...(row.source_set_number != null && {
      sourceSetNumber: row.source_set_number,
    }),
    weight: row.weight,
    reps: row.reps,
    category: row.category,
    completed: row.completed === 1,
  };
}

function* idBatches(rows: { id: string }[]) {
  const size = 500;
  for (let i = 0; i < rows.length; i += size) {
    yield rows.slice(i, i + size).map((row) => row.id);
  }
}

async function hydrateSessions(
  query: SqlQueryExecutor,
  sessionRows: SessionRow[]
): Promise<Session[]> {
  if (sessionRows.length === 0) return [];

  const entryRows: ExerciseEntryRow[] = [];
  for (const sessionIds of idBatches(sessionRows)) {
    const rows = await query.getAll<ExerciseEntryRow>(
      `SELECT *
       FROM exercise_entries
       WHERE session_id IN (${sessionIds.map(() => '?').join(', ')})
       ORDER BY entry_order ASC, id ASC;`,
      sessionIds
    );
    for (const row of rows) entryRows.push(row);
  }

  const setsByEntryId = new Map<string, SessionSet[]>();
  for (const entryIds of idBatches(entryRows)) {
    const setRows = await query.getAll<SessionSetRow>(
      `SELECT *
       FROM session_sets
       WHERE exercise_entry_id IN (${entryIds.map(() => '?').join(', ')})
       ORDER BY set_order ASC, id ASC;`,
      entryIds
    );
    for (const row of setRows) {
      const list = setsByEntryId.get(row.exercise_entry_id) ?? [];
      list.push(mapSetRow(row));
      setsByEntryId.set(row.exercise_entry_id, list);
    }
  }

  const entriesBySessionId = new Map<string, ExerciseEntry[]>();
  for (const row of entryRows) {
    const list = entriesBySessionId.get(row.session_id) ?? [];
    list.push({
      id: row.id,
      sessionId: row.session_id,
      exerciseId: row.exercise_id,
      exerciseName: row.exercise_name,
      ...(row.source_log_id && { sourceLogId: row.source_log_id }),
      ...(row.note != null && { note: row.note }),
      unit: row.unit,
      entryOrder: row.entry_order,
      sets: setsByEntryId.get(row.id) ?? [],
    });
    entriesBySessionId.set(row.session_id, list);
  }

  return sessionRows.map((row) => ({
    id: row.id,
    status: row.status,
    startedAt: row.started_at,
    completedAt: row.completed_at,
    durationSeconds: row.duration_seconds,
    note: row.note,
    routineName: row.routine_name,
    entries: entriesBySessionId.get(row.id) ?? [],
  }));
}

async function readSessionById(
  query: SqlQueryExecutor,
  sessionId: string
): Promise<Session | null> {
  const row = await query.getFirst<SessionRow>(
    `SELECT id, status, started_at, completed_at, duration_seconds, note, routine_name
     FROM sessions
     WHERE id = ?;`,
    [sessionId]
  );
  if (!row) return null;
  const [hydrated] = await hydrateSessions(query, [row]);
  return hydrated ?? null;
}

function requireActive(status: SessionStatus) {
  if (status !== 'in_progress')
    throw Error('Only an in-progress Active Session can be modified.');
}

async function requireActiveSession(query: SqlQueryExecutor, sessionId: string) {
  const session = await query.getFirst<{ status: SessionStatus }>(
    'SELECT status FROM sessions WHERE id = ?;',
    [sessionId]
  );
  if (!session) throw new Error(`Session not found: ${sessionId}`);
  requireActive(session.status);
}

async function requireActiveSet(query: SqlQueryExecutor, setId: string) {
  const row = await query.getFirst<SessionSetRow & { status: SessionStatus }>(
    `SELECT t.*, s.status FROM session_sets t
     JOIN exercise_entries e ON e.id = t.exercise_entry_id
     JOIN sessions s ON s.id = e.session_id WHERE t.id = ?;`,
    [setId]
  );
  if (!row) throw new Error(`Set not found: ${setId}`);
  requireActive(row.status);
  return row;
}

async function requireActiveEntry(query: SqlQueryExecutor, entryId: string) {
  const row = await query.getFirst<ExerciseEntryRow & { status: SessionStatus }>(
    `SELECT e.*, s.status FROM exercise_entries e
     JOIN sessions s ON s.id = e.session_id WHERE e.id = ?;`,
    [entryId]
  );
  if (!row) throw new Error(`Exercise Entry not found: ${entryId}`);
  requireActive(row.status);
  return row;
}

async function readActiveEntry(
  query: SqlQueryExecutor,
  entryId: string
): Promise<ExerciseEntry> {
  const row = await requireActiveEntry(query, entryId);
  const setRows = await query.getAll<SessionSetRow>(
    `SELECT *
     FROM session_sets
     WHERE exercise_entry_id = ?
     ORDER BY set_order ASC, id ASC;`,
    [entryId]
  );
  return {
    id: row.id,
    sessionId: row.session_id,
    exerciseId: row.exercise_id,
    exerciseName: row.exercise_name,
    ...(row.source_log_id && { sourceLogId: row.source_log_id }),
    ...(row.note != null && { note: row.note }),
    unit: row.unit,
    entryOrder: row.entry_order,
    sets: setRows.map(mapSetRow),
  };
}

async function readBodyMeasurements(
  query: SqlQueryExecutor
): Promise<BodyMeasurementEntry[]> {
  const rows = await query.getAll<{
    id: string;
    measured_at: string;
    bodyweight_kg: number | null;
    body_fat_percent: number | null;
    measurements_cm_json: string;
    note: string;
  }>(
    'SELECT * FROM body_measurements ORDER BY julianday(measured_at) DESC, rowid'
  );
  return rows.map((row) => ({
    id: row.id,
    measuredAt: row.measured_at,
    bodyweightKg: row.bodyweight_kg,
    bodyFatPercent: row.body_fat_percent,
    measurementsCm: JSON.parse(row.measurements_cm_json),
    note: row.note,
  }));
}

async function writeBodyMeasurement(
  txn: SqlQueryExecutor,
  entry: BodyMeasurementEntry
) {
  await txn.run(
    `INSERT INTO body_measurements VALUES(?,?,?,?,?,?)
     ON CONFLICT(id) DO UPDATE SET
       measured_at=excluded.measured_at,
       bodyweight_kg=excluded.bodyweight_kg,
       body_fat_percent=excluded.body_fat_percent,
       measurements_cm_json=excluded.measurements_cm_json,
       note=excluded.note`,
    [
      entry.id,
      entry.measuredAt,
      entry.bodyweightKg,
      entry.bodyFatPercent,
      JSON.stringify(entry.measurementsCm),
      entry.note,
    ]
  );
}

async function readRoutines(query: SqlQueryExecutor) {
  const rows = await query.getAll<{ id: string; name: string }>(
    'SELECT id,name FROM routines ORDER BY rowid'
  );
  const items = await query.getAll<
    Routine['items'][number] & { routineId: string }
  >(
    'SELECT routine_id AS routineId,exercise_id AS exerciseId,exercise_name AS exerciseName,target FROM routine_items ORDER BY position'
  );
  return rows.map((r) => ({
    ...r,
    items: items
      .filter((i) => i.routineId === r.id)
      .map(({ exerciseId, exerciseName, target }) => ({
        exerciseId,
        exerciseName,
        target,
      })),
  }));
}
async function importContext(query: SqlQueryExecutor) {
  const custom = await query.getAll<CustomExerciseRow>(
    'SELECT * FROM custom_exercises ORDER BY created_at DESC,id ASC'
  );
  const keys = await query.getAll<{ source_key: string; session_id: string }>(
    'SELECT * FROM import_keys ORDER BY rowid'
  );
  return {
    customExercises: custom.map(mapCustomExerciseRow),
    importKeys: keys.map((k): [string, string] => [k.source_key, k.session_id]),
  };
}

async function insertBatch(
  txn: SqlQueryExecutor,
  table: string,
  rows: readonly (readonly SqlBindValue[])[]
) {
  if (!rows.length) return;
  const cols = rows[0].length;
  const placeholders = `(${Array(cols).fill('?').join(',')})`;
  const chunkSize = Math.max(1, Math.floor(800 / cols));
  for (let i = 0; i < rows.length; i += chunkSize) {
    const slice = rows.slice(i, i + chunkSize);
    const values = Array(slice.length).fill(placeholders).join(',');
    const params: SqlBindValue[] = [];
    for (const row of slice) {
      for (const value of row) params.push(value);
    }
    await txn.run(`INSERT INTO ${table} VALUES ${values}`, params);
  }
}

async function insertData(
  txn: SqlQueryExecutor,
  data: Omit<
    import('../domain/csv-import.ts').ImportPlan,
    'duplicates' | 'unitAssumed'
  > & {
    routines?: Routine[];
  }
) {
  const now = Date.now();
  await insertBatch(
    txn,
    'custom_exercises',
    data.customExercises.map((e, i) => {
      const created = new Date(now - i).toISOString();
      return [
        e.id,
        e.name,
        e.primaryMuscle,
        JSON.stringify(e.secondaryMuscles),
        e.equipment,
        Number(e.isBodyweight),
        created,
        created,
        e.archivedAt,
      ];
    })
  );
  for (const r of data.routines ?? []) await writeRoutine(txn, r);
  await insertBatch(
    txn,
    'sessions',
    data.sessions.map((s) => [
      s.id,
      s.status,
      s.startedAt,
      s.completedAt,
      s.durationSeconds,
      s.note,
      s.routineName,
    ])
  );
  await insertEntries(
    txn,
    data.sessions.flatMap((s) => s.entries)
  );
  await insertBatch(txn, 'import_keys', data.importKeys);
}
async function writeSettings(txn: SqlQueryExecutor, s: AppSettings) {
  await txn.run(
    `UPDATE settings SET preferred_unit=?, default_rest_seconds=?, sound_enabled=?,
      haptics_enabled=?, show_set_delete_button=?, keep_screen_awake=?,
      auto_start_rest_mode=?, measurement_unit=?, last_backup_at=?,
      available_plates_json=? WHERE id=1`,
    [
      s.preferredUnit,
      s.defaultRestSeconds,
      Number(s.soundEnabled),
      Number(s.hapticsEnabled),
      Number(s.showSetDeleteButton),
      Number(s.keepScreenAwake),
      s.autoStartRestMode,
      s.measurementUnit,
      s.lastBackupAt,
      JSON.stringify(s.availablePlates),
    ]
  );
}
async function writeRoutine(txn: SqlQueryExecutor, r: Routine) {
  validateRoutine(r);
  await txn.run(
    'INSERT INTO routines(id,name) VALUES(?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name',
    [r.id, r.name]
  );
  await txn.run('DELETE FROM routine_items WHERE routine_id=?', [r.id]);
  await insertBatch(
    txn,
    'routine_items',
    r.items.map((item, i) => [
      r.id,
      i,
      item.exerciseId,
      item.exerciseName,
      item.target,
    ])
  );
}

async function removeEntries(txn: SqlQueryExecutor, id: string) {
  await txn.run(
    'DELETE FROM session_sets WHERE exercise_entry_id IN (SELECT id FROM exercise_entries WHERE session_id=?)',
    [id]
  );
  await txn.run('DELETE FROM exercise_entries WHERE session_id=?', [id]);
}

async function insertEntries(txn: SqlQueryExecutor, entries: ExerciseEntry[]) {
  await insertBatch(
    txn,
    'exercise_entries',
    entries.map((e) => [
      e.id,
      e.sessionId,
      e.exerciseId,
      e.exerciseName,
      e.unit,
      e.entryOrder,
      e.sourceLogId ?? null,
      e.note ?? null,
    ])
  );
  const setRows: (readonly SqlBindValue[])[] = [];
  for (const e of entries) {
    for (const s of e.sets) {
      setRows.push([
        s.id,
        e.id,
        s.setOrder,
        s.weight,
        s.reps,
        s.category,
        Number(s.completed),
        s.sourceSetNumber ?? null,
      ]);
    }
  }
  await insertBatch(txn, 'session_sets', setRows);
}
export function createSqliteRepository(
  executor: SqlExecutor
): MuscleLabRepository {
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

  async function readSettings(
    query: Pick<SqlExecutor, 'getFirst'>
  ): Promise<AppSettings> {
    const row = await query.getFirst<SettingsRow>(
      'SELECT * FROM settings WHERE id = 1;'
    );
    if (!row) {
      return {
        ...DEFAULT_SETTINGS,
        availablePlates: defaultAvailablePlates(),
      };
    }
    return {
      preferredUnit: row.preferred_unit,
      defaultRestSeconds: Math.min(3600, Math.max(1, row.default_rest_seconds)),
      soundEnabled: row.sound_enabled === 1,
      hapticsEnabled: row.haptics_enabled === 1,
      showSetDeleteButton: row.show_set_delete_button === 1,
      keepScreenAwake: row.keep_screen_awake === 1,
      autoStartRestMode: row.auto_start_rest_mode,
      measurementUnit: row.measurement_unit,
      lastBackupAt: row.last_backup_at,
      availablePlates: parseAvailablePlates(row.available_plates_json),
    };
  }

  async function getSettings(): Promise<AppSettings> {
    await ensureInit();
    return readSettings(executor);
  }

  async function readCustomExercise(
    query: Pick<SqlExecutor, 'getFirst'>,
    id: string
  ): Promise<Exercise | null> {
    const row = await query.getFirst<CustomExerciseRow>(
      'SELECT id, name, primary_muscle, secondary_muscles_json, equipment, is_bodyweight, archived_at FROM custom_exercises WHERE id = ?;',
      [id]
    );
    return row ? mapCustomExerciseRow(row) : null;
  }

  async function getCustomExercise(id: string): Promise<Exercise | null> {
    await ensureInit();
    return readCustomExercise(executor, id);
  }

  async function readExerciseNotes(
    query: Pick<SqlExecutor, 'getAll'>
  ): Promise<Record<string, string>> {
    const rows = await query.getAll<{ exercise_id: string; note: string }>(
      'SELECT exercise_id, note FROM exercise_notes;'
    );
    return Object.fromEntries(
      rows.filter((r) => r.note.length > 0).map((r) => [r.exercise_id, r.note])
    );
  }

  return {
    async init() {
      await ensureInit();
    },

    async exportBackup() {
      await ensureInit();
      return executor.withTransaction(async (txn) => {
        const rows = await txn.getAll<SessionRow>(
          'SELECT * FROM sessions ORDER BY rowid'
        );
        const favorites = await txn.getAll<{ exercise_id: string }>(
          'SELECT exercise_id FROM favorite_exercises ORDER BY created_at,exercise_id'
        );
        const deletedBuiltins = await txn.getAll<{ exercise_id: string }>(
          'SELECT exercise_id FROM deleted_builtin_exercises ORDER BY deleted_at,exercise_id'
        );
        const durations = await txn.getAll<{
          exercise_id: string;
          seconds: number;
        }>('SELECT * FROM rest_durations');
        return validateBackup({
          app: 'Muscle Lab',
          version: 2,
          exportedAt: new Date().toISOString(),
          settings: await readSettings(txn),
          favoriteExerciseIds: favorites.map((f) => f.exercise_id),
          deletedBuiltinExerciseIds: deletedBuiltins.map((d) => d.exercise_id),
          restDurations: Object.fromEntries(
            durations.map((d) => [d.exercise_id, d.seconds])
          ),
          exerciseNotes: await readExerciseNotes(txn),
          sessions: await hydrateSessions(txn, rows),
          bodyMeasurements: await readBodyMeasurements(txn),
          routines: await readRoutines(txn),
          ...(await importContext(txn)),
        });
      });
    },
    async restoreBackup(raw) {
      const data = validateBackup(raw);
      await ensureInit();
      await executor.withTransaction(async (txn) => {
        await txn.exec(
          'DELETE FROM rest_timer; DELETE FROM rest_durations; DELETE FROM exercise_notes; DELETE FROM import_keys; DELETE FROM session_sets; DELETE FROM exercise_entries; DELETE FROM sessions; DELETE FROM routine_items; DELETE FROM routines; DELETE FROM custom_exercises; DELETE FROM favorite_exercises; DELETE FROM deleted_builtin_exercises; DELETE FROM body_measurements;'
        );
        await writeSettings(txn, data.settings);
        await insertData(txn, data);
        await insertBatch(
          txn,
          'body_measurements',
          data.bodyMeasurements.map((entry) => [
            entry.id,
            entry.measuredAt,
            entry.bodyweightKg,
            entry.bodyFatPercent,
            JSON.stringify(entry.measurementsCm),
            entry.note,
          ])
        );
        const now = Date.now();
        await insertBatch(
          txn,
          'favorite_exercises',
          data.favoriteExerciseIds.map((id, i) => [
            id,
            new Date(now + i).toISOString(),
          ])
        );
        await insertBatch(
          txn,
          'deleted_builtin_exercises',
          data.deletedBuiltinExerciseIds.map((id, i) => [
            id,
            new Date(now + i).toISOString(),
          ])
        );
        await insertBatch(
          txn,
          'rest_durations',
          Object.entries(data.restDurations)
        );
        await insertBatch(
          txn,
          'exercise_notes',
          Object.entries(data.exerciseNotes).map(([exerciseId, note], i) => [
            exerciseId,
            note,
            new Date(now + i).toISOString(),
          ])
        );
      });
    },
    async importCsv(text, commit = false, defaultUnit?: WeightUnit) {
      await ensureInit();
      return executor.withTransaction(async (txn) => {
        const plan = planCsvImport(text, await importContext(txn), defaultUnit);
        if (commit) await insertData(txn, plan);
        return plan;
      });
    },
    getSettings,

    async updateSettings(patch) {
      await ensureInit();
      return executor.withTransaction(async (txn) => {
        const current = await readSettings(txn);
        const next = validateSettingsUpdate(current, patch);
        await writeSettings(txn, next);
        if (next.preferredUnit !== current.preferredUnit) {
          const activeRow = await txn.getFirst<SessionRow>(
            "SELECT id, status, started_at, completed_at, duration_seconds, note, routine_name FROM sessions WHERE status = 'in_progress' LIMIT 1;"
          );
          if (activeRow) {
            const [active] = await hydrateSessions(txn, [activeRow]);
            for (const entry of active?.entries ?? []) {
              if (entry.unit === next.preferredUnit) continue;
              for (const set of entry.sets) {
                if (set.weight === null) continue;
                const weight = convertWeight(
                  set.weight,
                  entry.unit,
                  next.preferredUnit
                );
                validateSetState({ ...set, weight });
                await txn.run(
                  'UPDATE session_sets SET weight = ? WHERE id = ?;',
                  [weight, set.id]
                );
              }
              await txn.run(
                'UPDATE exercise_entries SET unit = ? WHERE id = ?;',
                [next.preferredUnit, entry.id]
              );
            }
          }
        }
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
      const exercise = {
        ...validateCustomExerciseInput(input),
        id: nextId('custom'),
        isCustom: true,
        archivedAt: null,
      };
      await executor.withTransaction((txn) =>
        insertCustomExercise(txn, exercise, new Date().toISOString())
      );
      return exercise;
    },

    async updateCustomExercise(id: string, input: CustomExerciseInput) {
      await ensureInit();
      const normalized = validateCustomExerciseInput(input);
      return executor.withTransaction(async (txn) => {
        const existing = await readCustomExercise(txn, id);
        if (!existing) {
          throw new Error(`Custom Exercise not found: ${id}`);
        }
        const now = new Date().toISOString();

        await txn.run(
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
      });
    },

    async archiveCustomExercise(id: string) {
      await ensureInit();
      return executor.withTransaction(async (txn) => {
        const existing = await readCustomExercise(txn, id);
        if (!existing) {
          throw new Error(`Custom Exercise not found: ${id}`);
        }
        if (existing.archivedAt !== null) {
          return existing;
        }
        const now = new Date().toISOString();
        await txn.run(
          'UPDATE custom_exercises SET archived_at = ?, updated_at = ? WHERE id = ?;',
          [now, now, id]
        );
        return {
          ...existing,
          archivedAt: now,
        };
      });
    },

    async restoreCustomExercise(id) {
      await ensureInit();
      return executor.withTransaction(async (txn) => {
        const row = await txn.getFirst<CustomExerciseRow>(
          'UPDATE custom_exercises SET archived_at = NULL, updated_at = ? WHERE id = ? RETURNING *;',
          [new Date().toISOString(), id]
        );
        if (!row) throw new Error(`Custom Exercise not found: ${id}`);
        return mapCustomExerciseRow(row);
      });
    },

    async listDeletedBuiltinExerciseIds() {
      await ensureInit();
      const rows = await executor.getAll<{ exercise_id: string }>(
        'SELECT exercise_id FROM deleted_builtin_exercises ORDER BY deleted_at ASC, exercise_id ASC;'
      );
      return rows.map((row) => row.exercise_id);
    },

    async deleteBuiltinExercise(exerciseId: string) {
      await ensureInit();
      const trimmed = exerciseId.trim();
      if (!isBuiltinExerciseId(trimmed)) {
        throw new Error(`Built-in Exercise not found: ${exerciseId}`);
      }
      await executor.withTransaction((txn) =>
        txn.run(
          'INSERT OR IGNORE INTO deleted_builtin_exercises (exercise_id, deleted_at) VALUES (?, ?);',
          [trimmed, new Date().toISOString()]
        )
      );
    },

    async restoreBuiltinExercise(exerciseId) {
      await ensureInit();
      const trimmed = exerciseId.trim();
      if (!isBuiltinExerciseId(trimmed)) {
        throw new Error(`Built-in Exercise not found: ${exerciseId}`);
      }
      await executor.withTransaction((txn) =>
        txn.run(
          'DELETE FROM deleted_builtin_exercises WHERE exercise_id = ?;',
          [trimmed]
        )
      );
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
          await txn.run(
            'DELETE FROM favorite_exercises WHERE exercise_id = ?;',
            [trimmed]
          );
          return false;
        }
        await txn.run(
          'INSERT INTO favorite_exercises (exercise_id, created_at) VALUES (?, ?);',
          [trimmed, new Date().toISOString()]
        );
        return true;
      });
    },

    async getActiveSession() {
      await ensureInit();
      const row = await executor.getFirst<SessionRow>(
        `SELECT id, status, started_at, completed_at, duration_seconds, note, routine_name
         FROM sessions
         WHERE status = 'in_progress'
         LIMIT 1;`
      );
      if (!row) return null;
      const [hydrated] = await hydrateSessions(executor, [row]);
      return hydrated ?? null;
    },

    async listBodyMeasurements() {
      await ensureInit();
      return readBodyMeasurements(executor);
    },
    async saveBodyMeasurement(input) {
      const saved = validateBodyMeasurement({
        ...input,
        id: input.id || nextId('measurement'),
      });
      await ensureInit();
      await executor.withTransaction((txn) => writeBodyMeasurement(txn, saved));
      return saved;
    },
    async deleteBodyMeasurement(id) {
      await ensureInit();
      await executor.withTransaction((txn) =>
        txn.run('DELETE FROM body_measurements WHERE id=?', [id])
      );
    },

    async listRoutines() {
      await ensureInit();
      return readRoutines(executor);
    },
    async saveRoutine(r) {
      await ensureInit();
      const saved = {
        ...r,
        id: r.id || nextId('routine'),
        name: r.name.trim(),
      };
      await executor.withTransaction((txn) => writeRoutine(txn, saved));
      return saved;
    },
    async deleteRoutine(id) {
      await ensureInit();
      await executor.withTransaction(async (txn) => {
        await txn.run('DELETE FROM routine_items WHERE routine_id=?', [id]);
        await txn.run('DELETE FROM routines WHERE id=?', [id]);
      });
    },
    async getRestTimer() {
      await ensureInit();
      const timer = await executor.getFirst<RestTimer>(
        'SELECT entry_id AS entryId,end_time AS endTime,seconds,notification_id AS notificationId FROM rest_timer'
      );
      return timer && { ...timer };
    },
    async restDurations() {
      await ensureInit();
      const rows = await executor.getAll<{
        exercise_id: string;
        seconds: number;
      }>('SELECT * FROM rest_durations');
      return Object.fromEntries(rows.map((r) => [r.exercise_id, r.seconds]));
    },
    async clearRestDuration(exerciseId) {
      await ensureInit();
      await executor.withTransaction((txn) =>
        txn.run('DELETE FROM rest_durations WHERE exercise_id = ?;', [
          exerciseId,
        ])
      );
    },
    async clearAllRestDurations() {
      await ensureInit();
      await executor.withTransaction((txn) =>
        txn.run('DELETE FROM rest_durations;')
      );
    },
    async setRestTimer(timer, remember = false) {
      await ensureInit();
      await executor.withTransaction(async (txn) => {
        await txn.run('DELETE FROM rest_timer');
        if (!timer) return;
        validateRest(timer);
        const entry = await txn.getFirst<{ exercise_id: string }>(
          "SELECT exercise_id FROM exercise_entries e JOIN sessions s ON e.session_id=s.id WHERE s.status='in_progress' AND e.id=?",
          [timer.entryId]
        );
        if (!entry)
          throw Error('Rest Timer requires an active Exercise Entry.');
        await txn.run('INSERT INTO rest_timer VALUES(1,?,?,?,?)', [
          timer.entryId,
          timer.endTime,
          timer.seconds,
          timer.notificationId,
        ]);
        if (remember)
          await txn.run('INSERT OR REPLACE INTO rest_durations VALUES(?,?)', [
            entry.exercise_id,
            timer.seconds,
          ]);
      });
    },
    async editCompletedSession(session) {
      await ensureInit();
      return executor.withTransaction(async (txn) => {
        const next = editHistory(
          await readSessionById(txn, session.id),
          session
        );
        await removeEntries(txn, session.id);
        try {
          await insertEntries(txn, next.entries);
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          if (message.includes('exercise_entries.id')) {
            throw new Error('Duplicate or missing Exercise Entry ID.');
          }
          if (message.includes('session_sets.id')) {
            throw new Error('Duplicate or missing Set ID.');
          }
          throw err;
        }
        await txn.run('UPDATE sessions SET note=?, routine_name=? WHERE id=?', [
          next.note,
          next.routineName,
          session.id,
        ]);
        return next;
      });
    },
    async deleteCompletedSession(id) {
      await ensureInit();
      await executor.withTransaction(async (txn) => {
        if ((await readSessionById(txn, id))?.status !== 'completed')
          throw Error('Completed Session required.');
        await txn.run('DELETE FROM import_keys WHERE session_id=?', [id]);
        await removeEntries(txn, id);
        await txn.run('DELETE FROM sessions WHERE id=?', [id]);
      });
    },
    async listCompletedSessions() {
      await ensureInit();
      const rows = await executor.getAll<SessionRow>(
        `SELECT id, status, started_at, completed_at, duration_seconds, note, routine_name
         FROM sessions
         WHERE status = 'completed'
         ORDER BY julianday(COALESCE(completed_at, started_at)) DESC, id DESC;`
      );
      return hydrateSessions(executor, rows);
    },

    async startActiveSession(input: StartSessionInput = {}) {
      await ensureInit();
      return executor.withTransaction(async (txn) => {
        const existing = await txn.getFirst<{ id: string }>(
          "SELECT id FROM sessions WHERE status = 'in_progress' LIMIT 1;"
        );
        if (existing) {
          throw new Error('An Active Session is already in progress.');
        }

        const id = nextId('session');
        const startedAt =
          input.startedAt !== undefined
            ? validateIsoTimestamp(input.startedAt, 'Session start')
            : new Date().toISOString();
        const routineName =
          input.routine?.name.trim() || input.routineName?.trim() || null;

        await txn.run(
          `INSERT INTO sessions (id, status, started_at, completed_at, duration_seconds, note, routine_name)
           VALUES (?, 'in_progress', ?, NULL, NULL, '', ?);`,
          [id, startedAt, routineName]
        );

        const entries = input.routine
          ? routineEntries(
              input.routine,
              id,
              (await readSettings(txn)).preferredUnit,
              nextId,
              await readExerciseNotes(txn)
            )
          : [];
        await insertEntries(txn, entries);
        return {
          id,
          status: 'in_progress',
          startedAt,
          completedAt: null,
          durationSeconds: null,
          note: '',
          routineName,
          entries,
        };
      });
    },

    async updateActiveSessionName(sessionId: string, name: string | null) {
      await ensureInit();
      const normalized = normalizeSessionName(name);
      await executor.withTransaction(async (txn) => {
        await requireActiveSession(txn, sessionId);
        await txn.run('UPDATE sessions SET routine_name = ? WHERE id = ?;', [
          normalized,
          sessionId,
        ]);
      });
      return normalized;
    },

    async updateExerciseEntryNote(entryId: string, note: string) {
      await ensureInit();
      await executor.withTransaction(async (txn) => {
        const existing = await requireActiveEntry(txn, entryId);
        if (note.length > 0) {
          await txn.run('UPDATE exercise_entries SET note = ? WHERE id = ?;', [
            note,
            entryId,
          ]);
          await txn.run(
            'INSERT OR REPLACE INTO exercise_notes (exercise_id, note, updated_at) VALUES (?, ?, ?);',
            [existing.exercise_id, note, new Date().toISOString()]
          );
        } else {
          await txn.run(
            'UPDATE exercise_entries SET note = NULL WHERE id = ?;',
            [entryId]
          );
          await txn.run('DELETE FROM exercise_notes WHERE exercise_id = ?;', [
            existing.exercise_id,
          ]);
        }
      });
    },

    async addExerciseEntry(sessionId: string, input: AddExerciseEntryInput) {
      await ensureInit();
      const { exerciseId, exerciseName, initialSetCount, defaultWeight } =
        validateAddExerciseEntryInput(input);

      return executor.withTransaction(async (txn) => {
        await requireActiveSession(txn, sessionId);

        const settings = await readSettings(txn);
        const unit = validateWeightUnit(input.unit ?? settings.preferredUnit);

        const maxRow = await txn.getFirst<{ max_order: number | null }>(
          'SELECT MAX(entry_order) AS max_order FROM exercise_entries WHERE session_id = ?;',
          [sessionId]
        );
        const entryOrder =
          maxRow && maxRow.max_order !== null ? maxRow.max_order + 1 : 0;

        const savedNoteRow = await txn.getFirst<{ note: string }>(
          'SELECT note FROM exercise_notes WHERE exercise_id = ?;',
          [exerciseId]
        );
        const savedNote =
          savedNoteRow && savedNoteRow.note.length > 0
            ? savedNoteRow.note
            : undefined;

        const entryId = nextId('entry');
        await txn.run(
          `INSERT INTO exercise_entries (id, session_id, exercise_id, exercise_name, unit, entry_order, note)
           VALUES (?, ?, ?, ?, ?, ?, ?);`,
          [
            entryId,
            sessionId,
            exerciseId,
            exerciseName,
            unit,
            entryOrder,
            savedNote ?? null,
          ]
        );

        const sets: SessionSet[] = [];
        for (let i = 1; i <= initialSetCount; i += 1) {
          const setId = nextId('set');
          await txn.run(
            `INSERT INTO session_sets (id, exercise_entry_id, set_order, weight, reps, category, completed)
             VALUES (?, ?, ?, ?, NULL, 'working', 0);`,
            [setId, entryId, i, defaultWeight]
          );
          sets.push({
            id: setId,
            exerciseEntryId: entryId,
            setOrder: i,
            weight: defaultWeight,
            reps: null,
            category: 'working',
            completed: false,
          });
        }

        return {
          id: entryId,
          sessionId,
          exerciseId,
          exerciseName,
          ...(savedNote ? { note: savedNote } : {}),
          unit,
          entryOrder,
          sets,
        };
      });
    },

    async replaceExerciseEntry(
      entryId: string,
      input: ReplaceExerciseEntryInput
    ) {
      await ensureInit();
      const { exerciseId, exerciseName } =
        validateReplaceExerciseEntryInput(input);
      return executor.withTransaction(async (txn) => {
        const existing = await readActiveEntry(txn, entryId);
        await txn.run('DELETE FROM rest_timer WHERE entry_id=?', [entryId]);

        const savedNoteRow = await txn.getFirst<{ note: string }>(
          'SELECT note FROM exercise_notes WHERE exercise_id = ?;',
          [exerciseId]
        );
        const savedNote =
          savedNoteRow && savedNoteRow.note.length > 0
            ? savedNoteRow.note
            : undefined;

        await txn.run(
          'UPDATE exercise_entries SET exercise_id = ?, exercise_name = ?, note = ? WHERE id = ?;',
          [exerciseId, exerciseName, savedNote ?? null, entryId]
        );

        await txn.run('DELETE FROM session_sets WHERE exercise_entry_id = ?;', [
          entryId,
        ]);

        const workingCount = existing.sets.filter(
          (set) => set.category !== 'warmup'
        ).length;
        const setCount = Math.max(1, workingCount);
        const sets: SessionSet[] = [];
        for (let i = 1; i <= setCount; i += 1) {
          const setId = nextId('set');
          await txn.run(
            `INSERT INTO session_sets (id, exercise_entry_id, set_order, weight, reps, category, completed)
             VALUES (?, ?, ?, NULL, NULL, 'working', 0);`,
            [setId, entryId, i]
          );
          sets.push({
            id: setId,
            exerciseEntryId: entryId,
            setOrder: i,
            weight: null,
            reps: null,
            category: 'working',
            completed: false,
          });
        }

        const { note: _prevNote, ...restEntry } = existing;
        return {
          ...restEntry,
          exerciseId,
          exerciseName,
          ...(savedNote ? { note: savedNote } : {}),
          sets,
        };
      });
    },

    async prependWarmupSets(
      entryId: string,
      warmups: readonly WarmupSetInput[],
      options: PrependWarmupSetsOptions = {}
    ) {
      await ensureInit();
      const validated = validateWarmupSetInputs(warmups);
      return executor.withTransaction(async (txn) => {
        const existing = await readActiveEntry(txn, entryId);
        let survivingSets = existing.sets;
        if (options.replaceExistingWarmups) {
          const removableIds = existing.sets
            .filter((s) => s.category === 'warmup' && !s.completed)
            .map((s) => s.id);
          if (removableIds.length > 0) {
            await txn.run(
              `DELETE FROM session_sets WHERE exercise_entry_id = ? AND category = 'warmup' AND completed = 0;`,
              [entryId]
            );
            const removeSet = new Set(removableIds);
            survivingSets = existing.sets.filter((s) => !removeSet.has(s.id));
          }
        }

        const inserted: SessionSet[] = [];
        for (let i = 0; i < validated.length; i += 1) {
          const setId = nextId('set');
          const setOrder = i + 1;
          await txn.run(
            `INSERT INTO session_sets (id, exercise_entry_id, set_order, weight, reps, category, completed)
             VALUES (?, ?, ?, ?, ?, 'warmup', 0);`,
            [setId, entryId, setOrder, validated[i].weight, validated[i].reps]
          );
          inserted.push({
            id: setId,
            exerciseEntryId: entryId,
            setOrder,
            weight: validated[i].weight,
            reps: validated[i].reps,
            category: 'warmup',
            completed: false,
          });
        }

        const renumberedExisting: SessionSet[] = [];
        for (let i = 0; i < survivingSets.length; i += 1) {
          const nextOrder = validated.length + i + 1;
          const set = survivingSets[i];
          await txn.run(
            'UPDATE session_sets SET set_order = ? WHERE id = ?;',
            [nextOrder, set.id]
          );
          renumberedExisting.push({ ...set, setOrder: nextOrder });
        }

        return {
          ...existing,
          sets: [...inserted, ...renumberedExisting],
        };
      });
    },

    async removeExerciseEntry(entryId: string) {
      await ensureInit();
      await executor.withTransaction(async (txn) => {
        const existing = await requireActiveEntry(txn, entryId);
        await txn.run('DELETE FROM rest_timer WHERE entry_id=?', [entryId]);

        // Explicitly delete child Sets so cleanup holds even if a driver's exclusive transaction opens without FK pragma.
        await txn.run('DELETE FROM session_sets WHERE exercise_entry_id = ?;', [
          entryId,
        ]);
        await txn.run('DELETE FROM exercise_entries WHERE id = ?;', [entryId]);

        const remaining = await txn.getAll<{ id: string }>(
          'SELECT id FROM exercise_entries WHERE session_id = ? ORDER BY entry_order ASC, id ASC;',
          [existing.session_id]
        );
        for (let i = 0; i < remaining.length; i += 1) {
          await txn.run(
            'UPDATE exercise_entries SET entry_order = ? WHERE id = ?;',
            [i, remaining[i].id]
          );
        }
      });
    },

    async reorderExerciseEntries(
      sessionId: string,
      orderedEntryIds: readonly string[]
    ) {
      await ensureInit();
      return executor.withTransaction(async (txn) => {
        await requireActiveSession(txn, sessionId);

        const currentRows = await txn.getAll<{ id: string }>(
          'SELECT id FROM exercise_entries WHERE session_id = ?;',
          [sessionId]
        );
        validateReorderEntryIds(
          new Set(currentRows.map((row) => row.id)),
          orderedEntryIds
        );

        for (let i = 0; i < orderedEntryIds.length; i += 1) {
          await txn.run(
            'UPDATE exercise_entries SET entry_order = ? WHERE id = ?;',
            [i, orderedEntryIds[i]]
          );
        }

        const updated = await readSessionById(txn, sessionId);
        if (!updated) {
          throw new Error(`Session not found: ${sessionId}`);
        }
        return updated;
      });
    },

    async updateExerciseEntryUnit(entryId: string, unit: WeightUnit) {
      await ensureInit();
      const validatedUnit = validateWeightUnit(unit);
      return executor.withTransaction(async (txn) => {
        const entry = await readActiveEntry(txn, entryId);
        if (entry.unit === validatedUnit) return entry;

        for (const set of entry.sets) {
          if (set.weight === null) continue;
          set.weight = convertWeight(set.weight, entry.unit, validatedUnit);
          validateSetState(set);
          await txn.run('UPDATE session_sets SET weight = ? WHERE id = ?;', [
            set.weight,
            set.id,
          ]);
        }
        await txn.run(
          'UPDATE exercise_entries SET unit = ? WHERE id = ?;',
          [validatedUnit, entryId]
        );
        return { ...entry, unit: validatedUnit };
      });
    },

    async addSet(entryId: string, initial: AddSetInput = {}) {
      await ensureInit();
      const weight = initial.weight ?? null;
      const reps = initial.reps ?? null;
      const category = initial.category ?? 'working';
      validateSetState({ weight, reps, category, completed: false });

      return executor.withTransaction(async (txn) => {
        await requireActiveEntry(txn, entryId);

        const maxRow = await txn.getFirst<{ max_order: number | null }>(
          'SELECT MAX(set_order) AS max_order FROM session_sets WHERE exercise_entry_id = ?;',
          [entryId]
        );
        const setOrder =
          maxRow && maxRow.max_order !== null ? maxRow.max_order + 1 : 1;
        const setId = nextId('set');

        await txn.run(
          `INSERT INTO session_sets (id, exercise_entry_id, set_order, weight, reps, category, completed)
           VALUES (?, ?, ?, ?, ?, ?, 0);`,
          [setId, entryId, setOrder, weight, reps, category]
        );

        return {
          id: setId,
          exerciseEntryId: entryId,
          setOrder,
          weight,
          reps,
          category,
          completed: false,
        };
      });
    },

    async updateSet(setId: string, patch: SetUpdatePatch) {
      await ensureInit();
      return executor.withTransaction(async (txn) => {
        const existing = await requireActiveSet(txn, setId);
        const mapped = mapSetRow(existing);
        const next = mergeSetPatch(mapped, patch);

        await txn.run(
          `UPDATE session_sets
           SET weight = ?, reps = ?, category = ?, completed = ?
           WHERE id = ?;`,
          [
            next.weight,
            next.reps,
            next.category,
            next.completed ? 1 : 0,
            setId,
          ]
        );

        return {
          ...mapped,
          ...next,
        };
      });
    },

    async deleteSet(setId: string) {
      await ensureInit();
      await executor.withTransaction(async (txn) => {
        const existing = await requireActiveSet(txn, setId);

        await txn.run('DELETE FROM session_sets WHERE id = ?;', [setId]);

        const remaining = await txn.getAll<{ id: string }>(
          'SELECT id FROM session_sets WHERE exercise_entry_id = ? ORDER BY set_order ASC, id ASC;',
          [existing.exercise_entry_id]
        );
        for (let i = 0; i < remaining.length; i += 1) {
          await txn.run('UPDATE session_sets SET set_order = ? WHERE id = ?;', [
            i + 1,
            remaining[i].id,
          ]);
        }
      });
    },

    async finishActiveSession(sessionId: string, completedAt?: string) {
      await ensureInit();
      return executor.withTransaction(async (txn) => {
        const session = await readSessionById(txn, sessionId);
        if (!session) {
          throw new Error(`Session not found: ${sessionId}`);
        }
        if (session.status !== 'in_progress') {
          throw new Error(
            'Only an in-progress Active Session can be finished.'
          );
        }

        const hasCompletedSet = session.entries.some((entry) =>
          entry.sets.some((set) => set.completed)
        );
        if (!hasCompletedSet) {
          throw new Error(
            'Complete at least one Set before finishing this Session.'
          );
        }

        await txn.run('DELETE FROM rest_timer');
        // Drop uncompleted placeholder Sets and any Exercise Entries left empty.
        await txn.run(
          `DELETE FROM session_sets
           WHERE completed = 0
             AND exercise_entry_id IN (
               SELECT id FROM exercise_entries WHERE session_id = ?
             );`,
          [sessionId]
        );

        await txn.run(
          `DELETE FROM exercise_entries
           WHERE session_id = ?
             AND id NOT IN (SELECT DISTINCT exercise_entry_id FROM session_sets);`,
          [sessionId]
        );

        // Compact surviving entryOrder and setOrder values.
        const survivingEntries = await txn.getAll<{ id: string }>(
          'SELECT id FROM exercise_entries WHERE session_id = ? ORDER BY entry_order ASC, id ASC;',
          [sessionId]
        );
        for (let i = 0; i < survivingEntries.length; i += 1) {
          const entryId = survivingEntries[i].id;
          await txn.run(
            'UPDATE exercise_entries SET entry_order = ? WHERE id = ?;',
            [i, entryId]
          );
          const survivingSets = await txn.getAll<{ id: string }>(
            'SELECT id FROM session_sets WHERE exercise_entry_id = ? ORDER BY set_order ASC, id ASC;',
            [entryId]
          );
          for (let j = 0; j < survivingSets.length; j += 1) {
            await txn.run(
              'UPDATE session_sets SET set_order = ? WHERE id = ?;',
              [j + 1, survivingSets[j].id]
            );
          }
        }

        const completedIso =
          completedAt !== undefined
            ? validateIsoTimestamp(completedAt, 'Session completion')
            : new Date().toISOString();
        const durationSeconds = computeSessionDurationSeconds(
          session.startedAt,
          completedIso
        );

        await txn.run(
          `UPDATE sessions
           SET status = 'completed', completed_at = ?, duration_seconds = ?
           WHERE id = ?;`,
          [completedIso, durationSeconds, sessionId]
        );

        const finalized = await readSessionById(txn, sessionId);
        if (!finalized) {
          throw new Error(`Session not found: ${sessionId}`);
        }
        return finalized;
      });
    },

    async discardActiveSession(sessionId: string) {
      await ensureInit();
      await executor.withTransaction(async (txn) => {
        const existing = await txn.getFirst<{ status: SessionStatus }>(
          'SELECT status FROM sessions WHERE id = ?;',
          [sessionId]
        );
        if (!existing) {
          throw new Error(`Session not found: ${sessionId}`);
        }
        if (existing.status !== 'in_progress') {
          throw new Error(
            'Only an in-progress Active Session can be discarded.'
          );
        }
        await txn.run('DELETE FROM rest_timer');
        await removeEntries(txn, sessionId);
        await txn.run('DELETE FROM sessions WHERE id = ?;', [sessionId]);
      });
    },
  };
}
