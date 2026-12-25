import { DatabaseSync } from 'node:sqlite';
import type { SqlBindValue, SqlExecutor, SqlQueryExecutor } from './types.ts';

export interface NodeSqliteExecutor extends SqlExecutor {
  close(): void;
}

export function createNodeSqliteExecutor(path: string = ':memory:'): NodeSqliteExecutor {
  const db = new DatabaseSync(path);
  let txQueue: Promise<void> = Promise.resolve();

  const queryExecutor: SqlQueryExecutor = {
    async exec(sql: string) {
      db.exec(sql);
    },
    async run(sql: string, params: readonly SqlBindValue[] = []) {
      const result = db.prepare(sql).run(...params);
      return { changes: Number(result.changes) };
    },
    async getFirst<T>(sql: string, params: readonly SqlBindValue[] = []) {
      const row = db.prepare(sql).get(...params);
      return (row as T | undefined) ?? null;
    },
    async getAll<T>(sql: string, params: readonly SqlBindValue[] = []) {
      return db.prepare(sql).all(...params) as T[];
    },
  };

  function enqueue<T>(fn: () => Promise<T>): Promise<T> {
    const next = txQueue.then(fn, fn);
    txQueue = next.then(
      () => undefined,
      () => undefined
    );
    return next;
  }

  return {
    exec(sql: string) {
      return enqueue(() => queryExecutor.exec(sql));
    },
    run(sql: string, params: readonly SqlBindValue[] = []) {
      return enqueue(() => queryExecutor.run(sql, params));
    },
    getFirst<T>(sql: string, params: readonly SqlBindValue[] = []) {
      return enqueue(() => queryExecutor.getFirst<T>(sql, params));
    },
    getAll<T>(sql: string, params: readonly SqlBindValue[] = []) {
      return enqueue(() => queryExecutor.getAll<T>(sql, params));
    },
    withTransaction<T>(fn: (txn: SqlQueryExecutor) => Promise<T>): Promise<T> {
      return enqueue(async () => {
        db.exec('BEGIN IMMEDIATE;');
        try {
          const result = await fn(queryExecutor);
          db.exec('COMMIT;');
          return result;
        } catch (error) {
          try {
            db.exec('ROLLBACK;');
          } catch {
            // Preserve the original failure if SQLite already rolled back.
          }
          throw error;
        }
      });
    },
    close() {
      db.close();
    },
  };
}
