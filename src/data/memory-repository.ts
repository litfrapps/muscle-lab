import { validateBackup } from '../domain/backup.ts';
import { cloneAvailablePlates } from '../domain/plates.ts';
import { convertWeight } from '../domain/progression.ts';
import {
  validateBodyMeasurement,
  type BodyMeasurementEntry,
} from '../domain/measurements.ts';
import { planCsvImport } from '../domain/csv-import.ts';
import { compareSessionsChronologically, editHistory, uniqueIds } from '../domain/history.ts';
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
  normalizeSessionName,
  validateSetState,
  validateSettingsUpdate,
  validateWeightUnit,
} from '../domain/sessions.ts';
import {
  DEFAULT_SETTINGS,
  type AddExerciseEntryInput,
  type AddSetInput,
  type AppSettings,
  type CustomExerciseInput,
  type Exercise,
  type ExerciseEntry,
  type Session,
  type SessionSet,
  type SetUpdatePatch,
  type StartSessionInput,
  type WeightUnit,
} from '../domain/types.ts';
import type {
  ListCustomExercisesOptions,
  MuscleLabRepository,
} from './types.ts';

export interface MemoryRepositorySeed {
  settings?: Partial<AppSettings>;
  customExercises?: Exercise[];
  deletedBuiltinExerciseIds?: string[];
  favoriteExerciseIds?: string[];
  exerciseNotes?: Record<string, string>;
  sessions?: Session[];
  bodyMeasurements?: BodyMeasurementEntry[];
}

let memoryIdCounter = 0;

function nextMemoryId(prefix: string): string {
  memoryIdCounter += 1;
  return `${prefix}-mem-${Date.now().toString(36)}-${memoryIdCounter.toString(36)}`;
}

function cloneSettings(s: AppSettings): AppSettings {
  return {
    ...s,
    availablePlates: cloneAvailablePlates(s.availablePlates),
  };
}

function cloneExercise(exercise: Exercise): Exercise {
  return {
    ...exercise,
    secondaryMuscles: [...exercise.secondaryMuscles],
    ...(exercise.aliases ? { aliases: [...exercise.aliases] } : {}),
  };
}

function cloneBodyMeasurement(entry: BodyMeasurementEntry): BodyMeasurementEntry {
  return { ...entry, measurementsCm: { ...entry.measurementsCm } };
}

function cloneSet(set: SessionSet): SessionSet {
  return { ...set };
}

function cloneEntry(entry: ExerciseEntry): ExerciseEntry {
  return {
    ...entry,
    sets: entry.sets.map(cloneSet),
  };
}

function cloneSession(session: Session): Session {
  return {
    ...session,
    entries: session.entries.map(cloneEntry),
  };
}

export function createMemoryRepository(
  seed: MemoryRepositorySeed = {}
): MuscleLabRepository {
  const bodyMeasurements = new Map<string, BodyMeasurementEntry>();
  for (const entry of seed.bodyMeasurements ?? []) {
    validateBodyMeasurement(entry);
    bodyMeasurements.set(entry.id, cloneBodyMeasurement(entry));
  }

  function readBodyMeasurements() {
    return [...bodyMeasurements.values()].sort(
      (a, b) => Date.parse(b.measuredAt) - Date.parse(a.measuredAt)
    );
  }

  const routines = new Map<string, Routine>();
  const copyRoutine = (r: Routine) => ({
    ...r,
    items: r.items.map((item) => ({ ...item })),
  });
  let timer: RestTimer | null = null;
  const durations = new Map<string, number>();
  const exerciseNotes = new Map<string, string>();
  for (const [exerciseId, note] of Object.entries(seed.exerciseNotes ?? {})) {
    if (note.length > 0) exerciseNotes.set(exerciseId, note);
  }
  let settings: AppSettings = cloneSettings({
    ...DEFAULT_SETTINGS,
    ...seed.settings,
  });
  const customExercises = new Map<string, Exercise>();
  const customOrder: string[] = [];

  for (const exercise of seed.customExercises ?? []) {
    customExercises.set(exercise.id, cloneExercise(exercise));
    customOrder.push(exercise.id);
  }

  const favorites: string[] = [...new Set(seed.favoriteExerciseIds ?? [])];
  const deletedBuiltinIds: string[] = [
    ...new Set(seed.deletedBuiltinExerciseIds ?? []),
  ];

  let importKeys: [string, string][] = [];
  const sessions = new Map<string, Session>();
  let seededActiveCount = 0;
  for (const session of seed.sessions ?? []) {
    if (session.status === 'in_progress') {
      seededActiveCount += 1;
      if (seededActiveCount > 1) {
        throw new Error('At most one in-progress Active Session may exist.');
      }
    }
    sessions.set(session.id, cloneSession(session));
  }

  function requireActive(session: Session) {
    if (session.status !== 'in_progress')
      throw Error('Only an in-progress Active Session can be modified.');
  }

  function requireActiveEntry(entryId: string) {
    for (const session of sessions.values()) {
      const entryIndex = session.entries.findIndex((e) => e.id === entryId);
      if (entryIndex >= 0) {
        requireActive(session);
        return { session, entry: session.entries[entryIndex], entryIndex };
      }
    }
    throw new Error(`Exercise Entry not found: ${entryId}`);
  }

  function requireActiveSet(setId: string) {
    for (const session of sessions.values()) {
      for (const entry of session.entries) {
        const setIndex = entry.sets.findIndex((s) => s.id === setId);
        if (setIndex >= 0) {
          requireActive(session);
          return { entry, set: entry.sets[setIndex], setIndex };
        }
      }
    }
    throw new Error(`Set not found: ${setId}`);
  }

  return {
    async init() {
      // No-op for in-memory adapter.
    },

    async exportBackup() {
      return validateBackup({
        app: 'Muscle Lab',
        version: 2,
        exportedAt: new Date().toISOString(),
        settings: cloneSettings(settings),
        customExercises: customOrder.map((id) => customExercises.get(id)),
        favoriteExerciseIds: favorites,
        deletedBuiltinExerciseIds: deletedBuiltinIds,
        restDurations: Object.fromEntries(durations),
        exerciseNotes: Object.fromEntries(exerciseNotes),
        routines: [...routines.values()],
        sessions: [...sessions.values()],
        bodyMeasurements: readBodyMeasurements(),
        importKeys,
      });
    },
    async restoreBackup(raw) {
      const data = validateBackup(raw);
      settings = cloneSettings(data.settings);
      timer = null;
      customExercises.clear();
      customOrder.length = 0;
      for (const ex of data.customExercises) {
        customExercises.set(ex.id, ex);
        customOrder.push(ex.id);
      }
      favorites.length = 0;
      for (const id of data.favoriteExerciseIds) favorites.push(id);
      deletedBuiltinIds.length = 0;
      for (const id of data.deletedBuiltinExerciseIds)
        deletedBuiltinIds.push(id);
      durations.clear();
      for (const [id, n] of Object.entries(data.restDurations))
        durations.set(id, n);
      exerciseNotes.clear();
      for (const [id, note] of Object.entries(data.exerciseNotes))
        exerciseNotes.set(id, note);
      sessions.clear();
      for (const s of data.sessions) sessions.set(s.id, s);
      bodyMeasurements.clear();
      for (const entry of data.bodyMeasurements)
        bodyMeasurements.set(entry.id, entry);
      routines.clear();
      for (const r of data.routines) routines.set(r.id, r);
      importKeys = data.importKeys;
    },
    async importCsv(text, commit = false) {
      const plan = planCsvImport(text, {
        customExercises: customOrder.map((id) => customExercises.get(id)!),
        importKeys,
      });
      if (commit) {
        customOrder.unshift(...plan.customExercises.map((e) => e.id));
        for (const e of plan.customExercises) {
          customExercises.set(e.id, cloneExercise(e));
        }
        for (const s of plan.sessions) sessions.set(s.id, cloneSession(s));
        importKeys = importKeys.concat(
          plan.importKeys.map(([key, id]) => [key, id])
        );
      }
      return plan;
    },
    async getSettings() {
      return cloneSettings(settings);
    },

    async updateSettings(patch) {
      const next = validateSettingsUpdate(settings, patch);
      if (next.preferredUnit !== settings.preferredUnit) {
        const active = [...sessions.values()].find(
          (s) => s.status === 'in_progress'
        );
        if (active) {
          const convertedEntries = active.entries.map((entry) => {
            if (entry.unit === next.preferredUnit) return entry;
            const sets = entry.sets.map((set) => {
              if (set.weight === null) return set;
              const weight = convertWeight(
                set.weight,
                entry.unit,
                next.preferredUnit
              );
              const converted = { ...set, weight };
              validateSetState(converted);
              return converted;
            });
            return { ...entry, unit: next.preferredUnit, sets };
          });
          active.entries = convertedEntries;
        }
      }
      settings = cloneSettings(next);
      return cloneSettings(settings);
    },

    async listCustomExercises(options?: ListCustomExercisesOptions) {
      const includeArchived = Boolean(options?.includeArchived);
      const list: Exercise[] = [];
      for (const id of customOrder) {
        const exercise = customExercises.get(id);
        if (!exercise) continue;
        if (!includeArchived && exercise.archivedAt !== null) continue;
        list.push(cloneExercise(exercise));
      }
      return list;
    },

    async getCustomExercise(id: string) {
      const found = customExercises.get(id);
      return found ? cloneExercise(found) : null;
    },

    async createCustomExercise(input: CustomExerciseInput) {
      const normalized = validateCustomExerciseInput(input);
      const exercise: Exercise = {
        id: nextMemoryId('custom'),
        name: normalized.name,
        primaryMuscle: normalized.primaryMuscle,
        secondaryMuscles: normalized.secondaryMuscles,
        equipment: normalized.equipment,
        isBodyweight: normalized.isBodyweight,
        isCustom: true,
        archivedAt: null,
      };
      customExercises.set(exercise.id, exercise);
      customOrder.unshift(exercise.id);
      return cloneExercise(exercise);
    },

    async updateCustomExercise(id: string, input: CustomExerciseInput) {
      const existing = customExercises.get(id);
      if (!existing) {
        throw new Error(`Custom Exercise not found: ${id}`);
      }
      const normalized = validateCustomExerciseInput(input);
      const updated: Exercise = {
        ...existing,
        name: normalized.name,
        primaryMuscle: normalized.primaryMuscle,
        secondaryMuscles: normalized.secondaryMuscles,
        equipment: normalized.equipment,
        isBodyweight: normalized.isBodyweight,
      };
      customExercises.set(id, updated);
      return cloneExercise(updated);
    },

    async archiveCustomExercise(id: string) {
      const existing = customExercises.get(id);
      if (!existing) {
        throw new Error(`Custom Exercise not found: ${id}`);
      }
      if (existing.archivedAt !== null) {
        return cloneExercise(existing);
      }
      const archived: Exercise = {
        ...existing,
        archivedAt: new Date().toISOString(),
      };
      customExercises.set(id, archived);
      return cloneExercise(archived);
    },

    async restoreCustomExercise(id) {
      const existing = customExercises.get(id);
      if (!existing) throw new Error(`Custom Exercise not found: ${id}`);
      existing.archivedAt = null;
      return cloneExercise(existing);
    },

    async listDeletedBuiltinExerciseIds() {
      return [...deletedBuiltinIds];
    },

    async deleteBuiltinExercise(exerciseId: string) {
      const trimmed = exerciseId.trim();
      if (!isBuiltinExerciseId(trimmed)) {
        throw new Error(`Built-in Exercise not found: ${exerciseId}`);
      }
      if (!deletedBuiltinIds.includes(trimmed)) {
        deletedBuiltinIds.push(trimmed);
      }
    },

    async restoreBuiltinExercise(exerciseId) {
      const trimmed = exerciseId.trim();
      if (!isBuiltinExerciseId(trimmed)) {
        throw new Error(`Built-in Exercise not found: ${exerciseId}`);
      }
      const index = deletedBuiltinIds.indexOf(trimmed);
      if (index !== -1) deletedBuiltinIds.splice(index, 1);
    },

    async getFavoriteExerciseIds() {
      return [...favorites];
    },

    async toggleFavoriteExercise(exerciseId: string) {
      const trimmed = exerciseId.trim();
      if (!trimmed) {
        throw new Error('Exercise ID is required.');
      }
      const idx = favorites.indexOf(trimmed);
      if (idx >= 0) {
        favorites.splice(idx, 1);
        return false;
      }
      favorites.push(trimmed);
      return true;
    },

    async getActiveSession() {
      for (const session of sessions.values()) {
        if (session.status === 'in_progress') {
          return cloneSession(session);
        }
      }
      return null;
    },

    async listBodyMeasurements() {
      return readBodyMeasurements().map(cloneBodyMeasurement);
    },
    async saveBodyMeasurement(input) {
      const saved = validateBodyMeasurement({
        ...input,
        id: input.id || nextMemoryId('measurement'),
      });
      bodyMeasurements.set(saved.id, saved);
      return cloneBodyMeasurement(saved);
    },
    async deleteBodyMeasurement(id) {
      bodyMeasurements.delete(id);
    },

    async listRoutines() {
      return Array.from(routines.values(), copyRoutine);
    },
    async saveRoutine(r) {
      const saved = {
        ...copyRoutine(r),
        name: r.name.trim(),
        id: r.id || nextMemoryId('routine'),
      };
      validateRoutine(saved);
      routines.set(saved.id, saved);
      return copyRoutine(saved);
    },
    async deleteRoutine(id) {
      routines.delete(id);
    },
    async getRestTimer() {
      return timer && { ...timer };
    },
    async restDurations() {
      return Object.fromEntries(durations);
    },
    async clearRestDuration(exerciseId) {
      durations.delete(exerciseId);
    },
    async clearAllRestDurations() {
      durations.clear();
    },
    async setRestTimer(next, remember = false) {
      if (next) {
        validateRest(next);
        const entry = [...sessions.values()]
          .find((s) => s.status === 'in_progress')
          ?.entries.find((e) => e.id === next.entryId);
        if (!entry)
          throw Error('Rest Timer requires an active Exercise Entry.');
        if (remember) durations.set(entry.exerciseId, next.seconds);
      }
      timer = next && { ...next };
    },
    async editCompletedSession(session) {
      const next = editHistory(sessions.get(session.id), session);
      uniqueIds([
        ...Array.from(sessions.values()).filter((s) => s.id !== session.id),
        next,
      ]);
      sessions.set(session.id, next);
      return cloneSession(next);
    },
    async deleteCompletedSession(id) {
      if (sessions.get(id)?.status !== 'completed')
        throw Error('Completed Session required.');
      importKeys = importKeys.filter(([, sessionId]) => sessionId !== id);
      sessions.delete(id);
    },
    async listCompletedSessions() {
      const completed = [...sessions.values()].filter(
        (session) => session.status === 'completed'
      );
      completed.sort((a, b) => compareSessionsChronologically(b, a));
      return completed.map(cloneSession);
    },

    async startActiveSession(input: StartSessionInput = {}) {
      for (const session of sessions.values()) {
        if (session.status === 'in_progress') {
          throw new Error('An Active Session is already in progress.');
        }
      }

      const created: Session = {
        id: nextMemoryId('session'),
        status: 'in_progress',
        startedAt: input.startedAt ?? new Date().toISOString(),
        completedAt: null,
        durationSeconds: null,
        note: '',
        routineName:
          input.routine?.name.trim() || input.routineName?.trim() || null,
        entries: [],
      };
      if (input.routine)
        created.entries = routineEntries(
          input.routine,
          created.id,
          settings.preferredUnit,
          nextMemoryId,
          Object.fromEntries(exerciseNotes)
        );
      sessions.set(created.id, created);
      return cloneSession(created);
    },

    async updateActiveSessionName(sessionId: string, name: string | null) {
      const session = sessions.get(sessionId);
      if (!session) {
        throw new Error(`Session not found: ${sessionId}`);
      }
      requireActive(session);
      const normalized = normalizeSessionName(name);
      session.routineName = normalized;
      return normalized;
    },

    async updateExerciseEntryNote(entryId: string, note: string) {
      const ctx = requireActiveEntry(entryId);
      if (note.length > 0) {
        ctx.entry.note = note;
        exerciseNotes.set(ctx.entry.exerciseId, note);
      } else {
        delete ctx.entry.note;
        exerciseNotes.delete(ctx.entry.exerciseId);
      }
    },

    async addExerciseEntry(sessionId: string, input: AddExerciseEntryInput) {
      const exerciseId = input.exerciseId.trim();
      const exerciseName = input.exerciseName.trim();
      if (!exerciseId || !exerciseName) {
        throw new Error('Exercise ID and name are required.');
      }

      const initialSetCount = input.initialSetCount ?? 1;
      if (!Number.isInteger(initialSetCount) || initialSetCount < 0) {
        throw new Error('Initial Set count must be a non-negative integer.');
      }

      const defaultWeight = input.defaultWeight ?? null;
      if (defaultWeight !== null) {
        validateSetState({
          weight: defaultWeight,
          reps: null,
          category: 'working',
          completed: false,
        });
      }

      const session = sessions.get(sessionId);
      if (!session) {
        throw new Error(`Session not found: ${sessionId}`);
      }
      requireActive(session);

      const unit = validateWeightUnit(input.unit ?? settings.preferredUnit);
      const entryId = nextMemoryId('entry');
      const sets: SessionSet[] = [];
      for (let i = 1; i <= initialSetCount; i += 1) {
        sets.push({
          id: nextMemoryId('set'),
          exerciseEntryId: entryId,
          setOrder: i,
          weight: defaultWeight,
          reps: null,
          category: 'working',
          completed: false,
        });
      }

      const savedNote = exerciseNotes.get(exerciseId);
      const entry: ExerciseEntry = {
        id: entryId,
        sessionId,
        exerciseId,
        exerciseName,
        ...(savedNote ? { note: savedNote } : {}),
        unit,
        entryOrder: session.entries.length,
        sets,
      };
      session.entries.push(entry);
      return cloneEntry(entry);
    },

    async removeExerciseEntry(entryId: string) {
      const ctx = requireActiveEntry(entryId);
      if (timer?.entryId === entryId) timer = null;
      ctx.session.entries.splice(ctx.entryIndex, 1);
      ctx.session.entries.forEach((entry, index) => {
        entry.entryOrder = index;
      });
    },

    async reorderExerciseEntries(
      sessionId: string,
      orderedEntryIds: readonly string[]
    ) {
      const session = sessions.get(sessionId);
      if (!session) {
        throw new Error(`Session not found: ${sessionId}`);
      }
      requireActive(session);

      const byId = new Map(session.entries.map((entry) => [entry.id, entry]));
      const uniqueOrdered = new Set(orderedEntryIds);
      if (
        orderedEntryIds.length !== session.entries.length ||
        uniqueOrdered.size !== byId.size ||
        orderedEntryIds.some((id) => !byId.has(id))
      ) {
        throw new Error(
          'Ordered Exercise Entry IDs must match all Exercise Entries in the Session.'
        );
      }

      session.entries = orderedEntryIds.map((id, index) => {
        const entry = byId.get(id)!;
        entry.entryOrder = index;
        return entry;
      });

      return cloneSession(session);
    },

    async updateExerciseEntryUnit(entryId: string, unit: WeightUnit) {
      const validatedUnit = validateWeightUnit(unit);
      const { entry } = requireActiveEntry(entryId);
      if (entry.unit !== validatedUnit) {
        entry.sets = entry.sets.map((set) => {
          if (set.weight === null) return set;
          const weight = convertWeight(set.weight, entry.unit, validatedUnit);
          const converted = { ...set, weight };
          validateSetState(converted);
          return converted;
        });
        entry.unit = validatedUnit;
      }
      return cloneEntry(entry);
    },

    async addSet(entryId: string, initial: AddSetInput = {}) {
      const weight = initial.weight ?? null;
      const reps = initial.reps ?? null;
      const category = initial.category ?? 'working';
      validateSetState({ weight, reps, category, completed: false });

      const ctx = requireActiveEntry(entryId);

      const set: SessionSet = {
        id: nextMemoryId('set'),
        exerciseEntryId: entryId,
        setOrder: ctx.entry.sets.length + 1,
        weight,
        reps,
        category,
        completed: false,
      };
      ctx.entry.sets.push(set);
      return cloneSet(set);
    },

    async updateSet(setId: string, patch: SetUpdatePatch) {
      const ctx = requireActiveSet(setId);

      const nextWeight =
        patch.weight !== undefined ? patch.weight : ctx.set.weight;
      const nextReps = patch.reps !== undefined ? patch.reps : ctx.set.reps;
      const nextCategory = patch.category ?? ctx.set.category;
      const nextCompleted =
        patch.completed !== undefined ? patch.completed : ctx.set.completed;

      validateSetState({
        weight: nextWeight,
        reps: nextReps,
        category: nextCategory,
        completed: nextCompleted,
      });

      ctx.set.weight = nextWeight;
      ctx.set.reps = nextReps;
      ctx.set.category = nextCategory;
      ctx.set.completed = nextCompleted;
      return cloneSet(ctx.set);
    },

    async deleteSet(setId: string) {
      const ctx = requireActiveSet(setId);
      ctx.entry.sets.splice(ctx.setIndex, 1);
      ctx.entry.sets.forEach((set, index) => {
        set.setOrder = index + 1;
      });
    },

    async finishActiveSession(sessionId: string, completedAt?: string) {
      const session = sessions.get(sessionId);
      if (!session) {
        throw new Error(`Session not found: ${sessionId}`);
      }
      if (session.status !== 'in_progress') {
        throw new Error('Only an in-progress Active Session can be finished.');
      }

      const hasCompletedSet = session.entries.some((entry) =>
        entry.sets.some((set) => set.completed)
      );
      if (!hasCompletedSet) {
        throw new Error(
          'Complete at least one Set before finishing this Session.'
        );
      }

      const survivingEntries: ExerciseEntry[] = [];
      for (const entry of session.entries) {
        const completedSets = entry.sets
          .filter((set) => set.completed)
          .map((set, index) => ({
            ...set,
            setOrder: index + 1,
          }));
        if (completedSets.length > 0) {
          survivingEntries.push({
            ...entry,
            entryOrder: survivingEntries.length,
            sets: completedSets,
          });
        }
      }

      const completedIso = completedAt ?? new Date().toISOString();
      const startedMs = Date.parse(session.startedAt);
      const completedMs = Date.parse(completedIso);
      const durationSeconds =
        Number.isNaN(startedMs) || Number.isNaN(completedMs)
          ? 0
          : Math.max(0, Math.floor((completedMs - startedMs) / 1000));

      timer = null;
      session.entries = survivingEntries;
      session.status = 'completed';
      session.completedAt = completedIso;
      session.durationSeconds = durationSeconds;
      return cloneSession(session);
    },

    async discardActiveSession(sessionId: string) {
      const session = sessions.get(sessionId);
      if (!session) {
        throw new Error(`Session not found: ${sessionId}`);
      }
      if (session.status !== 'in_progress') {
        throw new Error('Only an in-progress Active Session can be discarded.');
      }
      timer = null;
      sessions.delete(sessionId);
    },
  };
}

export function createSeededWebRepository(): MuscleLabRepository {
  const now = Date.now();
  const twoDaysAgoStart = new Date(now - 2 * 86_400_000).toISOString();
  const twoDaysAgoEnd = new Date(now - 2 * 86_400_000 + 3120_000).toISOString();

  return createMemoryRepository({
    bodyMeasurements: [
      {
        id: 'seed-measurement-1',
        measuredAt: new Date(now - 42 * 86_400_000).toISOString(),
        bodyweightKg: 81.6,
        bodyFatPercent: 18.5,
        measurementsCm: {
          chest: 103, waist: 86, shoulders: 119,
          bicepLeft: 35, bicepRight: 35.5,
          thighLeft: 57.5, thighRight: 58,
          calfLeft: 37, calfRight: 37.5,
        },
        note: '',
      },
      {
        id: 'seed-measurement-2',
        measuredAt: new Date(now - 21 * 86_400_000).toISOString(),
        bodyweightKg: 80.9,
        bodyFatPercent: 17.8,
        measurementsCm: {
          chest: 103.5, waist: 85, shoulders: 119.5,
          bicepLeft: 35.3, bicepRight: 35.7,
          thighLeft: 58, thighRight: 58.3,
          calfLeft: 37.2, calfRight: 37.5,
        },
        note: '',
      },
      {
        id: 'seed-measurement-3',
        measuredAt: twoDaysAgoStart,
        bodyweightKg: 80.2,
        bodyFatPercent: 17.1,
        measurementsCm: {
          chest: 104, waist: 84, shoulders: 120,
          bicepLeft: 35.6, bicepRight: 36,
          thighLeft: 58.4, thighRight: 58.7,
          calfLeft: 37.4, calfRight: 37.7,
        },
        note: '',
      },
    ],
    favoriteExerciseIds: [
      'flat-barbell-bench-press',
      'incline-dumbbell-press',
      'barbell-squat',
      'pull-ups',
      'romanian-deadlift',
    ],
    exerciseNotes: {
      'flat-barbell-bench-press':
        'Top set moved fast; ready for +2.5 kg next push Session.',
    },
    customExercises: [
      {
        id: 'custom-pendulum-squat',
        name: 'Pendulum Squat Machine',
        primaryMuscle: 'Quads',
        secondaryMuscles: ['Glutes'],
        equipment: 'Pendulum Squat Machine',
        isBodyweight: false,
        isCustom: true,
        archivedAt: null,
      },
      {
        id: 'custom-chest-supported-tbar',
        name: 'Plate-Loaded Chest-Supported Row',
        primaryMuscle: 'Back',
        secondaryMuscles: ['Biceps', 'Traps'],
        equipment: 'Row Machine, Weight Plates',
        isBodyweight: false,
        isCustom: true,
        archivedAt: null,
      },
      {
        id: 'custom-archived-old-press',
        name: 'Old Gym Converging Press',
        primaryMuscle: 'Chest',
        secondaryMuscles: ['Triceps'],
        equipment: 'Chest Press Machine',
        isBodyweight: false,
        isCustom: true,
        archivedAt: '2026-11-15T08:00:00.000Z',
      },
    ],
    sessions: [
      {
        id: 'seed-earlier',
        status: 'completed',
        startedAt: new Date(now - 9 * 86400000).toISOString(),
        completedAt: new Date(now - 9 * 86400000 + 1200000).toISOString(),
        durationSeconds: 1200,
        note: '',
        routineName: null,
        entries: [
          {
            id: 'earlier-bench',
            sessionId: 'seed-earlier',
            exerciseId: 'flat-barbell-bench-press',
            exerciseName: 'Flat Barbell Bench Press',
            unit: 'kg',
            entryOrder: 0,
            sets: [
              {
                id: 'earlier-set',
                exerciseEntryId: 'earlier-bench',
                setOrder: 1,
                weight: 80,
                reps: 8,
                completed: true,
                category: 'working',
              },
            ],
          },
        ],
      },
      {
        id: 'seed-session-push-1',
        status: 'completed',
        startedAt: twoDaysAgoStart,
        completedAt: twoDaysAgoEnd,
        durationSeconds: 3120,
        note: '',
        routineName: 'Gym Push (Chest, Shoulders & Triceps)',
        entries: [
          {
            id: 'seed-entry-bench',
            sessionId: 'seed-session-push-1',
            exerciseId: 'flat-barbell-bench-press',
            exerciseName: 'Flat Barbell Bench Press',
            note: 'Top set moved fast; ready for +2.5 kg next push Session.',
            unit: 'kg',
            entryOrder: 0,
            sets: [
              {
                id: 'seed-set-bench-1',
                exerciseEntryId: 'seed-entry-bench',
                setOrder: 1,
                weight: 60,
                reps: 10,
                category: 'warmup',
                completed: true,
              },
              {
                id: 'seed-set-bench-2',
                exerciseEntryId: 'seed-entry-bench',
                setOrder: 2,
                weight: 85,
                reps: 8,
                category: 'working',
                completed: true,
              },
              {
                id: 'seed-set-bench-3',
                exerciseEntryId: 'seed-entry-bench',
                setOrder: 3,
                weight: 85,
                reps: 7,
                category: 'failure',
                completed: true,
              },
            ],
          },
        ],
      },
    ],
  });
}
