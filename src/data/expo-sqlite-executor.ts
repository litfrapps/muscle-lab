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
      dbPromise = SQLite.openDatabaseAsync(dbName);
    }
    return dbPromise;
  }

  return {
    async exec(sql: string) {
      const db = await getDb();
      await db.execAsync(sql);
    },
    async run(sql: string, params: readonly SqlBindValue[] = []) {
      const db = await getDb();
      const result = await db.runAsync(sql, [...params]);
      return { changes: result.changes };
    },
    async getFirst<T>(sql: string, params: readonly SqlBindValue[] = []) {
      const db = await getDb();
      const row = await db.getFirstAsync<T>(sql, [...params]);
      return row ?? null;
    },
    async getAll<T>(sql: string, params: readonly SqlBindValue[] = []) {
      const db = await getDb();
      return db.getAllAsync<T>(sql, [...params]);
    },
    withTransaction<T>(fn: (txn: SqlQueryExecutor) => Promise<T>): Promise<T> {
      const run = async (): Promise<T> => {
        const db = await getDb();
        let result!: T;
        await db.withExclusiveTransactionAsync(async (txn) => {
          // Expo opens a separate connection per exclusive transaction; enable FK enforcement on it.
          await txn.execAsync('PRAGMA foreign_keys = ON;');
          result = await fn(wrapTarget(txn));
        });
        return result;
      };

      const next = txQueue.then(run, run);
      txQueue = next.then(
        () => undefined,
        () => undefined
      );
      return next;
    },
  };
}
