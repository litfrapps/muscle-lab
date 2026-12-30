import * as SQLite from 'expo-sqlite';
import type { SqlBindValue, SqlExecutor, SqlQueryExecutor } from './types.ts';

type ExpoQueryTarget = Pick<
  SQLite.SQLiteDatabase,
  'execAsync' | 'runAsync' | 'getFirstAsync' | 'getAllAsync'
>;

function wrapTarget(target: ExpoQueryTarget): SqlQueryExecutor {
  return {
    async exec(sql: string) {
      await target.execAsync(sql);
    },
    async run(sql: string, params: readonly SqlBindValue[] = []) {
      const result = await target.runAsync(sql, [...params]);
      return { changes: result.changes };
    },
    async getFirst<T>(sql: string, params: readonly SqlBindValue[] = []) {
      const row = await target.getFirstAsync<T>(sql, [...params]);
      return row ?? null;
    },
    async getAll<T>(sql: string, params: readonly SqlBindValue[] = []) {
      return target.getAllAsync<T>(sql, [...params]);
    },
  };
}

export function createExpoSqliteExecutor(dbName: string = 'muscle-lab.db'): SqlExecutor {
  let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;
  let txQueue: Promise<void> = Promise.resolve();

  function getDb(): Promise<SQLite.SQLiteDatabase> {
    if (!dbPromise) {
      dbPromise = SQLite.openDatabaseAsync(dbName)
        .then(async (db) => {
          await db.execAsync(
            'PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000; PRAGMA foreign_keys = ON;'
          );
          return db;
        })
        .catch((error) => {
          dbPromise = null;
          throw error;
        });
    }
    return dbPromise;
  }

  function enqueue<T>(task: (db: SQLite.SQLiteDatabase) => Promise<T>): Promise<T> {
    const run = async (): Promise<T> => {
      const db = await getDb();
      return task(db);
    };
    const next = txQueue.then(run, run);
    txQueue = next.then(
      () => undefined,
      () => undefined
    );
    return next;
  }

  return {
    exec(sql: string) {
      return enqueue((db) => db.execAsync(sql));
    },
    run(sql: string, params: readonly SqlBindValue[] = []) {
      return enqueue(async (db) => {
        const result = await db.runAsync(sql, [...params]);
        return { changes: result.changes };
      });
    },
    getFirst<T>(sql: string, params: readonly SqlBindValue[] = []) {
      return enqueue(async (db) => {
        const row = await db.getFirstAsync<T>(sql, [...params]);
        return row ?? null;
      });
    },
    getAll<T>(sql: string, params: readonly SqlBindValue[] = []) {
      return enqueue((db) => db.getAllAsync<T>(sql, [...params]));
    },
    withTransaction<T>(fn: (txn: SqlQueryExecutor) => Promise<T>): Promise<T> {
      return enqueue(async (db) => {
        // Run on the main connection where PRAGMA foreign_keys = ON was set before BEGIN
        // (SQLite ignores PRAGMA foreign_keys inside an already-open transaction).
        await db.execAsync('BEGIN IMMEDIATE');
        try {
          const result = await fn(wrapTarget(db));
          await db.execAsync('COMMIT');
          return result;
        } catch (error) {
          try {
            await db.execAsync('ROLLBACK');
          } catch {
            // Preserve the original failure if SQLite already rolled back.
          }
          throw error;
        }
      });
    },
  };
}
