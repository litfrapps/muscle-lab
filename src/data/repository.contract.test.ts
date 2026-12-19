import assert from 'node:assert/strict';
import { describe, test, type TestContext } from 'node:test';
import type { AppSettings, CustomExerciseInput, WeightUnit } from '../domain/types.ts';
import { createMemoryRepository } from './memory-repository.ts';
import { createNodeSqliteExecutor } from './node-sqlite-executor.ts';
import { createSqliteRepository } from './sqlite-repository.ts';
import type { MuscleLabRepository } from './types.ts';

const defaultSettings: AppSettings = {
  preferredUnit: 'kg',
  defaultRestSeconds: 120,
  soundEnabled: true,
  hapticsEnabled: true,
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

function sqliteFixture(context: TestContext) {
  const executor = createNodeSqliteExecutor();
  context.after(() => executor.close());
  return { executor, repository: createSqliteRepository(executor) };
}

function repositoryContract(
  name: string,
  createRepository: (context: TestContext) => MuscleLabRepository,
) {
  describe(name, () => {
    test('initializes default settings and persists partial updates', async (context) => {
      const repository = createRepository(context);
      await repository.init();
      assert.deepEqual(await repository.getSettings(), defaultSettings);

      const unitAndSound = { preferredUnit: 'lbs', soundEnabled: false } as const;
      const first = { ...defaultSettings, ...unitAndSound };
      assert.deepEqual(await repository.updateSettings(unitAndSound), first);
      assert.deepEqual(await repository.getSettings(), first);

      const restAndHaptics = { defaultRestSeconds: 75, hapticsEnabled: false };
      const second = { ...first, ...restAndHaptics };
      assert.deepEqual(await repository.updateSettings(restAndHaptics), second);
      assert.deepEqual(await repository.getSettings(), second);
    });

    test('rejects invalid settings without persisting any part of the patch', async (context) => {
      const repository = createRepository(context);
      await repository.init();
      await assert.rejects(
        repository.updateSettings({ preferredUnit: 'stone' as WeightUnit, soundEnabled: false }),
        /invalid weight unit/i,
      );
      assert.deepEqual(await repository.getSettings(), defaultSettings);

      for (const defaultRestSeconds of [0, -1]) {
        await assert.rejects(
          repository.updateSettings({ defaultRestSeconds, hapticsEnabled: false }),
          /rest duration must be a positive integer/i,
        );
        assert.deepEqual(await repository.getSettings(), defaultSettings);
      }
    });

    test('creates, reads, updates, and archives a custom exercise', async (context) => {
      const repository = createRepository(context);
      await repository.init();
      assert.deepEqual(await repository.listCustomExercises(), []);

      const created = await repository.createCustomExercise(customInput);
      const { id } = created;
      assert.ok(id.trim());
      assert.deepEqual(created, { ...customInput, id, isCustom: true, archivedAt: null });
      assert.deepEqual(await repository.getCustomExercise(id), created);
      assert.deepEqual(await repository.listCustomExercises(), [created]);

      const updated = { ...created, ...updatedInput };
      assert.deepEqual(await repository.updateCustomExercise(id, updatedInput), updated);
      assert.deepEqual(await repository.getCustomExercise(id), updated);
      assert.deepEqual(await repository.listCustomExercises(), [updated]);

      const other = await repository.createCustomExercise(customInput);
      assert.notEqual(other.id, id);
      const archiveTime = Date.UTC(2026, 11, 1);
      context.mock.timers.enable({ apis: ['Date'], now: archiveTime });
      const archived = await repository.archiveCustomExercise(id);
      assert.deepEqual(archived, { ...updated, archivedAt: new Date(archiveTime).toISOString() });
      assert.deepEqual(await repository.listCustomExercises(), [other]);
      const all = await repository.listCustomExercises({ includeArchived: true });
      assert.equal(all.length, 2);
      assert.deepEqual(new Set(all), new Set([other, archived]));
      assert.deepEqual(await repository.getCustomExercise(id), archived);

      context.mock.timers.setTime(archiveTime + 1000);
      assert.deepEqual(await repository.archiveCustomExercise(id), archived);
      assert.deepEqual(await repository.getCustomExercise(id), archived);
      assert.deepEqual(await repository.listCustomExercises(), [other]);
    });

    test('rejects updates and archives of missing exercises', async (context) => {
      const repository = createRepository(context);
      await repository.init();
      const missingId = 'custom-missing';
      assert.equal(await repository.getCustomExercise(missingId), null);
      await assert.rejects(repository.updateCustomExercise(missingId, updatedInput), /not found.*custom-missing/i);
      await assert.rejects(repository.archiveCustomExercise(missingId), /not found.*custom-missing/i);
      assert.deepEqual(await repository.listCustomExercises({ includeArchived: true }), []);
    });

    test('toggles built-in and custom favorites independently and rejects blank IDs', async (context) => {
      const repository = createRepository(context);
      await repository.init();
      const builtInId = 'flat-barbell-bench-press';
      const { id: customId } = await repository.createCustomExercise(customInput);
      assert.deepEqual(await repository.getFavoriteExerciseIds(), []);

      assert.equal(await repository.toggleFavoriteExercise(builtInId), true);
      assert.deepEqual(await repository.getFavoriteExerciseIds(), [builtInId]);
      assert.equal(await repository.toggleFavoriteExercise(customId), true);
      assert.deepEqual((await repository.getFavoriteExerciseIds()).sort(), [builtInId, customId].sort());

      for (const blankId of ['', ' \t ']) {
        await assert.rejects(repository.toggleFavoriteExercise(blankId), /exercise ID is required/i);
      }
      assert.deepEqual((await repository.getFavoriteExerciseIds()).sort(), [builtInId, customId].sort());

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
      assert.deepEqual(
        (await repository.getFavoriteExerciseIds()).sort(),
        ['barbell-squat', 'flat-barbell-bench-press'],
      );
    });
  });
}

repositoryContract('SQLite repository contract', (context) => sqliteFixture(context).repository);
repositoryContract('Memory repository contract', () => createMemoryRepository());

describe('SQLite database constraints and migrations', () => {
  test('init enables foreign keys, records migration 1, and is idempotent', async (context) => {
    const { executor, repository } = sqliteFixture(context);
    await executor.exec('PRAGMA foreign_keys = OFF;');
    await repository.init();
    const pragma = await executor.getFirst<{ foreign_keys: number }>('PRAGMA foreign_keys;');
    assert.equal(pragma?.foreign_keys, 1);

    const versions = 'SELECT version, name, applied_at FROM schema_migrations ORDER BY version;';
    const before = await executor.getAll<{ version: number }>(versions);
    assert.deepEqual(before.map(({ version }) => version), [1]);
    const settings = await repository.updateSettings({ defaultRestSeconds: 90 });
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
    ]) {
      await assert.rejects(executor.run(sql), /CHECK constraint failed/i);
    }
    assert.deepEqual(await repository.getSettings(), defaultSettings);
  });
});
