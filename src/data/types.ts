import type { AppSettings, CustomExerciseInput, Exercise } from '../domain/types.ts';

export type SqlBindValue = string | number | null;

export interface SqlQueryExecutor {
  exec(sql: string): Promise<void>;
  run(sql: string, params?: readonly SqlBindValue[]): Promise<{ changes: number }>;
  getFirst<T>(sql: string, params?: readonly SqlBindValue[]): Promise<T | null>;
  getAll<T>(sql: string, params?: readonly SqlBindValue[]): Promise<T[]>;
}

export interface SqlExecutor extends SqlQueryExecutor {
  withTransaction<T>(fn: (txn: SqlQueryExecutor) => Promise<T>): Promise<T>;
}

export interface ListCustomExercisesOptions {
  includeArchived?: boolean;
}

export interface MuscleLabRepository {
  init(): Promise<void>;
  getSettings(): Promise<AppSettings>;
  updateSettings(patch: Partial<AppSettings>): Promise<AppSettings>;
  listCustomExercises(options?: ListCustomExercisesOptions): Promise<Exercise[]>;
  getCustomExercise(id: string): Promise<Exercise | null>;
  createCustomExercise(input: CustomExerciseInput): Promise<Exercise>;
  updateCustomExercise(id: string, input: CustomExerciseInput): Promise<Exercise>;
  archiveCustomExercise(id: string): Promise<Exercise>;
  getFavoriteExerciseIds(): Promise<string[]>;
  toggleFavoriteExercise(exerciseId: string): Promise<boolean>;
}
