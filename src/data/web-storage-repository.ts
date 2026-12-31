import { validateBackup, type Backup } from '../domain/backup.ts';
import { validateRest, type RestTimer } from '../domain/rest.ts';
import { createMemoryRepository } from './memory-repository.ts';
import type { MuscleLabRepository } from './types.ts';
import type { Session } from '../domain/types.ts';
import {
  readWebLastDataChange,
  recordWebDataChange,
} from '../domain/web-safeguards.ts';

export interface WebSnapshot {
  revision: number;
  backup: Backup;
  restTimer: RestTimer | null;
}

interface ActivePatch {
  baseRevision: number;
  revision: number;
  activeSession: Session | null;
  restTimer: RestTimer | null;
  exerciseNotes: Backup['exerciseNotes'];
}

export interface WebSnapshotStore {
  load(): Promise<WebSnapshot | null>;
  save(snapshot: WebSnapshot, expectedRevision: number): Promise<void>;
  savePatch?(patch: ActivePatch, expectedRevision: number): Promise<void>;
}

const IDB_NAME = 'muscle-lab-db';
const IDB_VERSION = 1;
const IDB_STORE = 'state';
const IDB_KEY = 'snapshot';
const PATCH_KEY = 'active_patch';

function openSnapshotDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(
        new Error(
          'Browser storage (IndexedDB) is unavailable. Disable Private Browsing or allow site storage to save workouts.'
        )
      );
      return;
    }

    const request = indexedDB.open(IDB_NAME, IDB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(
        request.error ??
          new Error(
            'Unable to open browser storage. Check Safari storage settings and retry.'
          )
      );
  });
}

function normalizeSnapshot(raw: unknown): WebSnapshot | null {
  if (raw == null) return null;
  if (typeof raw !== 'object' || !('backup' in raw)) {
    throw new Error('Saved browser workout data is corrupted.');
  }
  const revision = 'revision' in raw ? raw.revision : 0;
  if (typeof revision !== 'number' || !Number.isSafeInteger(revision) || revision < 0) {
    throw new Error('Saved browser workout revision is corrupted.');
  }
  const record = raw as { backup: unknown; restTimer?: unknown };
  const backup = validateBackup(record.backup);
  let restTimer: RestTimer | null = null;
  if (record.restTimer != null && typeof record.restTimer === 'object') {
    const candidate = record.restTimer as Partial<RestTimer>;
    if (
      typeof candidate.entryId === 'string' &&
      candidate.entryId.length > 0 &&
      (candidate.notificationId === null ||
        typeof candidate.notificationId === 'string')
    ) {
      try {
        validateRest(candidate as RestTimer);
        restTimer = candidate as RestTimer;
      } catch {
        // Ignore stale or malformed rest timers rather than blocking workout history load.
        restTimer = null;
      }
    }
  }
  return { revision, backup, restTimer };
}

function mergePatch(snapshot: WebSnapshot, patch: ActivePatch): WebSnapshot {
  const { backup } = snapshot;
  const active = backup.sessions.find((s) => s.status === 'in_progress');
  if (
    patch.activeSession?.id !== active?.id ||
    (patch.activeSession !== null && patch.activeSession.status !== 'in_progress') ||
    !patch.exerciseNotes ||
    !Number.isSafeInteger(patch.revision) ||
    patch.revision <= snapshot.revision
  ) {
    throw new Error('Saved browser workout changes are corrupted.');
  }
  return {
    revision: patch.revision,
    restTimer: patch.restTimer,
    backup: {
      ...backup,
      exerciseNotes: patch.exerciseNotes,
      sessions: backup.sessions.map((s) => (s === active ? patch.activeSession! : s)),
    },
  };
}

function isReconnectableIdbError(error: unknown): boolean {
  const name = (error as { name?: string } | null)?.name;
  return (
    name === 'InvalidStateError' ||
    name === 'UnknownError' ||
    name === 'AbortError'
  );
}

const RECONNECT_ABORT = Symbol('reconnect_abort');

function markReconnectAbort(error: Error): Error {
  (error as Error & { [RECONNECT_ABORT]?: boolean })[RECONNECT_ABORT] = true;
  return error;
}

function shouldRetryIdbError(error: unknown): boolean {
  return (
    isReconnectableIdbError(error) ||
    Boolean(
      error &&
        typeof error === 'object' &&
        (error as { [RECONNECT_ABORT]?: boolean })[RECONNECT_ABORT]
    )
  );
}

export function createIndexedDbSnapshotStore(): WebSnapshotStore {
  let dbPromise: Promise<IDBDatabase> | null = null;

  async function runTransaction<T>(
    mode: IDBTransactionMode,
    start: (state: IDBObjectStore, abort: (error: unknown) => void) => T,
    retry = true
  ): Promise<T> {
    const pending = (dbPromise ??= openSnapshotDatabase());
    function clear() {
      if (dbPromise === pending) dbPromise = null;
    }
    const db = await pending.catch((error) => {
      clear();
      throw error;
    });
    db.onclose = clear;
    db.onversionchange = () => {
      clear();
      db.close();
    };

    try {
      const tx = db.transaction(IDB_STORE, mode);
      // Issue the first request synchronously while the transaction is active.
      return await new Promise<T>((resolve, reject) => {
        tx.onabort = () =>
          reject(tx.error ?? markReconnectAbort(new Error('Browser storage transaction was aborted.')));
        const result = start(tx.objectStore(IDB_STORE), (error) => {
          reject(error);
          tx.abort();
        });
        tx.oncomplete = () => resolve(result);
      });
    } catch (error) {
      if (shouldRetryIdbError(error)) {
        clear();
        db.close();
        if (retry) return runTransaction(mode, start, false);
      }
      throw error;
    }
  }

  function write(next: WebSnapshot | ActivePatch, expectedRevision: number) {
    return runTransaction('readwrite', (state, abort) => {
      function commit(baseRevision: number, revision: number) {
        if (
          revision !== expectedRevision ||
          next.revision !== revision + 1 ||
          ('baseRevision' in next && next.baseRevision !== baseRevision)
        ) {
          abort(new Error('Workout data changed in another tab. Reload before saving again.'));
          return;
        }
        try {
          if ('baseRevision' in next) {
            state.put(next, PATCH_KEY);
          } else {
            state.put(next, IDB_KEY);
            state.delete(PATCH_KEY);
          }
        } catch (error) {
          abort(error);
        }
      }

      const request = state.get(PATCH_KEY);
      request.onsuccess = () => {
        const patch: ActivePatch | undefined = request.result;
        // Full writes always clear the patch. Repeated edits need only its revision.
        if (patch && 'baseRevision' in next && patch.baseRevision === next.baseRevision) {
          commit(patch.baseRevision, patch.revision);
          return;
        }
        const base = state.get(IDB_KEY);
        base.onsuccess = () => {
          const revision = base.result?.revision ?? 0;
          commit(revision, patch && patch.baseRevision === revision ? patch.revision : revision);
        };
      };
    });
  }

  return {
    async load() {
      const [base, changes] = await runTransaction('readonly', (state) => [
        state.get(IDB_KEY),
        state.get(PATCH_KEY),
      ]);
      const snapshot = normalizeSnapshot(base.result);
      const patch: ActivePatch | undefined = changes.result;
      if (!snapshot && patch) throw new Error('Saved browser workout snapshot is missing.');
      return snapshot && patch?.baseRevision === snapshot.revision
        ? normalizeSnapshot(mergePatch(snapshot, patch))
        : snapshot;
    },
    save: write,
    savePatch: write,
  };
}

function requestBrowserPersistentStorage(): void {
  try {
    const storage =
      typeof navigator !== 'undefined' ? navigator.storage : undefined;
    if (storage && typeof storage.persist === 'function') {
      void storage.persist().catch(() => {});
    }
  } catch {
    // Best-effort browser hint only.
  }
}

export function createWebStorageRepository(
  store: WebSnapshotStore
): MuscleLabRepository {
  let inner: MuscleLabRepository;
  let lastSaved: WebSnapshot | null = null;
  let lastPatch: ActivePatch | null = null;
  let queue: Promise<void> = Promise.resolve();

  async function captureSnapshot(revision: number): Promise<WebSnapshot> {
    const [backup, restTimer] = await Promise.all([
      inner.exportBackup(),
      inner.getRestTimer(),
    ]);
    return { revision, backup, restTimer };
  }

  async function restoreSnapshot(snapshot: WebSnapshot): Promise<void> {
    await inner.restoreBackup(snapshot.backup);
    if (snapshot.restTimer) {
      try {
        await inner.setRestTimer(snapshot.restTimer, false);
      } catch {
        // Active entry may no longer exist; leave rest timer cleared.
      }
    }
  }

  function enqueue<T>(task: () => Promise<T>): Promise<T> {
    const run = queue.then(task);
    queue = run.then(() => undefined, () => undefined);
    return run;
  }

  let initStarted = false;
  function init() {
    initStarted = true;
    return enqueue(async () => {
      lastSaved = null;
      lastPatch = null;
      inner = createMemoryRepository();
      await inner.init();
      const stored = await store.load();
      if (stored) await restoreSnapshot(stored);
      const revision = stored?.revision ?? 0;
      const snapshot = await captureSnapshot(revision + 1);
      await store.save(snapshot, revision);
      lastSaved = snapshot;
      requestBrowserPersistentStorage();
    });
  }

  function ready<T>(task: (snapshot: WebSnapshot) => Promise<T>): Promise<T> {
    // Legacy snapshot-only adapters initialize on first use.
    if (!store.savePatch && !initStarted) void init();
    return enqueue(() => {
      if (!lastSaved) {
        throw new Error('Browser storage is not initialized. Retry init() before accessing workouts.');
      }
      return task(lastSaved);
    });
  }

  function mutate<T>(
    task: () => Promise<T>,
    kind: 'data' | 'full' | 'restore' | 'active' = 'full',
    noteEntryId?: string
  ): Promise<T> {
    return ready(async (base) => {
      const expected = lastPatch?.revision ?? base.revision;
      const revision = expected + 1;
      const result = await task();
      try {
        if (kind === 'active') {
          const activeSession = await inner.getActiveSession();
          let exerciseNotes = lastPatch?.exerciseNotes ?? base.backup.exerciseNotes;
          if (noteEntryId) {
            // Only the edited entry changes the saved note, even for duplicate exercises.
            const entry = activeSession!.entries.find((e) => e.id === noteEntryId)!;
            exerciseNotes = { ...exerciseNotes };
            if (entry.note) exerciseNotes[entry.exerciseId] = entry.note;
            else delete exerciseNotes[entry.exerciseId];
          }
          const patch = {
            baseRevision: base.revision,
            revision,
            activeSession,
            restTimer: await inner.getRestTimer(),
            exerciseNotes,
          };
          if (store.savePatch) {
            await store.savePatch(patch, expected);
            lastPatch = patch;
          } else {
            const snapshot = mergePatch(base, patch);
            await store.save(snapshot, expected);
            lastSaved = snapshot;
          }
        } else {
          const snapshot = await captureSnapshot(revision);
          await store.save(snapshot, expected);
          lastSaved = snapshot;
          lastPatch = null;
          const before = base.backup.settings.lastBackupAt;
          const after = snapshot.backup.settings.lastBackupAt;
          if (kind === 'data') {
            recordWebDataChange();
          } else if (kind === 'restore') {
            recordWebDataChange(after);
          } else if (
            after &&
            (!before || Date.parse(after) > Date.parse(before))
          ) {
            const currentChange = readWebLastDataChange();
            const currentChangeMs = currentChange
              ? Date.parse(currentChange)
              : Number.NaN;
            if (
              !Number.isFinite(currentChangeMs) ||
              currentChangeMs <= Date.parse(after)
            ) {
              recordWebDataChange(after);
            }
          }
        }
      } catch (error) {
        await restoreSnapshot(lastPatch ? mergePatch(base, lastPatch) : base);
        throw error;
      }
      return result;
    });
  }

  return {
    init,

    // Read-only methods
    exportBackup: () => ready(() => inner.exportBackup()),
    getSettings: () => ready(() => inner.getSettings()),
    listCustomExercises: (options) => ready(() => inner.listCustomExercises(options)),
    getCustomExercise: (id) => ready(() => inner.getCustomExercise(id)),
    listDeletedBuiltinExerciseIds: () => ready(() => inner.listDeletedBuiltinExerciseIds()),
    getFavoriteExerciseIds: () => ready(() => inner.getFavoriteExerciseIds()),
    listBodyMeasurements: () => ready(() => inner.listBodyMeasurements()),
    listRoutines: () => ready(() => inner.listRoutines()),
    getRestTimer: () => ready(() => inner.getRestTimer()),
    restDurations: () => ready(() => inner.restDurations()),
    getActiveSession: () => ready(() => inner.getActiveSession()),
    listCompletedSessions: () => ready(() => inner.listCompletedSessions()),

    // Conditional write (preview does not mutate)
    importCsv(text, commit = false, defaultUnit) {
      if (!commit) return ready(() => inner.importCsv(text, false, defaultUnit));
      return mutate(() => inner.importCsv(text, true, defaultUnit), 'data');
    },

    // Mutating methods persisted atomically to IndexedDB
    restoreBackup: (raw) => mutate(() => inner.restoreBackup(raw), 'restore'),
    updateSettings: (patch) => mutate(() => inner.updateSettings(patch)),
    createCustomExercise: (input) =>
      mutate(() => inner.createCustomExercise(input), 'data'),
    updateCustomExercise: (id, input) =>
      mutate(() => inner.updateCustomExercise(id, input), 'data'),
    archiveCustomExercise: (id) =>
      mutate(() => inner.archiveCustomExercise(id), 'data'),
    restoreCustomExercise: (id) =>
      mutate(() => inner.restoreCustomExercise(id), 'data'),
    deleteBuiltinExercise: (exerciseId) =>
      mutate(() => inner.deleteBuiltinExercise(exerciseId)),
    restoreBuiltinExercise: (exerciseId) =>
      mutate(() => inner.restoreBuiltinExercise(exerciseId)),
    toggleFavoriteExercise: (exerciseId) =>
      mutate(() => inner.toggleFavoriteExercise(exerciseId)),
    saveBodyMeasurement: (input) =>
      mutate(() => inner.saveBodyMeasurement(input), 'data'),
    deleteBodyMeasurement: (id) =>
      mutate(() => inner.deleteBodyMeasurement(id), 'data'),
    saveRoutine: (routine) => mutate(() => inner.saveRoutine(routine), 'data'),
    deleteRoutine: (id) => mutate(() => inner.deleteRoutine(id), 'data'),
    setRestTimer: (timer, remember) =>
      mutate(() => inner.setRestTimer(timer, remember), remember ? 'full' : 'active'),
    clearRestDuration: (exerciseId) =>
      mutate(() => inner.clearRestDuration(exerciseId)),
    clearAllRestDurations: () => mutate(() => inner.clearAllRestDurations()),
    editCompletedSession: (session) =>
      mutate(() => inner.editCompletedSession(session), 'data'),
    deleteCompletedSession: (id) =>
      mutate(() => inner.deleteCompletedSession(id), 'data'),
    startActiveSession: (input) =>
      mutate(() => inner.startActiveSession(input)),
    updateActiveSessionName: (sessionId, name) =>
      mutate(() => inner.updateActiveSessionName(sessionId, name), 'active'),
    updateExerciseEntryNote: (entryId, note) =>
      mutate(() => inner.updateExerciseEntryNote(entryId, note), 'active', entryId),
    addExerciseEntry: (sessionId, input) =>
      mutate(() => inner.addExerciseEntry(sessionId, input), 'active'),
    replaceExerciseEntry: (entryId, input) =>
      mutate(() => inner.replaceExerciseEntry(entryId, input), 'active'),
    prependWarmupSets: (entryId, warmups, options) =>
      mutate(() => inner.prependWarmupSets(entryId, warmups, options), 'active'),
    removeExerciseEntry: (entryId) =>
      mutate(() => inner.removeExerciseEntry(entryId), 'active'),
    reorderExerciseEntries: (sessionId, orderedEntryIds) =>
      mutate(() => inner.reorderExerciseEntries(sessionId, orderedEntryIds), 'active'),
    updateExerciseEntryUnit: (entryId, unit) =>
      mutate(() => inner.updateExerciseEntryUnit(entryId, unit), 'active'),
    addSet: (entryId, initial) => mutate(() => inner.addSet(entryId, initial), 'active'),
    updateSet: (setId, patch) => mutate(() => inner.updateSet(setId, patch), 'active'),
    deleteSet: (setId) => mutate(() => inner.deleteSet(setId), 'active'),
    finishActiveSession: (sessionId, completedAt) =>
      mutate(() => inner.finishActiveSession(sessionId, completedAt)),
    discardActiveSession: (sessionId) =>
      mutate(() => inner.discardActiveSession(sessionId)),
  };
}
