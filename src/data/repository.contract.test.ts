import { MIGRATIONS } from './migrations.ts';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, test, type TestContext } from 'node:test';
import { defaultAvailablePlates } from '../domain/plates.ts';
import type {
  AppSettings,
  CustomExerciseInput,
  SessionSet,
  WeightUnit,
} from '../domain/types.ts';
import { createSimulatedBackup } from '../domain/simulated-data.ts';
import { createMemoryRepository } from './memory-repository.ts';
import {
  createWebStorageRepository,
  type WebSnapshot,
} from './web-storage-repository.ts';
import { createNodeSqliteExecutor } from './node-sqlite-executor.ts';
import { createSqliteRepository } from './sqlite-repository.ts';
import type { MuscleLabRepository } from './types.ts';

const defaultSettings: AppSettings = {
  preferredUnit: 'kg',
  defaultRestSeconds: 120,
  soundEnabled: true,
  hapticsEnabled: true,
  showSetDeleteButton: false,
  keepScreenAwake: false,
  autoStartRestMode: 'all',
  measurementUnit: 'cm',
  lastBackupAt: null,
  availablePlates: defaultAvailablePlates(),
};

const customInput: CustomExerciseInput = {
  name: 'Cable Chest Press',
  primaryMuscle: 'Chest',
  secondaryMuscles: ['Triceps', 'Shoulders'],
  equipment: 'Cable Machine',
  isBodyweight: false,
};

const updatedInput: CustomExerciseInput = {
  name: 'Ring Row',
  primaryMuscle: 'Back',
  secondaryMuscles: ['Biceps'],
  equipment: 'Gymnastic Rings',
  isBodyweight: true,
};

const startedAt = '2026-12-01T08:00:00.000Z';
const measurement = {
  measuredAt: startedAt,
  bodyweightKg: 80.5,
  bodyFatPercent: 17.2,
  measurementsCm: { waist: 84.5, chest: 103 },
  note: 'Morning',
};
const benchPress = {
  exerciseId: 'flat-barbell-bench-press',
  exerciseName: 'Flat Barbell Bench Press',
};
const squat = { exerciseId: 'barbell-squat', exerciseName: 'Barbell Squat' };

function sqliteFixture(context: TestContext) {
  const executor = createNodeSqliteExecutor();
  context.after(() => executor.close());
  return { executor, repository: createSqliteRepository(executor) };
}

function repositoryContract(
  name: string,
  createRepository: (context: TestContext) => MuscleLabRepository
) {
  describe(name, () => {
    test('body measurements create, update, sort by instant and delete independent copies', async (context) => {
      const repo = createRepository(context);
      const input = {
        ...measurement,
        measurementsCm: { ...measurement.measurementsCm },
      };
      const saved = await repo.saveBodyMeasurement(input);
      assert.ok(saved.id);
      const older = await repo.saveBodyMeasurement({
        ...measurement,
        id: 'baseline',
        measuredAt: '2026-12-01T10:00:00+08:00',
      });
      assert.equal(older.id, 'baseline');
      input.measurementsCm.waist = 90;
      saved.measurementsCm.chest = 110;
      const expected = { ...measurement, id: saved.id };
      const listed = await repo.listBodyMeasurements();
      assert.deepEqual(listed, [expected, older]);
      listed[0].measurementsCm.waist = 95;
      assert.deepEqual(await repo.listBodyMeasurements(), [expected, older]);

      const update = {
        ...older,
        measuredAt: '2026-12-02T08:00:00Z',
        bodyweightKg: null,
        bodyFatPercent: null,
        measurementsCm: { waist: 83 },
        note: '',
      };
      assert.deepEqual(await repo.saveBodyMeasurement(update), update);
      assert.deepEqual(await repo.listBodyMeasurements(), [update, expected]);
      await repo.deleteBodyMeasurement(older.id);
      assert.deepEqual(await repo.listBodyMeasurements(), [expected]);
    });

    test('invalid body measurements cannot overwrite a saved entry', async (context) => {
      const repo = createRepository(context);
      const saved = await repo.saveBodyMeasurement(measurement);
      for (const patch of [
        { measuredAt: 'yesterday' },
        { id: ' ' },
        { bodyweightKg: NaN },
        { bodyweightKg: 19 },
        { bodyFatPercent: 71 },
        { measurementsCm: { chest: 301 } },
        { bodyweightKg: null, bodyFatPercent: null, measurementsCm: {} },
      ]) {
        await assert.rejects(repo.saveBodyMeasurement({ ...saved, ...patch }), {
          name: 'Error',
          message: /^[A-Z][^\[\]{}\n]+\.$/,
        });
      }
      assert.deepEqual(await repo.listBodyMeasurements(), [saved]);
    });

    test('Native Backup replaces body measurements and rejects invalid restores atomically', async (context) => {
      const repo = createRepository(context);
      const saved = await repo.saveBodyMeasurement(measurement);
      const second = await repo.saveBodyMeasurement({
        ...measurement,
        measuredAt: '2026-12-03T08:00:00Z',
        measurementsCm: {},
      });
      const backup = await repo.exportBackup();
      assert.equal(backup.version, 2);
      assert.deepEqual(backup.bodyMeasurements, [second, saved]);
      await repo.deleteBodyMeasurement(saved.id);
      const extra = await repo.saveBodyMeasurement({
        ...measurement,
        id: 'extra',
      });
      await assert.rejects(
        repo.restoreBackup({ ...backup, bodyMeasurements: [saved, saved] }),
        /Duplicate IDs/
      );
      assert.deepEqual(await repo.listBodyMeasurements(), [second, extra]);
      await repo.restoreBackup(JSON.parse(JSON.stringify(backup)));
      assert.deepEqual(await repo.listBodyMeasurements(), [second, saved]);
      assert.deepEqual((await repo.exportBackup()).bodyMeasurements, [
        second,
        saved,
      ]);
      const { bodyMeasurements: _, ...withoutMeasurements } = backup;
      await repo.restoreBackup(withoutMeasurements);
      assert.deepEqual(await repo.listBodyMeasurements(), []);
    });

    test('CSV import retains duration, notes, repeated logs and retired exercise history through Native Backup', async (context) => {
      const repo = createRepository(context);
      const exerciseId = 'dragon-flag';
      const header =
        'Date,Session ID,Duration (Seconds),Exercise ID,Exercise Name,Set Order,Weight,Unit,Reps,Category,Notes';
      const text = [
        header,
        `${startedAt},workout,127,${exerciseId},Dragon Flag,1,0,kg,9,working,Slow negative`,
        `${startedAt},workout,127,${exerciseId},Dragon Flag,2,0,kg,6,failure,Slow negative`,
        `${startedAt},workout,127,${exerciseId},Dragon Flag,1,0,kg,8,working,Tempo`,
        `${startedAt},workout,127,${exerciseId},Dragon Flag,2,0,kg,5,failure,Tempo`,
      ].join('\n');
      const result = await repo.importCsv(text, true);
      assert.deepEqual(
        result.customExercises.map((e) => e.id),
        [exerciseId]
      );
      assert.equal(result.customExercises[0].isBodyweight, true);
      const backup = await repo.exportBackup();
      await repo.restoreBackup(JSON.parse(JSON.stringify(backup)));
      const [s] = await repo.listCompletedSessions();
      assert.equal(s.durationSeconds, 127);
      assert.deepEqual(
        s.entries.map((e) => e.note),
        ['Slow negative', 'Tempo']
      );
      for (const entry of s.entries) {
        assert.equal(entry.exerciseName, 'Dragon Flag');
        assert.equal(entry.exerciseId, exerciseId);
      }
      const again = await repo.importCsv(text, true);
      assert.equal(again.duplicates, 1);
      assert.equal(again.customExercises.length, 0);
    });

    test('old native backups recover missing exercise definitions by ID exactly once', async (context) => {
      const repo = createRepository(context);
      const active = await repo.startActiveSession();
      await repo.addExerciseEntry(active.id, {
        exerciseId: 'missing',
        exerciseName: 'Pool Row',
      });
      const data = await repo.exportBackup();
      await repo.restoreBackup({
        ...data,
        customExercises: [],
        favoriteExerciseIds: ['dragon-flag', 'missing'],
        restDurations: { 'dragon-flag': 30, 'svend-press': 90 },
      });
      const restored = await repo.listCustomExercises();
      assert.deepEqual(restored.map((e) => e.id).sort(), [
        'dragon-flag',
        'missing',
        'svend-press',
      ]);
      assert.equal(restored.find((e) => e.id === 'missing')?.name, 'Pool Row');
      assert.equal(
        restored.find((e) => e.id === 'dragon-flag')?.isBodyweight,
        true
      );
    });

    test('Native Backup round trip, rejected multi-Active restore and additive CSV Import', async (context) => {
      const repo = createRepository(context);
      const ex = await repo.createCustomExercise(customInput);
      await repo.archiveCustomExercise(ex.id);
      await repo.deleteBuiltinExercise('barbell-squat');
      await repo.toggleFavoriteExercise(ex.id);
      await repo.updateSettings({ preferredUnit: 'lbs' });
      const active = await repo.startActiveSession();
      const entry = await repo.addExerciseEntry(active.id, benchPress);
      await repo.updateExerciseEntryNote(entry.id, 'Seat pin 4');
      await repo.setRestTimer(
        { entryId: entry.id, seconds: 75, endTime: 123, notificationId: 'old' },
        true
      );
      const text = [
        'Date,Workout ID,Exercise ID,Exercise Name,Set Order,Weight,Unit,Reps',
        `${startedAt},one,custom,My special row,1,40,kg,8`,
      ].join('\n');
      const preview = await repo.importCsv(text);
      assert.equal(preview.customExercises.length, 1);
      assert.deepEqual(await repo.listCompletedSessions(), []);
      await repo.importCsv(text, true);
      const backup = await repo.exportBackup();
      await assert.rejects(
        repo.restoreBackup({
          ...backup,
          sessions: [...backup.sessions, { ...active, id: 'other' }],
        }),
        /one Active/
      );
      assert.equal((await repo.getRestTimer())?.notificationId, 'old');
      await repo.discardActiveSession(active.id);
      await repo.updateSettings({ preferredUnit: 'kg' });
      await repo.restoreBackup(JSON.parse(JSON.stringify(backup)));
      assert.equal(await repo.getRestTimer(), null);
      const again = await repo.importCsv(text, true);
      assert.equal(again.duplicates, 1);
      assert.equal(again.customExercises.length, 0);
      const roundtrip = await repo.exportBackup();
      assert.deepEqual({ ...roundtrip, exportedAt: backup.exportedAt }, backup);
      assert.deepEqual(roundtrip.exerciseNotes, {
        [benchPress.exerciseId]: 'Seat pin 4',
      });
      await assert.rejects(repo.importCsv('not CSV', true));
      assert.equal((await repo.listCompletedSessions()).length, 1);
      assert.deepEqual((await repo.getActiveSession())?.entries, [
        { ...entry, note: 'Seat pin 4' },
      ]);
    });

    test('active entry and set edits reject completed sessions without changing the backup', async (context) => {
      const repo = createRepository(context);
      const { id } = await repo.startActiveSession();
      const bench = await repo.addExerciseEntry(id, benchPress);
      const legs = await repo.addExerciseEntry(id, squat);
      for (const entry of [bench, legs]) {
        await repo.updateSet(entry.sets[0].id, { weight: 90, reps: 3, completed: true });
      }
      await repo.finishActiveSession(id);
      await repo.startActiveSession();
      const before = await repo.exportBackup();
      const setId = bench.sets[0].id;
      for (const edit of [
        () => repo.updateActiveSessionName(id, 'Late title'),
        () => repo.updateExerciseEntryNote(bench.id, 'Late note'),
        () => repo.addExerciseEntry(id, benchPress),
        () => repo.removeExerciseEntry(bench.id),
        () => repo.reorderExerciseEntries(id, [legs.id, bench.id]),
        () => repo.updateExerciseEntryUnit(bench.id, 'lbs'),
        () => repo.addSet(bench.id),
        () => repo.updateSet(setId, { reps: 8 }),
        () => repo.deleteSet(setId),
      ]) {
        await assert.rejects(edit(), {
          message: 'Only an in-progress Active Session can be modified.',
        });
        const after = await repo.exportBackup();
        assert.deepEqual({ ...after, exportedAt: before.exportedAt }, before);
      }
    });

    test('Completed Session edits are atomic and deletion removes children without touching the Active Session', async (context) => {
      const repo = createRepository(context);
      const s = await repo.startActiveSession();
      assert.equal(
        await repo.updateActiveSessionName(s.id, '  Chest Focus  '),
        'Chest Focus'
      );
      assert.equal((await repo.getActiveSession())?.routineName, 'Chest Focus');
      assert.equal(await repo.updateActiveSessionName(s.id, '   '), null);
      assert.equal((await repo.getActiveSession())?.routineName, null);
      const entry = await repo.addExerciseEntry(s.id, benchPress);
      const id = entry.sets[0].id;
      await repo.updateSet(id, { weight: 90, reps: 3, completed: true });
      const old = await repo.finishActiveSession(s.id);
      const active = await repo.startActiveSession();
      await assert.rejects(repo.deleteCompletedSession(active.id));
      await assert.rejects(repo.editCompletedSession({ ...old, entries: [] }));
      assert.deepEqual(await repo.listCompletedSessions(), [old]);
      old.entries[0].sets[0].reps = 12;
      old.entries[0].note = 'Corrected';
      old.routineName = 'Bench Day';
      await repo.editCompletedSession({ ...old, routineName: '  Bench Day  ' });
      assert.deepEqual(await repo.listCompletedSessions(), [old]);
      old.entries[0].note = '';
      old.routineName = null;
      await repo.editCompletedSession({ ...old, routineName: '   ' });
      delete old.entries[0].note;
      assert.deepEqual(await repo.listCompletedSessions(), [old]);
      await repo.deleteCompletedSession(old.id);
      await assert.rejects(repo.updateSet(id, { reps: 8 }));
      assert.deepEqual(await repo.listCompletedSessions(), []);
      assert.deepEqual(await repo.getActiveSession(), active);
    });

    test('Routine order and targets survive edits, deletion and atomic Session launch', async (context) => {
      const repo = createRepository(context);
      assert.deepEqual(await repo.listRoutines(), []);
      const r = await repo.saveRoutine({
        id: '',
        name: 'Upper',
        items: [
          { ...benchPress, target: 4 },
          { ...squat, target: 2 },
        ],
      });
      r.items.reverse();
      assert.equal((await repo.listRoutines())[0].items[0].target, 4);
      await repo.saveRoutine(r);
      assert.deepEqual(await repo.listRoutines(), [r]);
      await assert.rejects(
        repo.startActiveSession({ routine: { ...r, items: [] } })
      );
      assert.equal(await repo.getActiveSession(), null);
      const s = await repo.startActiveSession({ routine: r });
      await assert.rejects(repo.startActiveSession({ routine: r }));
      assert.equal(s.routineName, r.name);
      assert.deepEqual(
        s.entries.map((e) => e.sets.length),
        [2, 4]
      );
      await repo.deleteRoutine(r.id);
      assert.deepEqual(await repo.listRoutines(), []);
      assert.deepEqual(await repo.getActiveSession(), s);
    });

    test('Rest Timer persists, remembers base duration and clears on finish or discard', async (context) => {
      const repo = createRepository(context);
      for (const finish of [true, false]) {
        const session = await repo.startActiveSession(),
          entry = await repo.addExerciseEntry(session.id, benchPress);
        const timer = {
          entryId: entry.id,
          endTime: 192000,
          seconds: 90,
          notificationId: 'alert',
        };
        await repo.setRestTimer(timer, true);
        await repo.setRestTimer({ ...timer, seconds: 105 });
        await assert.rejects(repo.setRestTimer({ ...timer, seconds: 0 }));
        assert.deepEqual(await repo.getRestTimer(), { ...timer, seconds: 105 });
        await repo.updateSet(entry.sets[0].id, {
          weight: 50,
          reps: 5,
          completed: true,
        });
        if (finish) await repo.finishActiveSession(session.id);
        else await repo.discardActiveSession(session.id);
        assert.equal(await repo.getRestTimer(), null);
        assert.deepEqual(await repo.restDurations(), {
          [benchPress.exerciseId]: 90,
        });
      }
    });

    test('clears one or all remembered durations without disturbing the active timer', async (context) => {
      const repo = createRepository(context);
      const session = await repo.startActiveSession();
      const bench = await repo.addExerciseEntry(session.id, benchPress);
      const legs = await repo.addExerciseEntry(session.id, squat);
      const timer = { entryId: legs.id, seconds: 90, endTime: 192000, notificationId: 'alert' };
      await repo.setRestTimer({ ...timer, entryId: bench.id, seconds: 60 }, true);
      await repo.setRestTimer(timer, true);
      assert.deepEqual(await repo.restDurations(), {
        [benchPress.exerciseId]: 60, [squat.exerciseId]: 90,
      });
      await repo.clearRestDuration(benchPress.exerciseId);
      await repo.clearRestDuration(benchPress.exerciseId);
      assert.deepEqual(await repo.restDurations(), { [squat.exerciseId]: 90 });
      await repo.clearAllRestDurations();
      assert.deepEqual(await repo.restDurations(), {});
      assert.deepEqual((await repo.exportBackup()).restDurations, {});
      assert.deepEqual(await repo.getRestTimer(), timer);
    });

    test('completed sessions sort by instant then descending ID across offsets', async (context) => {
      const repo = createRepository(context);
      const backup = await repo.exportBackup();
      const { sessions } = await repo.importCsv(
        'Date,Exercise Name,Weight,Reps\n2026-11-27,Bench Press,80,5\n2026-11-28,Bench Press,90,5\n2026-11-29,Bench Press,100,5',
        false
      );
      const times = ['2026-12-01T10:00:00+08:00', startedAt, '2026-12-01T03:00:00-05:00'];
      const restored = sessions.map((s, i) => ({ ...s, completedAt: times[i] }));
      await repo.restoreBackup({ ...backup, sessions: restored });
      assert.deepEqual(await repo.listCompletedSessions(), restored.reverse());
    });

    test('initializes default settings and persists partial updates', async (context) => {
      const repository = createRepository(context);
      await repository.init();
      assert.deepEqual(await repository.getSettings(), defaultSettings);

      const unitAndSound = {
        preferredUnit: 'lbs',
        soundEnabled: false,
        showSetDeleteButton: true,
      } as const;
      const first = { ...defaultSettings, ...unitAndSound };
      assert.deepEqual(await repository.updateSettings(unitAndSound), first);
      assert.deepEqual(await repository.getSettings(), first);

      const preferences = {
        defaultRestSeconds: 75,
        hapticsEnabled: false,
        keepScreenAwake: true,
        autoStartRestMode: 'working_only',
        measurementUnit: 'in',
        lastBackupAt: startedAt,
        availablePlates: { kg: [20, 10, 5, 2.5, 1.25], lbs: [45, 25, 10, 5] },
      } as const;
      const second = {
        ...first,
        ...preferences,
        availablePlates: {
          kg: [...preferences.availablePlates.kg],
          lbs: [...preferences.availablePlates.lbs],
        },
      };
      assert.deepEqual(
        await repository.updateSettings({
          ...preferences,
          availablePlates: {
            kg: [...preferences.availablePlates.kg],
            lbs: [...preferences.availablePlates.lbs],
          },
        }),
        second
      );
      assert.deepEqual(await repository.getSettings(), second);
      const backup = await repository.exportBackup();
      assert.deepEqual(backup.settings, second);
      await repository.updateSettings(defaultSettings);
      assert.deepEqual(await repository.getSettings(), defaultSettings);
      await repository.restoreBackup(JSON.parse(JSON.stringify(backup)));
      assert.deepEqual(await repository.getSettings(), second);
      await repository.updateSettings({ preferredUnit: 'kg', autoStartRestMode: 'manual' });
      assert.deepEqual(await repository.getSettings(), {
        ...second, preferredUnit: 'kg', autoStartRestMode: 'manual',
      });
    });

    test('rejects invalid settings without persisting any part of the patch', async (context) => {
      const repository = createRepository(context);
      await repository.init();
      await assert.rejects(
        repository.updateSettings({
          preferredUnit: 'stone' as WeightUnit,
          soundEnabled: false,
        }),
        /invalid weight unit/i
      );
      assert.deepEqual(await repository.getSettings(), defaultSettings);

      for (const defaultRestSeconds of [0, -1]) {
        await assert.rejects(
          repository.updateSettings({
            defaultRestSeconds,
            hapticsEnabled: false,
          }),
          /rest duration must be a positive integer/i
        );
        assert.deepEqual(await repository.getSettings(), defaultSettings);
      }

      await assert.rejects(
        repository.updateSettings({
          availablePlates: { kg: [99], lbs: [45] },
          soundEnabled: false,
        }),
        /invalid kg plate/i
      );
      assert.deepEqual(await repository.getSettings(), defaultSettings);
    });

    test('creates, reads, updates, archives and restores a custom exercise', async (context) => {
      const repository = createRepository(context);
      await repository.init();
      assert.deepEqual(await repository.listCustomExercises(), []);

      const created = await repository.createCustomExercise(customInput);
      const { id } = created;
      assert.ok(id.trim());
      assert.deepEqual(created, {
        ...customInput,
        id,
        isCustom: true,
        archivedAt: null,
      });
      assert.deepEqual(await repository.getCustomExercise(id), created);
      assert.deepEqual(await repository.listCustomExercises(), [created]);

      const updated = { ...created, ...updatedInput };
      assert.deepEqual(
        await repository.updateCustomExercise(id, updatedInput),
        updated
      );
      assert.deepEqual(await repository.getCustomExercise(id), updated);
      assert.deepEqual(await repository.listCustomExercises(), [updated]);

      const other = await repository.createCustomExercise(customInput);
      assert.notEqual(other.id, id);
      const archiveTime = Date.UTC(2026, 11, 1);
      context.mock.timers.enable({ apis: ['Date'], now: archiveTime });
      const archived = await repository.archiveCustomExercise(id);
      assert.deepEqual(archived, {
        ...updated,
        archivedAt: new Date(archiveTime).toISOString(),
      });
      assert.deepEqual(await repository.listCustomExercises(), [other]);
      const all = await repository.listCustomExercises({
        includeArchived: true,
      });
      assert.equal(all.length, 2);
      assert.deepEqual(new Set(all), new Set([other, archived]));
      assert.deepEqual(await repository.getCustomExercise(id), archived);

      context.mock.timers.setTime(archiveTime + 1000);
      assert.deepEqual(await repository.archiveCustomExercise(id), archived);
      assert.deepEqual(await repository.getCustomExercise(id), archived);
      assert.deepEqual(await repository.listCustomExercises(), [other]);
      assert.deepEqual(await repository.restoreCustomExercise(id), updated);
      assert.deepEqual(await repository.getCustomExercise(id), updated);
      assert.deepEqual(new Set(await repository.listCustomExercises()), new Set([other, updated]));
    });

    test('rejects updates, archives and restores of missing exercises', async (context) => {
      const repository = createRepository(context);
      await repository.init();
      const missingId = 'custom-missing';
      assert.equal(await repository.getCustomExercise(missingId), null);
      await assert.rejects(
        repository.updateCustomExercise(missingId, updatedInput),
        /not found.*custom-missing/i
      );
      await assert.rejects(
        repository.archiveCustomExercise(missingId),
        /not found.*custom-missing/i
      );
      await assert.rejects(
        repository.restoreCustomExercise(missingId),
        /not found.*custom-missing/i
      );
      assert.deepEqual(
        await repository.listCustomExercises({ includeArchived: true }),
        []
      );
    });

    test('deletes and restores built-in exercises idempotently and rejects unknown IDs', async (context) => {
      const repository = createRepository(context);
      await repository.init();
      assert.deepEqual(await repository.listDeletedBuiltinExerciseIds(), []);

      await repository.deleteBuiltinExercise('flat-barbell-bench-press');
      await repository.deleteBuiltinExercise('flat-barbell-bench-press');
      await repository.deleteBuiltinExercise('pull-ups');
      assert.deepEqual(
        (await repository.listDeletedBuiltinExerciseIds()).sort(),
        ['flat-barbell-bench-press', 'pull-ups']
      );

      await repository.restoreBuiltinExercise(' flat-barbell-bench-press ');
      await repository.restoreBuiltinExercise('flat-barbell-bench-press');
      assert.deepEqual(await repository.listDeletedBuiltinExerciseIds(), ['pull-ups']);
      for (const badId of ['', '   ', 'not-a-builtin']) {
        await assert.rejects(
          repository.deleteBuiltinExercise(badId),
          /built-in exercise not found/i
        );
        await assert.rejects(
          repository.restoreBuiltinExercise(badId),
          /built-in exercise not found/i
        );
      }
    });

    test('toggles built-in and custom favorites independently and rejects blank IDs', async (context) => {
      const repository = createRepository(context);
      await repository.init();
      const builtInId = 'flat-barbell-bench-press';
      const { id: customId } =
        await repository.createCustomExercise(customInput);
      assert.deepEqual(await repository.getFavoriteExerciseIds(), []);

      assert.equal(await repository.toggleFavoriteExercise(builtInId), true);
      assert.deepEqual(await repository.getFavoriteExerciseIds(), [builtInId]);
      assert.equal(await repository.toggleFavoriteExercise(customId), true);
      assert.deepEqual(
        (await repository.getFavoriteExerciseIds()).sort(),
        [builtInId, customId].sort()
      );

      for (const blankId of ['', ' \t ']) {
        await assert.rejects(
          repository.toggleFavoriteExercise(blankId),
          /exercise ID is required/i
        );
      }
      assert.deepEqual(
        (await repository.getFavoriteExerciseIds()).sort(),
        [builtInId, customId].sort()
      );

      assert.equal(await repository.toggleFavoriteExercise(builtInId), false);
      assert.deepEqual(await repository.getFavoriteExerciseIds(), [customId]);
      assert.equal(await repository.toggleFavoriteExercise(customId), false);
      assert.deepEqual(await repository.getFavoriteExerciseIds(), []);
    });

    test('handles concurrent init, settings patches, and favorite toggles without losing writes', async (context) => {
      const repository = createRepository(context);
      const [, initialSettings] = await Promise.all([
        repository.init(),
        repository.getSettings(),
      ]);
      assert.deepEqual(initialSettings, defaultSettings);

      await Promise.all([
        repository.updateSettings({ soundEnabled: false }),
        repository.updateSettings({ hapticsEnabled: false }),
      ]);
      assert.deepEqual(await repository.getSettings(), {
        ...defaultSettings,
        soundEnabled: false,
        hapticsEnabled: false,
      });

      const [firstFav, secondFav] = await Promise.all([
        repository.toggleFavoriteExercise('flat-barbell-bench-press'),
        repository.toggleFavoriteExercise('barbell-squat'),
      ]);
      assert.equal(firstFav, true);
      assert.equal(secondFav, true);
      assert.deepEqual((await repository.getFavoriteExerciseIds()).sort(), [
        'barbell-squat',
        'flat-barbell-bench-press',
      ]);
    });

    test('starts and resumes one Active Session even when two starts are requested together', async (context) => {
      const repository = createRepository(context);
      assert.equal(await repository.getActiveSession(), null);
      const [active] = await Promise.all([
        repository.startActiveSession({ startedAt, routineName: 'Leg day' }),
        assert.rejects(
          repository.startActiveSession(),
          /active session is already in progress/i
        ),
      ]);
      assert.ok(active.id.trim());
      assert.deepEqual(active, {
        id: active.id,
        status: 'in_progress',
        startedAt,
        completedAt: null,
        durationSeconds: null,
        note: '',
        routineName: 'Leg day',
        entries: [],
      });
      assert.deepEqual(await repository.getActiveSession(), active);
      assert.deepEqual(await repository.listCompletedSessions(), []);
    });

    test('adds Exercise Entries with preferred or explicit units, reorders them, and compacts after removal', async (context) => {
      const repository = createRepository(context);
      const active = await repository.startActiveSession({ startedAt });
      await repository.updateSettings({ preferredUnit: 'lbs' });
      const bench = await repository.addExerciseEntry(active.id, {
        ...benchPress,
        initialSetCount: 2,
        defaultWeight: 62.5,
      });
      const legs = await repository.addExerciseEntry(active.id, {
        ...squat,
        unit: 'kg',
        initialSetCount: 0,
      });
      const anotherBench = await repository.addExerciseEntry(
        active.id,
        benchPress
      );

      assert.deepEqual(bench, {
        ...benchPress,
        id: bench.id,
        sessionId: active.id,
        unit: 'lbs',
        entryOrder: 0,
        sets: bench.sets.map(({ id }, index) => ({
          id,
          exerciseEntryId: bench.id,
          setOrder: index + 1,
          weight: 62.5,
          reps: null,
          category: 'working',
          completed: false,
        })),
      });
      assert.equal(bench.sets.length, 2);
      assert.deepEqual(legs, {
        ...squat,
        id: legs.id,
        sessionId: active.id,
        unit: 'kg',
        entryOrder: 1,
        sets: [],
      });
      assert.equal(anotherBench.sets.length, 1);
      assert.deepEqual(await repository.getActiveSession(), {
        ...active,
        entries: [bench, legs, anotherBench],
      });

      const reordered = {
        ...active,
        entries: [
          { ...anotherBench, entryOrder: 0 },
          { ...bench, entryOrder: 1 },
          { ...legs, entryOrder: 2 },
        ],
      };
      assert.deepEqual(
        await repository.reorderExerciseEntries(active.id, [
          anotherBench.id,
          bench.id,
          legs.id,
        ]),
        reordered
      );
      assert.deepEqual(await repository.getActiveSession(), reordered);
      for (const invalidOrder of [
        [bench.id, legs.id],
        [bench.id, legs.id, anotherBench.id, bench.id],
        [bench.id, bench.id, legs.id],
        [bench.id, legs.id, 'missing-entry'],
      ]) {
        await assert.rejects(
          repository.reorderExerciseEntries(active.id, invalidOrder),
          /must match all exercise entries/i
        );
        assert.deepEqual(await repository.getActiveSession(), reordered);
      }

      await repository.removeExerciseEntry(bench.id);
      assert.deepEqual(await repository.getActiveSession(), {
        ...active,
        entries: [reordered.entries[0], { ...legs, entryOrder: 1 }],
      });
    });

    test('unit switches convert completed and draft weights and preserve zero and null', async (context) => {
      const repository = createRepository(context);
      const active = await repository.startActiveSession({ startedAt });
      const entry = await repository.addExerciseEntry(active.id, {
        ...benchPress,
        unit: 'kg',
        initialSetCount: 4,
      });
      const first = await repository.updateSet(entry.sets[0].id, {
        weight: 100,
        reps: 8,
        completed: true,
      });
      const second = await repository.updateSet(entry.sets[1].id, {
        weight: 0,
      });
      const draft = await repository.updateSet(entry.sets[2].id, { weight: 50 });

      for (const unit of ['lbs', 'lbs', 'kg'] as const) {
        const expected = {
          ...entry,
          unit,
          sets: [
            { ...first, weight: unit === 'lbs' ? 220.5 : 100 },
            second,
            { ...draft, weight: unit === 'lbs' ? 110.2 : 50 },
            entry.sets[3],
          ],
        };
        assert.deepEqual(
          await repository.updateExerciseEntryUnit(entry.id, unit),
          expected
        );
        assert.deepEqual(await repository.getActiveSession(), {
          ...active,
          entries: [expected],
        });
      }

      const secondEntry = await repository.addExerciseEntry(active.id, {
        ...squat,
        unit: 'kg',
        initialSetCount: 2,
      });
      await repository.updateSet(secondEntry.sets[0].id, {
        weight: 60,
        reps: 5,
        completed: true,
      });
      await repository.updateSet(secondEntry.sets[1].id, {
        weight: Number.MAX_VALUE,
      });
      const beforeOverflow = await repository.getActiveSession();
      await assert.rejects(
        repository.updateSettings({ preferredUnit: 'lbs' }),
        /finite/i
      );
      assert.equal((await repository.getSettings()).preferredUnit, 'kg');
      assert.deepEqual(await repository.getActiveSession(), beforeOverflow);

      await repository.deleteSet(secondEntry.sets[1].id);
      await repository.updateSettings({ preferredUnit: 'lbs' });
      const converted = await repository.getActiveSession();
      assert.equal((await repository.getSettings()).preferredUnit, 'lbs');
      assert.deepEqual(
        converted?.entries.map((e) => [e.unit, e.sets[0].weight]),
        [
          ['lbs', 220.5],
          ['lbs', 132.3],
        ]
      );
    });

    test('commits each Set edit and Exercise Entry note immediately and compacts Set order after deletion', async (context) => {
      const repository = createRepository(context);
      const active = await repository.startActiveSession({ startedAt });
      const entry = await repository.addExerciseEntry(active.id, benchPress);
      const placeholder = entry.sets[0];
      const added = await repository.addSet(entry.id, {
        weight: 62.5,
        category: 'warmup',
      });
      let edited: SessionSet = {
        id: added.id,
        exerciseEntryId: entry.id,
        setOrder: 2,
        weight: 62.5,
        reps: null,
        category: 'warmup',
        completed: false,
      };
      assert.deepEqual(added, edited);
      const assertSavedSets = async () => {
        assert.deepEqual(await repository.getActiveSession(), {
          ...active,
          entries: [{ ...entry, sets: [placeholder, edited] }],
        });
      };
      await assertSavedSets();

      for (const [setId, patch] of [
        [placeholder.id, { reps: 8, completed: true }],
        [added.id, { completed: true }],
      ] as const) {
        await assert.rejects(
          repository.updateSet(setId, patch),
          /valid weight and reps/i
        );
        await assertSavedSets();
      }

      for (const patch of [
        { weight: 0 },
        { reps: 8 },
        { category: 'working' },
        { category: 'warmup' },
        { category: 'failure' },
        { category: 'dropset' },
        { completed: true },
        { completed: false },
      ] as const) {
        edited = { ...edited, ...patch };
        assert.deepEqual(await repository.updateSet(added.id, patch), edited);
        await assertSavedSets();
      }

      await repository.deleteSet(placeholder.id);
      const compacted = {
        ...active,
        entries: [{ ...entry, sets: [{ ...edited, setOrder: 1 }] }],
      };
      assert.deepEqual(await repository.getActiveSession(), compacted);
      const note = 'Keep the same tempo.\nPause at the bottom.';
      await repository.updateExerciseEntryNote(entry.id, note);
      assert.deepEqual(await repository.getActiveSession(), {
        ...active,
        entries: [{ ...entry, note, sets: [{ ...edited, setOrder: 1 }] }],
      });
      await repository.updateExerciseEntryNote(entry.id, '');
      assert.deepEqual(await repository.getActiveSession(), compacted);
      await assert.rejects(
        repository.updateExerciseEntryNote('missing-entry', 'x'),
        /exercise entry not found/i
      );
    });

    test('persists Exercise notes across new Sessions and Routine launches without overwriting history', async (context) => {
      const repository = createRepository(context);
      const s1 = await repository.startActiveSession({ startedAt });
      const e1 = await repository.addExerciseEntry(s1.id, benchPress);
      await repository.updateExerciseEntryNote(e1.id, 'Pin 4, paused reps');
      await repository.updateSet(e1.sets[0].id, {
        weight: 80,
        reps: 8,
        completed: true,
      });
      await repository.finishActiveSession(s1.id);

      const s2 = await repository.startActiveSession({ startedAt });
      const e2 = await repository.addExerciseEntry(s2.id, benchPress);
      assert.equal(e2.note, 'Pin 4, paused reps');
      await repository.updateExerciseEntryNote(e2.id, 'Pin 5, wider grip');
      await repository.discardActiveSession(s2.id);

      const routine = await repository.saveRoutine({
        id: '',
        name: 'Push',
        items: [
          { ...benchPress, target: 3 },
          { ...squat, target: 2 },
        ],
      });
      const s3 = await repository.startActiveSession({ routine, startedAt });
      assert.equal(s3.entries[0].note, 'Pin 5, wider grip');
      assert.equal(s3.entries[1].note, undefined);

      await repository.updateExerciseEntryNote(s3.entries[0].id, '');
      await repository.discardActiveSession(s3.id);

      const s4 = await repository.startActiveSession({ startedAt });
      const e4 = await repository.addExerciseEntry(s4.id, benchPress);
      assert.equal(e4.note, undefined);

      const [completed] = await repository.listCompletedSessions();
      assert.equal(completed.entries[0].note, 'Pin 4, paused reps');
    });

    test('finishes only after a Set is completed and saves the compacted Session to history', async (context) => {
      const repository = createRepository(context);
      const active = await repository.startActiveSession({
        startedAt,
        routineName: 'Strength',
      });
      const empty = await repository.addExerciseEntry(active.id, {
        ...squat,
        initialSetCount: 0,
      });
      const bench = await repository.addExerciseEntry(active.id, {
        ...benchPress,
        initialSetCount: 3,
      });
      const placeholdersOnly = await repository.addExerciseEntry(
        active.id,
        squat
      );
      const legs = await repository.addExerciseEntry(active.id, {
        ...squat,
        initialSetCount: 2,
      });
      const note = 'Pin 4, paused reps';
      await repository.updateExerciseEntryNote(bench.id, note);
      const benchWithNote = { ...bench, note };
      const completedAt = '2026-12-01T08:01:05.900Z';

      await assert.rejects(
        repository.finishActiveSession(active.id, completedAt),
        /complete at least one set/i
      );
      assert.deepEqual(await repository.getActiveSession(), {
        ...active,
        entries: [empty, benchWithNote, placeholdersOnly, legs],
      });
      assert.deepEqual(await repository.listCompletedSessions(), []);

      const first = await repository.updateSet(bench.sets[0].id, {
        weight: 40,
        reps: 12,
        category: 'warmup',
        completed: true,
      });
      const last = await repository.updateSet(bench.sets[2].id, {
        weight: 62.5,
        reps: 8,
        completed: true,
      });
      const squatSet = await repository.updateSet(legs.sets[1].id, {
        weight: 0,
        reps: 10,
        completed: true,
      });
      const expected = {
        ...active,
        status: 'completed',
        completedAt,
        durationSeconds: 65,
        entries: [
          {
            ...benchWithNote,
            entryOrder: 0,
            sets: [first, { ...last, setOrder: 2 }],
          },
          { ...legs, entryOrder: 1, sets: [{ ...squatSet, setOrder: 1 }] },
        ],
      };
      assert.deepEqual(
        await repository.finishActiveSession(active.id, completedAt),
        expected
      );
      assert.equal(await repository.getActiveSession(), null);
      assert.deepEqual(await repository.listCompletedSessions(), [expected]);
      await assert.rejects(
        repository.discardActiveSession(active.id),
        /only an in-progress active session/i
      );
      assert.deepEqual(await repository.listCompletedSessions(), [expected]);

      const fresh = await repository.startActiveSession({
        startedAt: completedAt,
      });
      assert.notEqual(fresh.id, active.id);
      assert.deepEqual(fresh.entries, []);
      assert.deepEqual(await repository.getActiveSession(), fresh);
      assert.deepEqual(await repository.listCompletedSessions(), [expected]);
    });

    test('discards an Active Session with committed Sets and frees the slot for a fresh Session', async (context) => {
      const repository = createRepository(context);
      const active = await repository.startActiveSession({ startedAt });
      const entry = await repository.addExerciseEntry(active.id, benchPress);
      await repository.updateSet(entry.sets[0].id, {
        weight: 62.5,
        reps: 8,
        completed: true,
      });

      await repository.discardActiveSession(active.id);
      assert.equal(await repository.getActiveSession(), null);
      assert.deepEqual(await repository.listCompletedSessions(), []);
      await assert.rejects(
        repository.discardActiveSession(active.id),
        /session not found/i
      );
      const fresh = await repository.startActiveSession({ startedAt });
      assert.notEqual(fresh.id, active.id);
      assert.deepEqual(fresh.entries, []);
      assert.deepEqual(await repository.getActiveSession(), fresh);
    });
    test('rejects invalid session timestamps and blank or cross-session duplicate IDs on edit', async (context) => {
      const repo = createRepository(context);
      await assert.rejects(
        repo.startActiveSession({ startedAt: 'not-a-date' }),
        /Invalid Session start timestamp/
      );
      const first = await repo.startActiveSession({ startedAt });
      const firstEntry = await repo.addExerciseEntry(first.id, benchPress);
      await repo.updateSet(firstEntry.sets[0].id, {
        weight: 60,
        reps: 8,
        completed: true,
      });
      await assert.rejects(
        repo.finishActiveSession(first.id, '2026-12-01'),
        /Invalid Session completion timestamp/
      );
      const completedFirst = await repo.finishActiveSession(
        first.id,
        '2026-12-01T08:30:00.000Z'
      );

      const second = await repo.startActiveSession({
        startedAt: '2026-12-02T08:00:00.000Z',
      });
      const secondEntry = await repo.addExerciseEntry(second.id, benchPress);
      await repo.updateSet(secondEntry.sets[0].id, {
        weight: 65,
        reps: 8,
        completed: true,
      });
      const completedSecond = await repo.finishActiveSession(
        second.id,
        '2026-12-02T08:30:00.000Z'
      );

      await assert.rejects(
        repo.editCompletedSession({
          ...completedSecond,
          entries: [{ ...completedSecond.entries[0], id: '   ' }],
        }),
        /Duplicate or missing Exercise Entry ID/
      );
      await assert.rejects(
        repo.editCompletedSession({
          ...completedSecond,
          entries: [
            {
              ...completedSecond.entries[0],
              id: completedFirst.entries[0].id,
            },
          ],
        }),
        /Duplicate or missing Exercise Entry ID/
      );
      await assert.rejects(
        repo.editCompletedSession({
          ...completedSecond,
          entries: [
            {
              ...completedSecond.entries[0],
              sets: [
                {
                  ...completedSecond.entries[0].sets[0],
                  id: completedFirst.entries[0].sets[0].id,
                },
              ],
            },
          ],
        }),
        /Duplicate or missing Set ID/
      );
      assert.equal((await repo.exportBackup()).sessions.length, 2);
    });

    test('replaceExerciseEntry swaps an active entry in-place, loads persistent note, and clears its rest timer', async (context) => {
      const repo = createRepository(context);
      const active = await repo.startActiveSession({ startedAt });
      const first = await repo.addExerciseEntry(active.id, {
        ...benchPress,
        initialSetCount: 3,
      });
      const second = await repo.addExerciseEntry(active.id, squat);

      // Save persistent note for bench press and for the replacement exercise
      await repo.updateExerciseEntryNote(first.id, 'Bench cue');
      const tempDb = await repo.addExerciseEntry(active.id, {
        exerciseId: 'dumbbell-flat-bench-press',
        exerciseName: 'Dumbbell Flat Bench Press',
      });
      await repo.updateExerciseEntryNote(tempDb.id, 'DB bench cue');
      await repo.removeExerciseEntry(tempDb.id);

      await repo.updateSet(first.sets[0].id, {
        weight: 80,
        reps: 8,
        completed: true,
      });
      await repo.setRestTimer({
        entryId: first.id,
        seconds: 90,
        endTime: Date.now() + 90_000,
        notificationId: null,
      });

      const swapped = await repo.replaceExerciseEntry(first.id, {
        exerciseId: 'dumbbell-flat-bench-press',
        exerciseName: 'Dumbbell Flat Bench Press',
      });
      assert.equal(swapped.id, first.id);
      assert.equal(swapped.entryOrder, 0);
      assert.equal(swapped.exerciseId, 'dumbbell-flat-bench-press');
      assert.equal(swapped.exerciseName, 'Dumbbell Flat Bench Press');
      assert.equal(swapped.note, 'DB bench cue');
      assert.equal(swapped.sets.length, 3);
      assert.ok(swapped.sets.every((s) => s.weight === null && s.reps === null && !s.completed && s.category === 'working'));
      assert.equal(
        swapped.sets.some((s) => first.sets.some((old) => old.id === s.id)),
        false
      );
      assert.equal(await repo.getRestTimer(), null);

      const reloaded = await repo.getActiveSession();
      assert.deepEqual(
        reloaded?.entries.map((e) => e.exerciseId),
        ['dumbbell-flat-bench-press', second.exerciseId]
      );

      // Original exercise's persistent note remains untouched
      const readded = await repo.addExerciseEntry(active.id, benchPress);
      assert.equal(readded.note, 'Bench cue');

      await assert.rejects(
        repo.replaceExerciseEntry(first.id, { exerciseId: ' ', exerciseName: 'X' }),
        /required/i
      );

      // Swapping after generated warmups should keep only the working set count (not turn warmups into working sets)
      const withWarmups = await repo.prependWarmupSets(first.id, [
        { weight: 40, reps: 10 },
        { weight: 60, reps: 6 },
        { weight: 80, reps: 3 },
      ]);
      assert.equal(withWarmups.sets.length, 6);
      const swappedAfterWarmups = await repo.replaceExerciseEntry(first.id, {
        exerciseId: 'incline-dumbbell-press',
        exerciseName: 'Incline Dumbbell Press',
      });
      assert.equal(swappedAfterWarmups.sets.length, 3);
      assert.ok(swappedAfterWarmups.sets.every((s) => s.category === 'working'));
    });

    test('prependWarmupSets inserts warmups at top, shifts working sets, and optionally replaces uncompleted warmups', async (context) => {
      const repo = createRepository(context);
      const active = await repo.startActiveSession({ startedAt });
      const entry = await repo.addExerciseEntry(active.id, {
        ...benchPress,
        initialSetCount: 2,
      });
      const working1 = await repo.updateSet(entry.sets[0].id, {
        weight: 100,
        reps: 8,
      });

      const withWarmups = await repo.prependWarmupSets(entry.id, [
        { weight: 40, reps: 10 },
        { weight: 70, reps: 4 },
      ]);
      assert.equal(withWarmups.sets.length, 4);
      assert.deepEqual(
        withWarmups.sets.map((s) => ({
          order: s.setOrder,
          weight: s.weight,
          reps: s.reps,
          cat: s.category,
        })),
        [
          { order: 1, weight: 40, reps: 10, cat: 'warmup' },
          { order: 2, weight: 70, reps: 4, cat: 'warmup' },
          { order: 3, weight: working1.weight, reps: working1.reps, cat: 'working' },
          { order: 4, weight: null, reps: null, cat: 'working' },
        ]
      );

      // Complete the first warmup, then regenerate with replaceExistingWarmups: true
      await repo.updateSet(withWarmups.sets[0].id, { completed: true });
      const replaced = await repo.prependWarmupSets(
        entry.id,
        [{ weight: 60, reps: 5 }],
        { replaceExistingWarmups: true }
      );
      // Completed warmup (40) stays, uncompleted warmup (70) was replaced
      assert.equal(replaced.sets.length, 4);
      assert.deepEqual(
        replaced.sets.map((s) => ({
          order: s.setOrder,
          weight: s.weight,
          cat: s.category,
          completed: s.completed,
        })),
        [
          { order: 1, weight: 60, cat: 'warmup', completed: false },
          { order: 2, weight: 40, cat: 'warmup', completed: true },
          { order: 3, weight: 100, cat: 'working', completed: false },
          { order: 4, weight: null, cat: 'working', completed: false },
        ]
      );

      await assert.rejects(
        repo.prependWarmupSets(entry.id, []),
        /at least one warmup/i
      );
    });
  });
}

repositoryContract(
  'SQLite repository contract',
  (context) => sqliteFixture(context).repository
);
repositoryContract('Memory repository contract', () =>
  createMemoryRepository()
);
repositoryContract('Web storage repository contract', () => {
  let snapshot: WebSnapshot | null = null;
  return createWebStorageRepository({
    async load() {
      return snapshot ? structuredClone(snapshot) : null;
    },
    async save(next) {
      snapshot = structuredClone(next);
    },
  });
});

test('simulated backup includes dated body measurements for comparison', async () => {
  const repo = createMemoryRepository();
  await repo.restoreBackup(createSimulatedBackup(defaultSettings, new Date(startedAt)));
  const entries = await repo.listBodyMeasurements();
  assert.ok(entries.length >= 3);
  assert.deepEqual((await repo.exportBackup()).bodyMeasurements, entries);
});

describe('SQLite database constraints and migrations', () => {
  test('restoring a custom exercise records the restore time', async (context) => {
    const { executor, repository } = sqliteFixture(context);
    const { id } = await repository.createCustomExercise(customInput);
    await repository.archiveCustomExercise(id);
    context.mock.timers.enable({ apis: ['Date'], now: Date.parse(startedAt) });
    await repository.restoreCustomExercise(id);
    const row = await executor.getFirst<{ updated_at: string }>(
      'SELECT updated_at FROM custom_exercises WHERE id = ?', [id]
    );
    assert.equal(row?.updated_at, startedAt);
  });

  test('history and backup preserve entry and set order across 500-ID batches', async (context) => {
    const { executor, repository } = sqliteFixture(context);
    const rows = [
      'Date,Session ID,Duration (Seconds),Exercise ID,Exercise Name,Set Order,Weight,Unit,Reps,Category,Notes',
    ];
    for (let i = 0; i < 501; i++) {
      const when = new Date(Date.parse(startedAt) - i * 1000).toISOString();
      const count = i === 0 ? 600 : 1;
      for (let j = 0; j < count; j++) {
        rows.push(
          `${when},s-${i},60,${benchPress.exerciseId},${benchPress.exerciseName},1,60,kg,8,working,`,
          `${when},s-${i},60,${benchPress.exerciseId},${benchPress.exerciseName},2,70,kg,5,working,`
        );
      }
    }
    const plan = await repository.importCsv(rows.join('\n'), true);
    assert.equal(plan.sessions.length, 501);
    assert.equal(plan.sessions[0].entries.length, 600);
    const reads = context.mock.method(executor, 'getAll');
    assert.deepEqual(await repository.listCompletedSessions(), plan.sessions);
    for (const { arguments: [, ids] } of reads.mock.calls) {
      assert.ok(!ids || ids.length <= 500);
    }
    assert.deepEqual((await repository.exportBackup()).sessions, plan.sessions);
  });

  test('body measurement limits hold for direct SQLite writes', async (context) => {
    const { executor, repository } = sqliteFixture(context);
    await repository.init();
    for (const values of [[19, null], [401, null], [null, 1], [null, 71]]) {
      await assert.rejects(
        executor.run(
          'INSERT INTO body_measurements(id, measured_at, bodyweight_kg, body_fat_percent) VALUES(?,?,?,?)',
          ['invalid', startedAt, ...values]
        ),
        /CHECK constraint failed/i
      );
    }
  });

  test('upgrade keeps only previously referenced retired exercises', async (context) => {
    const { executor, repository } = sqliteFixture(context);
    for (const migration of MIGRATIONS.filter((m) => m.version <= 5))
      await migration.up(executor);
    await executor.exec(`
      CREATE TABLE schema_migrations(version INTEGER PRIMARY KEY, name TEXT, applied_at TEXT);
      INSERT INTO schema_migrations(version) VALUES(1),(2),(3),(4),(5);
      INSERT INTO favorite_exercises VALUES('dragon-flag', 'today'),('pull-ups', 'today');
      INSERT INTO rest_durations VALUES('dragon-flag', 60);
      INSERT INTO routines VALUES('test', 'Push');
      INSERT INTO routine_items VALUES('test', 0, 'svend-press', 'Svend Press', 2);
    `);
    await repository.init();
    const custom = await repository.listCustomExercises();
    assert.deepEqual(
      custom.map((e) => e.id),
      ['dragon-flag', 'svend-press']
    );
    assert.equal(custom[0].isBodyweight, true);
    assert.equal(
      (await repository.exportBackup()).restDurations['dragon-flag'],
      60
    );
  });

  test('migration 11 backfills measurement units once from the v10 weight preference', async (context) => {
    for (const preferredUnit of ['lbs', 'kg'] as const) {
      const { executor, repository } = sqliteFixture(context);
      await executor.exec('CREATE TABLE schema_migrations(version INTEGER PRIMARY KEY, name TEXT, applied_at TEXT)');
      for (const migration of MIGRATIONS.filter((m) => m.version <= 10)) {
        await migration.up(executor);
        await executor.run('INSERT INTO schema_migrations(version) VALUES(?)', [migration.version]);
      }
      await executor.run('UPDATE settings SET preferred_unit = ?, show_set_delete_button = 1', [preferredUnit]);
      assert.deepEqual(await repository.getSettings(), {
        ...defaultSettings, preferredUnit, showSetDeleteButton: true,
        measurementUnit: preferredUnit === 'lbs' ? 'in' : 'cm',
      });
      const changed = await repository.updateSettings({
        measurementUnit: preferredUnit === 'lbs' ? 'cm' : 'in',
      });
      assert.deepEqual(await createSqliteRepository(executor).getSettings(), changed);
    }
  });

  test('init enables foreign keys, records all migrations, and is idempotent', async (context) => {
    const { executor, repository } = sqliteFixture(context);
    await executor.exec('PRAGMA foreign_keys = OFF;');
    await repository.init();
    const pragma = await executor.getFirst<{ foreign_keys: number }>(
      'PRAGMA foreign_keys;'
    );
    assert.equal(pragma?.foreign_keys, 1);

    const versions =
      'SELECT version, name, applied_at FROM schema_migrations ORDER BY version;';
    const before = await executor.getAll<{ version: number }>(versions);
    assert.deepEqual(
      before.map(({ version }) => version),
      MIGRATIONS.map((m) => m.version)
    );
    const settings = await repository.updateSettings({
      defaultRestSeconds: 90,
    });
    const exercise = await repository.createCustomExercise(customInput);
    await repository.toggleFavoriteExercise(exercise.id);

    await repository.init();
    assert.deepEqual(await executor.getAll(versions), before);
    assert.deepEqual(await repository.getSettings(), settings);
    assert.deepEqual(await repository.getCustomExercise(exercise.id), exercise);
    assert.deepEqual(await repository.getFavoriteExerciseIds(), [exercise.id]);
  });

  test('the database rejects invalid settings updates that bypass repository validation', async (context) => {
    const { executor, repository } = sqliteFixture(context);
    await repository.init();
    for (const sql of [
      "UPDATE settings SET preferred_unit = 'stone' WHERE id = 1;",
      'UPDATE settings SET default_rest_seconds = 0 WHERE id = 1;',
      'UPDATE settings SET show_set_delete_button = 2 WHERE id = 1;',
      'UPDATE settings SET keep_screen_awake = 2 WHERE id = 1;',
      "UPDATE settings SET auto_start_rest_mode = 'never' WHERE id = 1;",
      "UPDATE settings SET measurement_unit = 'ft' WHERE id = 1;",
    ]) {
      await assert.rejects(executor.run(sql), /CHECK constraint failed/i);
    }
    assert.deepEqual(await repository.getSettings(), defaultSettings);
  });

  test('the database enforces the single Active Session index and requires reps on completed Sets', async (context) => {
    const { executor, repository } = sqliteFixture(context);
    const active = await repository.startActiveSession({ startedAt });
    const entry = await repository.addExerciseEntry(active.id, benchPress);
    assert.deepEqual(
      {
        ...(await executor.getFirst<{ unique: number; partial: number }>(
          "SELECT [unique], partial FROM pragma_index_list('sessions') WHERE name = 'idx_sessions_single_active';"
        )),
      },
      { unique: 1, partial: 1 }
    );
    await assert.rejects(
      executor.run(
        "INSERT INTO sessions (id, status, started_at) VALUES (?, 'in_progress', ?);",
        ['second-active', startedAt]
      ),
      /UNIQUE constraint failed: sessions\.status/i
    );
    await assert.rejects(
      executor.run(
        `INSERT INTO session_sets (id, exercise_entry_id, set_order, weight, reps, completed)
       VALUES (?, ?, 2, 0, NULL, 1);`,
        ['completed-without-reps', entry.id]
      ),
      /CHECK constraint failed/i
    );
    assert.deepEqual(await repository.getActiveSession(), {
      ...active,
      entries: [entry],
    });
  });

  test('discard cascades from sessions to exercise_entries and session_sets', async (context) => {
    const { executor, repository } = sqliteFixture(context);
    const active = await repository.startActiveSession({ startedAt });
    await repository.addExerciseEntry(active.id, {
      ...benchPress,
      initialSetCount: 2,
    });
    const countRows = () =>
      executor.getFirst<{
        sessions: number;
        entries: number;
        sets: number;
      }>(`SELECT
      (SELECT COUNT(*) FROM sessions) AS sessions,
      (SELECT COUNT(*) FROM exercise_entries) AS entries,
      (SELECT COUNT(*) FROM session_sets) AS sets;`);
    assert.deepEqual(
      { ...(await countRows()) },
      { sessions: 1, entries: 1, sets: 2 }
    );
    await repository.discardActiveSession(active.id);
    assert.deepEqual(
      { ...(await countRows()) },
      { sessions: 0, entries: 0, sets: 0 }
    );
  });

  test('finishing rolls back Set and Exercise Entry changes if the status update fails', async (context) => {
    const { executor, repository } = sqliteFixture(context);
    const active = await repository.startActiveSession({ startedAt });
    const empty = await repository.addExerciseEntry(active.id, {
      ...squat,
      initialSetCount: 0,
    });
    const entry = await repository.addExerciseEntry(active.id, {
      ...benchPress,
      initialSetCount: 2,
    });
    const completed = await repository.updateSet(entry.sets[1].id, {
      weight: 62.5,
      reps: 8,
      completed: true,
    });
    await executor.exec(`
      CREATE TRIGGER reject_session_completion BEFORE UPDATE OF status ON sessions
      WHEN NEW.status = 'completed'
      BEGIN SELECT RAISE(ABORT, 'Injected completion failure'); END;
    `);

    await assert.rejects(
      repository.finishActiveSession(active.id, '2026-12-01T08:01:05.000Z'),
      /injected completion failure/i
    );
    assert.deepEqual(await repository.getActiveSession(), {
      ...active,
      entries: [empty, { ...entry, sets: [entry.sets[0], completed] }],
    });
    assert.deepEqual(await repository.listCompletedSessions(), []);
  });

  test('a fresh repository on the same SQLite executor resumes committed Set edits', async (context) => {
    const { executor, repository } = sqliteFixture(context);
    const active = await repository.startActiveSession({
      startedAt,
      routineName: 'Strength',
    });
    const entry = await repository.addExerciseEntry(active.id, benchPress);
    const completed = await repository.updateSet(entry.sets[0].id, {
      weight: 0,
      reps: 12,
      category: 'failure',
      completed: true,
    });
    const draft = await repository.addSet(entry.id, {
      weight: 62.5,
      category: 'dropset',
    });
    const note = 'Resume here';
    await repository.updateExerciseEntryNote(entry.id, note);

    const fresh = createSqliteRepository(executor);
    assert.deepEqual(await fresh.getActiveSession(), {
      ...active,
      entries: [{ ...entry, note, sets: [completed, draft] }],
    });
    assert.deepEqual(await fresh.listCompletedSessions(), []);
  });

  test('reopening SQLite retains the Active Session, Sets and body measurements', async () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'muscle-lab-db-'));
    const dbPath = path.join(tempDir, 'muscle-lab.db');
    let firstExecutor: ReturnType<typeof createNodeSqliteExecutor> | null =
      null;
    let secondExecutor: ReturnType<typeof createNodeSqliteExecutor> | null =
      null;

    try {
      firstExecutor = createNodeSqliteExecutor(dbPath);
      const firstRepo = createSqliteRepository(firstExecutor);
      const saved = await firstRepo.saveBodyMeasurement(measurement);
      const active = await firstRepo.startActiveSession({
        startedAt,
        routineName: 'Reopen Test',
      });
      const entry = await firstRepo.addExerciseEntry(active.id, benchPress);
      const completed = await firstRepo.updateSet(entry.sets[0].id, {
        weight: 82.5,
        reps: 8,
        category: 'working',
        completed: true,
      });
      await firstRepo.updateExerciseEntryNote(entry.id, 'Persisted on disk');
      firstExecutor.close();
      firstExecutor = null;

      secondExecutor = createNodeSqliteExecutor(dbPath);
      const secondRepo = createSqliteRepository(secondExecutor);
      assert.deepEqual(await secondRepo.listBodyMeasurements(), [saved]);
      assert.deepEqual(await secondRepo.getActiveSession(), {
        ...active,
        entries: [{ ...entry, note: 'Persisted on disk', sets: [completed] }],
      });
    } finally {
      firstExecutor?.close();
      secondExecutor?.close();
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });

  test('discard and entry removal leave zero orphaned rows even when foreign_keys pragma is OFF', async (context) => {
    const { executor, repository } = sqliteFixture(context);
    await repository.init();
    await executor.exec('PRAGMA foreign_keys = OFF;');

    const active = await repository.startActiveSession({ startedAt });
    const entryA = await repository.addExerciseEntry(active.id, benchPress);
    await repository.addExerciseEntry(active.id, {
      exerciseId: 'pull-ups',
      exerciseName: 'Pull-Ups',
    });

    await repository.removeExerciseEntry(entryA.id);
    const setsForRemoved = await executor.getFirst<{ count: number }>(
      'SELECT COUNT(*) AS count FROM session_sets WHERE exercise_entry_id = ?;',
      [entryA.id]
    );
    assert.equal(setsForRemoved?.count, 0);

    await repository.discardActiveSession(active.id);
    const remainingEntries = await executor.getFirst<{ count: number }>(
      'SELECT COUNT(*) AS count FROM exercise_entries;'
    );
    const remainingSets = await executor.getFirst<{ count: number }>(
      'SELECT COUNT(*) AS count FROM session_sets;'
    );
    assert.equal(remainingEntries?.count, 0);
    assert.equal(remainingSets?.count, 0);
  });
});
