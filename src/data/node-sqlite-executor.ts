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

  return {
    ...queryExecutor,
    withTransaction<T>(fn: (txn: SqlQueryExecutor) => Promise<T>): Promise<T> {
      const run = async (): Promise<T> => {
        db.exec('BEGIN IMMEDIATE;');
        try {
          const result = await fn(queryExecutor);
          db.exec('COMMIT;');
          return result;
        } catch (error) {
          db.exec('ROLLBACK;');
          throw error;
        }
      };

      const next = txQueue.then(run, run);
      txQueue = next.then(
        () => undefined,
        () => undefined
      );
      return next;
    },
    close() {
      db.close();
    },
  };
}
