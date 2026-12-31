import assert from 'node:assert/strict';
import { describe, test, type TestContext } from 'node:test';
import { getWebBackupNudge, readWebLastDataChange } from '../domain/web-safeguards.ts';
import {
  createIndexedDbSnapshotStore,
  createWebStorageRepository,
  type WebSnapshot,
  type WebSnapshotStore,
} from './web-storage-repository.ts';

const bench = {
  exerciseId: 'flat-barbell-bench-press',
  exerciseName: 'Flat Barbell Bench Press',
};

function mockIndexedDb(t: TestContext) {
  const records = new Map<string, unknown>();
  const connections: IDBDatabase[] = [];
  const reads: string[] = [];
  let failTransactions = 0;
  let abortTransactions = 0;
  let abortError: Error | null = null;
  let closes = 0;

  function open() {
    const db = {
      close() { closes++; },
      transaction(_store: string, mode: IDBTransactionMode) {
        if (failTransactions > 0) {
          failTransactions--;
          throw new DOMException('Connection closed', 'InvalidStateError');
        }
        const staged = new Map(records);
        const state = {
          get(key: string) {
            reads.push(key);
            const request = { result: structuredClone(staged.get(key)) } as IDBRequest;
            queueMicrotask(() => request.onsuccess?.(new Event('success')));
            return request;
          },
          put(value: unknown, key: string) {
            assert.equal(mode, 'readwrite');
            staged.set(key, structuredClone(value));
          },
          delete(key: string) {
            assert.equal(mode, 'readwrite');
            staged.delete(key);
          },
        };
        let aborted = false;
        const shouldAbortAsync = abortTransactions > 0;
        const asyncAbortError = shouldAbortAsync ? abortError : null;
        if (shouldAbortAsync) abortTransactions--;
        const tx = {
          error: null as Error | null,
          objectStore: () => state,
          abort() {
            aborted = true;
            tx.onabort?.(new Event('abort'));
          },
        } as unknown as IDBTransaction;
        setImmediate(() => {
          if (aborted) return;
          if (shouldAbortAsync) {
            (tx as unknown as { error: Error | null }).error = asyncAbortError;
            tx.onabort?.(new Event('abort'));
            return;
          }
          if (mode === 'readwrite') {
            records.clear();
            for (const [k, v] of staged) records.set(k, v);
          }
          tx.oncomplete?.(new Event('complete'));
        });
        return tx;
      },
    } as unknown as IDBDatabase;
    connections.push(db);
    const request = { result: db } as IDBOpenDBRequest;
    queueMicrotask(() => request.onsuccess?.(new Event('success')));
    return request;
  }

  Object.defineProperty(globalThis, 'indexedDB', { configurable: true, value: { open } });
  t.after(() => { Reflect.deleteProperty(globalThis, 'indexedDB'); });
  return {
    records, connections, reads,
    get closes() { return closes; },
    failNextTransactions(count: number) { failTransactions = count; },
    abortNextTransactions(count: number, error: Error | null = null) {
      abortTransactions = count;
      abortError = error;
    },
  };
}

function createFakeStore(initial: WebSnapshot | null = null) {
  let stored: WebSnapshot | null = initial ? structuredClone(initial) : null;
  let saveCount = 0;
  let failNextSave = false;

  const store: WebSnapshotStore = {
    async load() {
      return stored ? structuredClone(stored) : null;
    },
    async save(snapshot) {
      saveCount += 1;
      if (failNextSave) {
        failNextSave = false;
        throw new Error('Quota exceeded');
      }
      stored = structuredClone(snapshot);
    },
  };

  return {
    store,
    get saveCount() {
      return saveCount;
    },
    setFailNextSave(value: boolean) {
      failNextSave = value;
    },
    peek() {
      return stored;
    },
  };
}

describe('web storage repository', () => {
  test('rejects access before or after failed initialization until a successful retry', async (t) => {
    const { records } = mockIndexedDb(t);
    const store = createIndexedDbSnapshotStore();
    const repo = createWebStorageRepository(store);
    await assert.rejects(repo.startActiveSession(), /not initialized/);
    await assert.rejects(repo.getSettings(), /not initialized/);
    await repo.init();
    await repo.updateSettings({ defaultRestSeconds: 88 });
    const before = structuredClone(records);
    const load = t.mock.method(store, 'load', async () => { throw new Error('Read failed'); });
    await assert.rejects(repo.init(), /Read failed/);
    await assert.rejects(repo.updateSettings({ defaultRestSeconds: 40 }), /not initialized/);
    await assert.rejects(repo.updateSet('unknown', {}), /not initialized/);
    await assert.rejects(repo.restoreBackup({}), /not initialized/);
    await assert.rejects(repo.importCsv('', true), /not initialized/);
    assert.deepEqual(records, before);
    load.mock.restore();
    const [, settings] = await Promise.all([repo.init(), repo.getSettings()]);
    assert.equal(settings.defaultRestSeconds, 88);
  });

  test('rejects stale full and active writes across tabs, including after compaction', async (t) => {
    const { records } = mockIndexedDb(t);
    const first = createWebStorageRepository(createIndexedDbSnapshotStore());
    const second = createWebStorageRepository(createIndexedDbSnapshotStore());
    await first.init();
    const session = await first.startActiveSession();
    await second.init();
    await second.updateActiveSessionName(session.id, 'Latest');
    const before = structuredClone(records);
    await assert.rejects(first.updateActiveSessionName(session.id, 'Stale'), /reload/i);
    await assert.rejects(first.updateSettings({ preferredUnit: 'lbs' }), /reload/i);
    assert.deepEqual(records, before);
    await first.init();
    assert.equal((await first.getActiveSession())?.routineName, 'Latest');
    await assert.rejects(second.discardActiveSession(session.id), /reload/i);
    await assert.rejects(second.addExerciseEntry(session.id, bench), /reload/i);
    assert.equal((await second.getActiveSession())?.entries.length, 0);
  });

  test('reads during a failing patch wait for rollback to the last persisted edit', async (t) => {
    mockIndexedDb(t);
    const store = createIndexedDbSnapshotStore();
    const repo = createWebStorageRepository(store);
    await repo.init();
    const session = await repo.startActiveSession();
    await repo.updateActiveSessionName(session.id, 'Saved');
    const entered = Promise.withResolvers<void>();
    const saving = Promise.withResolvers<void>();
    store.savePatch = () => {
      entered.resolve();
      return saving.promise;
    };
    const write = repo.updateActiveSessionName(session.id, 'Unsaved');
    await entered.promise;
    const read = repo.getActiveSession();
    const backup = repo.exportBackup();
    await new Promise((resolve) => setImmediate(resolve));
    saving.reject(new Error('Quota exceeded'));
    await assert.rejects(write, /Quota exceeded/);
    assert.equal((await read)?.routineName, 'Saved');
    assert.equal((await backup).sessions[0].routineName, 'Saved');
  });

  test('hot edits bypass full exports and merge notes, sets and timer on reload', async (t) => {
    const { records, reads } = mockIndexedDb(t);
    const store = createIndexedDbSnapshotStore();
    const repo = createWebStorageRepository(store);
    await repo.init();
    await repo.importCsv('Date,Exercise Name,Weight,Reps\n2025-12-01,Bench Press,80,5', true);
    const session = await repo.startActiveSession();
    const base = records.get('snapshot') as WebSnapshot;
    // Memory exports stamp exportedAt before validating the complete history.
    const timestamps = t.mock.method(Date.prototype, 'toISOString');
    const entry = await repo.addExerciseEntry(session.id, bench);
    reads.length = 0;
    await repo.updateSet(entry.sets[0].id, { weight: 90, reps: 5, completed: true });
    await repo.updateExerciseEntryNote(entry.id, 'Paused');
    const timer = { entryId: entry.id, seconds: 45, endTime: 123456, notificationId: null };
    await repo.setRestTimer(timer, false);
    assert.equal(timestamps.mock.callCount(), 0);
    timestamps.mock.restore();
    assert.equal(reads.includes('snapshot'), false);
    assert.equal(records.get('snapshot'), base);
    assert.deepEqual(records.get('active_patch'), {
      baseRevision: base.revision,
      revision: base.revision + 4,
      activeSession: await repo.getActiveSession(),
      exerciseNotes: { [bench.exerciseId]: 'Paused' },
      restTimer: timer,
    });
    const saved = await store.load();
    assert.equal(saved?.revision, base.revision + 4);
    assert.equal(saved?.backup.sessions.length, 2);
    await assert.rejects(store.save({ ...base, revision: base.revision + 1 }, base.revision), /reload/i);
    const reopened = createWebStorageRepository(createIndexedDbSnapshotStore());
    await reopened.init();
    assert.equal(records.has('active_patch'), false);
    assert.deepEqual(await reopened.getActiveSession(), await repo.getActiveSession());
    assert.deepEqual(await reopened.getRestTimer(), timer);
    assert.equal((await reopened.exportBackup()).exerciseNotes[bench.exerciseId], 'Paused');
    await reopened.updateExerciseEntryNote(entry.id, '');
    assert.deepEqual((await store.load())?.backup.exerciseNotes, {});
    await reopened.finishActiveSession(session.id);
    assert.equal(records.has('active_patch'), false);
    assert.equal((await reopened.listCompletedSessions()).length, 2);
  });

  test('migrates unversioned snapshots and ignores unrelated patches', async (t) => {
    const { records } = mockIndexedDb(t);
    const store = createIndexedDbSnapshotStore();
    const repo = createWebStorageRepository(store);
    await repo.init();
    records.set('snapshot', { backup: await repo.exportBackup(), restTimer: null });
    records.set('active_patch', { baseRevision: 9, revision: 10 });
    await repo.init();
    assert.equal((await store.load())?.revision, 1);
    assert.equal(records.has('active_patch'), false);
  });

  test('reopens after close and versionchange and retries InvalidStateError exactly once', async (t) => {
    const db = mockIndexedDb(t);
    const store = createIndexedDbSnapshotStore();
    const repo = createWebStorageRepository(store);
    await repo.init();
    db.connections[0].onclose?.(new Event('close'));
    await store.load();
    db.connections[1].onversionchange?.(new Event('versionchange') as IDBVersionChangeEvent);
    assert.equal(db.closes, 1);
    await store.load();
    db.failNextTransactions(1);
    await repo.updateSettings({ preferredUnit: 'lbs' });
    assert.equal(db.connections.length, 4);
    db.failNextTransactions(2);
    await assert.rejects(store.load(), { name: 'InvalidStateError' });
    assert.equal(db.connections.length, 5);
    assert.equal((await store.load())?.backup.settings.preferredUnit, 'lbs');
    assert.equal(db.connections.length, 6);
  });

  test('reconnects and retries once on async WebKit tx.onabort disconnects, without retrying QuotaExceededError', async (t) => {
    const db = mockIndexedDb(t);
    const store = createIndexedDbSnapshotStore();
    const repo = createWebStorageRepository(store);
    await repo.init();
    const session = await repo.startActiveSession();
    const entry = await repo.addExerciseEntry(session.id, bench);
    assert.equal(db.connections.length, 1);

    // Async UnknownError (e.g. iOS WebKit "Connection to Indexed Database server lost") on hot active patch write
    db.abortNextTransactions(
      1,
      new DOMException('Connection to Indexed Database server lost', 'UnknownError')
    );
    await repo.updateSet(entry.sets[0].id, { weight: 100, reps: 6, completed: true });
    assert.equal(db.connections.length, 2);
    assert.equal((await store.load())?.backup.sessions[0].entries[0].sets[0].weight, 100);

    // Async silent abort (tx.error === null) during load retries once on a fresh connection
    db.abortNextTransactions(1, null);
    assert.equal((await store.load())?.backup.sessions[0].entries[0].sets[0].reps, 6);
    assert.equal(db.connections.length, 3);

    // Two consecutive async disconnects fail after a single retry and reset dbPromise for recovery
    db.abortNextTransactions(
      2,
      new DOMException('Connection to Indexed Database server lost', 'UnknownError')
    );
    await assert.rejects(
      repo.updateExerciseEntryNote(entry.id, 'Still disconnected'),
      { name: 'UnknownError' }
    );
    assert.equal(db.connections.length, 4);
    await repo.updateExerciseEntryNote(entry.id, 'Recovered');
    assert.equal(db.connections.length, 5);
    assert.equal((await repo.getActiveSession())?.entries[0].note, 'Recovered');

    // QuotaExceededError must NOT retry or drop the connection
    db.abortNextTransactions(
      1,
      new DOMException('Quota exceeded', 'QuotaExceededError')
    );
    await assert.rejects(
      repo.updateActiveSessionName(session.id, 'Too Big'),
      { name: 'QuotaExceededError' }
    );
    assert.equal(db.connections.length, 5);
    assert.equal((await repo.getActiveSession())?.routineName, null);
  });

  test('only committed data marks a backup stale and restore or backup resets the marker', async (t) => {
    let value: string | null = null;
    const localStorage = {
      getItem: () => value,
      setItem(_key: string, iso: string) { value = iso; },
      removeItem() { value = null; },
    };
    Object.defineProperty(globalThis, 'window', { configurable: true, value: { localStorage } });
    t.after(() => { Reflect.deleteProperty(globalThis, 'window'); });
    const fake = createFakeStore();
    const repo = createWebStorageRepository(fake.store);
    await repo.init();
    const lastBackupAt = '2026-12-01T00:00:00Z';
    await repo.updateSettings({ lastBackupAt });
    const csv = 'Date,Exercise Name,Weight,Reps\n2025-12-01,Bench Press,80,5';
    await repo.importCsv(csv, false);
    fake.setFailNextSave(true);
    await assert.rejects(repo.importCsv(csv, true), /Quota/);
    assert.equal(readWebLastDataChange(), lastBackupAt);
    await repo.importCsv(csv, true);
    assert.equal(getWebBackupNudge({
      completedSessions: await repo.listCompletedSessions(), lastBackupAt,
    })?.hasUnsavedChanges, true);
    const backup = await repo.exportBackup();
    await repo.updateSettings({ lastBackupAt: '2026-12-31T23:59:59Z' });
    assert.equal(readWebLastDataChange(), '2026-12-31T23:59:59Z');
    await repo.restoreBackup(backup);
    assert.equal(readWebLastDataChange(), lastBackupAt);
  });

  test('persists active session, rest timer, settings, and history across reloads', async () => {
    const fake = createFakeStore();
    const repo1 = createWebStorageRepository(fake.store);
    await repo1.init();

    await repo1.updateSettings({ preferredUnit: 'lbs', defaultRestSeconds: 90 });
    await repo1.toggleFavoriteExercise('flat-barbell-bench-press');
    await repo1.saveRoutine({
      id: '',
      name: 'Push A',
      items: [
        {
          exerciseId: 'flat-barbell-bench-press',
          exerciseName: 'Flat Barbell Bench Press',
          target: 3,
        },
      ],
    });
    const session = await repo1.startActiveSession({
      startedAt: '2026-12-30T08:00:00.000Z',
      routineName: 'Push A',
    });
    const entry = await repo1.addExerciseEntry(session.id, {
      exerciseId: 'flat-barbell-bench-press',
      exerciseName: 'Flat Barbell Bench Press',
    });
    await repo1.updateSet(entry.sets[0].id, {
      weight: 185,
      reps: 8,
      completed: true,
    });
    await repo1.updateExerciseEntryNote(entry.id, 'Pause on chest');
    const endTime = Date.parse('2026-12-30T08:02:00.000Z');
    await repo1.setRestTimer(
      {
        entryId: entry.id,
        endTime,
        seconds: 90,
        notificationId: null,
      },
      true
    );

    // Simulate closing and reopening the PWA
    const repo2 = createWebStorageRepository(fake.store);
    await repo2.init();

    const settings = await repo2.getSettings();
    assert.equal(settings.preferredUnit, 'lbs');
    assert.equal(settings.defaultRestSeconds, 90);
    assert.deepEqual(await repo2.getFavoriteExerciseIds(), [
      'flat-barbell-bench-press',
    ]);
    assert.equal((await repo2.listRoutines()).length, 1);

    const active = await repo2.getActiveSession();
    assert.ok(active);
    assert.equal(active.routineName, 'Push A');
    assert.equal(active.entries[0].note, 'Pause on chest');
    assert.equal(active.entries[0].sets[0].weight, 185);
    assert.equal(active.entries[0].sets[0].completed, true);

    const timer = await repo2.getRestTimer();
    assert.deepEqual(timer, {
      entryId: entry.id,
      endTime,
      seconds: 90,
      notificationId: null,
    });
  });

  test('rolls back in-memory state when storage save fails', async () => {
    const fake = createFakeStore();
    const repo = createWebStorageRepository(fake.store);
    await repo.init();
    await repo.updateSettings({ defaultRestSeconds: 90 });

    fake.setFailNextSave(true);
    await assert.rejects(
      () => repo.updateSettings({ defaultRestSeconds: 180 }),
      /Quota exceeded/
    );

    const settings = await repo.getSettings();
    assert.equal(settings.defaultRestSeconds, 90);
  });

  test('CSV preview does not write to storage while commit persists', async () => {
    const fake = createFakeStore();
    const repo = createWebStorageRepository(fake.store);
    await repo.init();

    const csv = [
      'Date,Session,Exercise,Set,Weight,Unit,Reps,Category',
      '2026-12-20T09:00:00Z,Push,Flat Barbell Bench Press,1,80,kg,8,working',
    ].join('\n');

    const before = fake.saveCount;
    const preview = await repo.importCsv(csv, false);
    assert.equal(preview.sessions.length, 1);
    assert.equal(fake.saveCount, before);

    await repo.importCsv(csv, true);
    assert.equal(fake.saveCount, before + 1);

    const reloaded = createWebStorageRepository(fake.store);
    await reloaded.init();
    assert.equal((await reloaded.listCompletedSessions()).length, 1);
  });

  test('confirming an older backup does not erase newer web data-change markers', async () => {
    const prevWindow = (globalThis as { window?: unknown }).window;
    const storageMap = new Map<string, string>();
    (globalThis as { window?: unknown }).window = {
      localStorage: {
        getItem: (key: string) => storageMap.get(key) ?? null,
        setItem: (key: string, value: string) => {
          storageMap.set(key, value);
        },
        removeItem: (key: string) => {
          storageMap.delete(key);
        },
      },
    };
    try {
      const fake = createFakeStore();
      const repo = createWebStorageRepository(fake.store);
      await repo.init();

      const exportedAt = '2026-12-30T10:00:00.000Z';
      // Import historical workout after the unconfirmed export started.
      const csv = [
        'Date,Session,Exercise,Set,Weight,Unit,Reps,Category',
        '2026-12-01T09:00:00Z,Legacy,Flat Barbell Bench Press,1,80,kg,8,working',
      ].join('\n');
      await repo.importCsv(csv, true);

      const changeAfterImport = storageMap.get('muscle-lab:last-data-change');
      assert.ok(changeAfterImport);
      assert.ok(Date.parse(changeAfterImport) > Date.parse(exportedAt));

      // Late confirmation of the older export must preserve the newer data-change marker.
      await repo.updateSettings({ lastBackupAt: exportedAt });
      assert.equal(
        storageMap.get('muscle-lab:last-data-change'),
        changeAfterImport
      );
    } finally {
      if (prevWindow === undefined) {
        delete (globalThis as { window?: unknown }).window;
      } else {
        (globalThis as { window?: unknown }).window = prevWindow;
      }
    }
  });
});
