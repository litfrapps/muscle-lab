import type { SqlExecutor, SqlQueryExecutor } from './types.ts';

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
