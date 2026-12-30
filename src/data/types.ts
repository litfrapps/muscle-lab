import type { Backup } from '../domain/backup.ts';
import type { ImportPlan } from '../domain/csv-import.ts';
import type {
  BodyMeasurementEntry,
  BodyMeasurementInput,
} from '../domain/measurements.ts';
import type { Routine } from '../domain/routines.ts';
import type { RestTimer } from '../domain/rest.ts';
import type {
  AddExerciseEntryInput,
  AddSetInput,
  AppSettings,
  CustomExerciseInput,
  Exercise,
  ExerciseEntry,
  PrependWarmupSetsOptions,
  ReplaceExerciseEntryInput,
  Session,
  SessionSet,
  SetUpdatePatch,
  StartSessionInput,
  WarmupSetInput,
  WeightUnit,
} from '../domain/types.ts';

export type SqlBindValue = string | number | null;

export interface SqlQueryExecutor {
  exec(sql: string): Promise<void>;
  run(
    sql: string,
    params?: readonly SqlBindValue[]
  ): Promise<{ changes: number }>;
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
  exportBackup(): Promise<Backup>;
  restoreBackup(raw: unknown): Promise<void>;
  importCsv(
    text: string,
    commit?: boolean,
    defaultUnit?: WeightUnit
  ): Promise<ImportPlan>;
  getSettings(): Promise<AppSettings>;
  updateSettings(patch: Partial<AppSettings>): Promise<AppSettings>;
  listCustomExercises(
    options?: ListCustomExercisesOptions
  ): Promise<Exercise[]>;
  getCustomExercise(id: string): Promise<Exercise | null>;
  createCustomExercise(input: CustomExerciseInput): Promise<Exercise>;
  updateCustomExercise(
    id: string,
    input: CustomExerciseInput
  ): Promise<Exercise>;
  archiveCustomExercise(id: string): Promise<Exercise>;
  restoreCustomExercise(id: string): Promise<Exercise>;
  listDeletedBuiltinExerciseIds(): Promise<string[]>;
  deleteBuiltinExercise(exerciseId: string): Promise<void>;
  restoreBuiltinExercise(exerciseId: string): Promise<void>;
  getFavoriteExerciseIds(): Promise<string[]>;
  toggleFavoriteExercise(exerciseId: string): Promise<boolean>;
  listBodyMeasurements(): Promise<BodyMeasurementEntry[]>;
  saveBodyMeasurement(input: BodyMeasurementInput): Promise<BodyMeasurementEntry>;
  deleteBodyMeasurement(id: string): Promise<void>;

  // Sessions, Exercise Entries & Sets
  listRoutines(): Promise<Routine[]>;
  saveRoutine(routine: Routine): Promise<Routine>;
  deleteRoutine(id: string): Promise<void>;
  getRestTimer(): Promise<RestTimer | null>;
  setRestTimer(timer: RestTimer | null, remember?: boolean): Promise<void>;
  restDurations(): Promise<Record<string, number>>;
  clearRestDuration(exerciseId: string): Promise<void>;
  clearAllRestDurations(): Promise<void>;
  getActiveSession(): Promise<Session | null>;
  editCompletedSession(session: Session): Promise<Session>;
  deleteCompletedSession(id: string): Promise<void>;
  listCompletedSessions(): Promise<Session[]>;
  startActiveSession(input?: StartSessionInput): Promise<Session>;
  updateActiveSessionName(
    sessionId: string,
    name: string | null
  ): Promise<string | null>;
  updateExerciseEntryNote(entryId: string, note: string): Promise<void>;
  addExerciseEntry(
    sessionId: string,
    input: AddExerciseEntryInput
  ): Promise<ExerciseEntry>;
  replaceExerciseEntry(
    entryId: string,
    input: ReplaceExerciseEntryInput
  ): Promise<ExerciseEntry>;
  prependWarmupSets(
    entryId: string,
    warmups: readonly WarmupSetInput[],
    options?: PrependWarmupSetsOptions
  ): Promise<ExerciseEntry>;
  removeExerciseEntry(entryId: string): Promise<void>;
  reorderExerciseEntries(
    sessionId: string,
    orderedEntryIds: readonly string[]
  ): Promise<Session>;
  updateExerciseEntryUnit(
    entryId: string,
    unit: WeightUnit
  ): Promise<ExerciseEntry>;
  addSet(entryId: string, initial?: AddSetInput): Promise<SessionSet>;
  updateSet(setId: string, patch: SetUpdatePatch): Promise<SessionSet>;
  deleteSet(setId: string): Promise<void>;
  finishActiveSession(
    sessionId: string,
    completedAt?: string
  ): Promise<Session>;
  discardActiveSession(sessionId: string): Promise<void>;
}
