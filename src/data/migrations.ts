import { RETIRED_EXERCISES } from '../domain/builtin-exercises.ts';
import type { Exercise } from '../domain/types.ts';
import type { SqlExecutor, SqlQueryExecutor } from './types.ts';

export async function insertCustomExercise(
  txn: SqlQueryExecutor,
  e: Exercise,
  created: string
) {
  await txn.run(
    `INSERT INTO custom_exercises (
      id, name, primary_muscle, secondary_muscles_json, equipment,
      is_bodyweight, created_at, updated_at, archived_at
    ) VALUES (?,?,?,?,?,?,?,?,?)`,
    [
      e.id,
      e.name,
      e.primaryMuscle,
      JSON.stringify(e.secondaryMuscles),
      e.equipment,
      Number(e.isBodyweight),
      created,
      created,
      e.archivedAt,
    ]
  );
}

export interface Migration {
  version: number;
  name: string;
  up(txn: SqlQueryExecutor): Promise<void>;
}

export const MIGRATIONS: readonly Migration[] = [
  {
    version: 1,
    name: 'initial-settings-custom-exercises-favorites',
    async up(txn) {
      await txn.exec(`
        CREATE TABLE IF NOT EXISTS settings (
          id INTEGER PRIMARY KEY CHECK (id = 1),
          preferred_unit TEXT NOT NULL CHECK (preferred_unit IN ('kg', 'lbs')),
          default_rest_seconds INTEGER NOT NULL CHECK (default_rest_seconds > 0),
          sound_enabled INTEGER NOT NULL CHECK (sound_enabled IN (0, 1)),
          haptics_enabled INTEGER NOT NULL CHECK (haptics_enabled IN (0, 1))
        );

        INSERT OR IGNORE INTO settings (
          id,
          preferred_unit,
          default_rest_seconds,
          sound_enabled,
          haptics_enabled
        ) VALUES (1, 'kg', 120, 1, 1);

        CREATE TABLE IF NOT EXISTS custom_exercises (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          primary_muscle TEXT NOT NULL,
          secondary_muscles_json TEXT NOT NULL DEFAULT '[]',
          equipment TEXT NOT NULL DEFAULT '',
          is_bodyweight INTEGER NOT NULL DEFAULT 0 CHECK (is_bodyweight IN (0, 1)),
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          archived_at TEXT
        );

        CREATE TABLE IF NOT EXISTS favorite_exercises (
          exercise_id TEXT PRIMARY KEY,
          created_at TEXT NOT NULL
        );
      `);
    },
  },
  {
    version: 2,
    name: 'sessions-exercise-entries-and-sets',
    async up(txn) {
      await txn.exec(`
        CREATE TABLE IF NOT EXISTS sessions (
          id TEXT PRIMARY KEY,
          status TEXT NOT NULL CHECK (status IN ('in_progress', 'completed')),
          started_at TEXT NOT NULL,
          completed_at TEXT,
          duration_seconds INTEGER CHECK (duration_seconds IS NULL OR duration_seconds >= 0),
          note TEXT NOT NULL DEFAULT '',
          routine_name TEXT
        );

        CREATE UNIQUE INDEX IF NOT EXISTS idx_sessions_single_active
          ON sessions(status)
          WHERE status = 'in_progress';

        CREATE TABLE IF NOT EXISTS exercise_entries (
          id TEXT PRIMARY KEY,
          session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
          exercise_id TEXT NOT NULL,
          exercise_name TEXT NOT NULL,
          unit TEXT NOT NULL CHECK (unit IN ('kg', 'lbs')),
          entry_order INTEGER NOT NULL CHECK (entry_order >= 0)
        );

        CREATE INDEX IF NOT EXISTS idx_exercise_entries_session
          ON exercise_entries(session_id, entry_order);

        CREATE TABLE IF NOT EXISTS session_sets (
          id TEXT PRIMARY KEY,
          exercise_entry_id TEXT NOT NULL REFERENCES exercise_entries(id) ON DELETE CASCADE,
          set_order INTEGER NOT NULL CHECK (set_order >= 1),
          weight REAL CHECK (weight IS NULL OR weight >= 0),
          reps INTEGER CHECK (reps IS NULL OR reps >= 1),
          category TEXT NOT NULL DEFAULT 'working' CHECK (category IN ('working', 'warmup', 'failure', 'dropset')),
          completed INTEGER NOT NULL DEFAULT 0 CHECK (completed IN (0, 1)),
          CHECK (completed = 0 OR (weight IS NOT NULL AND reps IS NOT NULL))
        );

        CREATE INDEX IF NOT EXISTS idx_session_sets_entry
          ON session_sets(exercise_entry_id, set_order);
      `);
    },
  },
  {
    version: 3,
    name: 'rest-timer',
    async up(txn) {
      await txn.exec(`
CREATE TABLE rest_durations(exercise_id TEXT PRIMARY KEY,seconds INTEGER NOT NULL CHECK(seconds>0));
CREATE TABLE rest_timer(id INTEGER PRIMARY KEY CHECK(id=1),entry_id TEXT NOT NULL REFERENCES exercise_entries(id) ON DELETE CASCADE,end_time INTEGER NOT NULL,seconds INTEGER NOT NULL CHECK(seconds>0),notification_id TEXT);
`);
    },
  },
  {
    version: 4,
    name: 'routines',
    async up(txn) {
      await txn.exec(`CREATE TABLE routines(id TEXT PRIMARY KEY,name TEXT NOT NULL);
CREATE TABLE routine_items(routine_id TEXT NOT NULL REFERENCES routines(id) ON DELETE CASCADE,position INTEGER NOT NULL,exercise_id TEXT NOT NULL,exercise_name TEXT NOT NULL,target INTEGER NOT NULL CHECK(target>0),PRIMARY KEY(routine_id,position));`);
    },
  },
  {
    version: 5,
    name: 'legacy-import-keys',
    async up(txn) {
      await txn.exec(
        `CREATE TABLE import_keys(source_key TEXT PRIMARY KEY,session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE);`
      );
    },
  },
  {
    version: 6,
    name: 'retain-import-details-and-retired-exercises',
    async up(txn) {
      await txn.exec(`
        ALTER TABLE exercise_entries ADD COLUMN source_log_id TEXT;
        ALTER TABLE exercise_entries ADD COLUMN note TEXT;
        ALTER TABLE session_sets ADD COLUMN source_set_number INTEGER;
      `);
      const used = await txn.getAll<{ exercise_id: string }>(`
        SELECT exercise_id FROM exercise_entries
        UNION SELECT exercise_id FROM routine_items
        UNION SELECT exercise_id FROM favorite_exercises
        UNION SELECT exercise_id FROM rest_durations
        EXCEPT SELECT id FROM custom_exercises
      `);
      const now = new Date().toISOString();
      for (const { exercise_id } of used) {
        const ex = RETIRED_EXERCISES.get(exercise_id);
        if (ex) {
          await txn.run(
            `INSERT INTO custom_exercises (
              id, name, primary_muscle, secondary_muscles_json, equipment,
              is_bodyweight, created_at, updated_at, archived_at
            ) VALUES (?,?,?,?,?,?,?,?,?)`,
            [
              ex.id,
              ex.name,
              ex.primaryMuscle,
              JSON.stringify(ex.secondaryMuscles),
              ex.equipment,
              Number(ex.isBodyweight),
              now,
              now,
              ex.archivedAt,
            ]
          );
        }
      }
    },
  },
  {
    version: 7,
    name: 'deleted-builtin-exercises',
    async up(txn) {
      await txn.exec(`
        CREATE TABLE IF NOT EXISTS deleted_builtin_exercises (
          exercise_id TEXT PRIMARY KEY,
          deleted_at TEXT NOT NULL
        );
      `);
    },
  },
  {
    version: 8,
    name: 'exercise-notes',
    async up(txn) {
      await txn.exec(`
        CREATE TABLE IF NOT EXISTS exercise_notes (
          exercise_id TEXT PRIMARY KEY,
          note TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
      `);
    },
  },
  {
    version: 9,
    name: 'body-measurements',
    async up(txn) {
      await txn.exec(`
        CREATE TABLE IF NOT EXISTS body_measurements (
          id TEXT PRIMARY KEY,
          measured_at TEXT NOT NULL,
          bodyweight_kg REAL CHECK (bodyweight_kg IS NULL OR (bodyweight_kg >= 20 AND bodyweight_kg <= 400)),
          body_fat_percent REAL CHECK (body_fat_percent IS NULL OR (body_fat_percent >= 2 AND body_fat_percent <= 70)),
          measurements_cm_json TEXT NOT NULL DEFAULT '{}',
          note TEXT NOT NULL DEFAULT ''
        );
        CREATE INDEX IF NOT EXISTS idx_body_measurements_date ON body_measurements(measured_at DESC);
      `);
    },
  },
  {
    version: 10,
    name: 'show-set-delete-button',
    async up(txn) {
      await txn.exec(`
        ALTER TABLE settings ADD COLUMN show_set_delete_button INTEGER NOT NULL DEFAULT 0
          CHECK (show_set_delete_button IN (0, 1));
      `);
    },
  },
  {
    version: 11,
    name: 'settings-enhancements',
    async up(txn) {
      await txn.exec(`
        ALTER TABLE settings ADD COLUMN keep_screen_awake INTEGER NOT NULL DEFAULT 0
          CHECK (keep_screen_awake IN (0, 1));
        ALTER TABLE settings ADD COLUMN auto_start_rest_mode TEXT NOT NULL DEFAULT 'all'
          CHECK (auto_start_rest_mode IN ('all', 'working_only', 'manual'));
        ALTER TABLE settings ADD COLUMN measurement_unit TEXT NOT NULL DEFAULT 'cm'
          CHECK (measurement_unit IN ('cm', 'in'));
        ALTER TABLE settings ADD COLUMN last_backup_at TEXT;
        UPDATE settings SET measurement_unit = CASE WHEN preferred_unit = 'lbs' THEN 'in' ELSE 'cm' END;
      `);
    },
  },
  {
    version: 12,
    name: 'available-plates',
    async up(txn) {
      await txn.exec(`
        ALTER TABLE settings ADD COLUMN available_plates_json TEXT;
      `);
    },
  },
];

export async function runMigrations(executor: SqlExecutor): Promise<void> {
  await executor.exec('PRAGMA foreign_keys = ON;');
  await executor.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      applied_at TEXT NOT NULL
    );
  `);

  const appliedRows = await executor.getAll<{ version: number }>(
    'SELECT version FROM schema_migrations ORDER BY version ASC;'
  );
  const applied = new Set(appliedRows.map((row) => row.version));

  for (const migration of MIGRATIONS) {
    if (applied.has(migration.version)) continue;
    await executor.withTransaction(async (txn) => {
      await migration.up(txn);
      await txn.run(
        'INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?);',
        [migration.version, migration.name, new Date().toISOString()]
      );
    });
  }
}
