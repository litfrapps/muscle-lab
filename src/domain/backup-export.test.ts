import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { createMemoryRepository } from '../data/memory-repository.ts';
import {
  confirmNativeBackupExport,
  exportNativeBackupWithSaver,
  formatSaveSuccessMessage,
} from './backup-export.ts';

describe('native backup export confirmation', () => {
  test('updates lastBackupAt automatically for confirmed Android writes', async () => {
    const repo = createMemoryRepository();
    await repo.init();
    const exportedAt = '2026-12-31T08:00:00.000Z';

    const outcome = await exportNativeBackupWithSaver(
      repo,
      async () => ({
        saved: true,
        confirmed: true,
        filename: 'muscle-lab-2026-12-31.json',
        destination: 'downloads',
      }),
      exportedAt
    );

    assert.equal(outcome?.status, 'confirmed');
    assert.equal(outcome?.settings.lastBackupAt, exportedAt);
    assert.equal((await repo.getSettings()).lastBackupAt, exportedAt);
  });

  test('does not update lastBackupAt on unconfirmed browser download or iOS share sheet until user confirms', async () => {
    for (const destination of ['download', 'share-sheet'] as const) {
      const repo = createMemoryRepository();
      await repo.init();
      const exportedAt = '2026-12-31T09:30:00.000Z';

      const outcome = await exportNativeBackupWithSaver(
        repo,
        async () => ({
          saved: true,
          confirmed: false,
          filename: 'muscle-lab-2026-12-31.json',
          destination,
        }),
        exportedAt
      );

      assert.equal(outcome?.status, 'unconfirmed');
      assert.equal(outcome?.result.destination, destination);
      assert.equal((await repo.getSettings()).lastBackupAt, null);

      const confirmedSettings = await confirmNativeBackupExport(
        repo,
        outcome!.exportedAt
      );
      assert.equal(confirmedSettings.lastBackupAt, exportedAt);
      assert.equal((await repo.getSettings()).lastBackupAt, exportedAt);
    }
  });

  test('returns null and leaves lastBackupAt untouched when export is canceled', async () => {
    const repo = createMemoryRepository();
    await repo.init();

    const outcome = await exportNativeBackupWithSaver(repo, async () => ({
      saved: false,
    }));

    assert.equal(outcome, null);
    assert.equal((await repo.getSettings()).lastBackupAt, null);
  });
});

describe('formatSaveSuccessMessage', () => {
  test('uses generic copy when a display name cannot be verified', () => {
    assert.equal(
      formatSaveSuccessMessage({
        saved: true,
        confirmed: true,
        filename: null,
        destination: 'folder',
      }),
      'Saved export to selected folder.'
    );
    assert.equal(
      formatSaveSuccessMessage({
        saved: true,
        confirmed: true,
        filename: null,
        destination: 'downloads',
      }),
      'Saved export to Downloads.'
    );
    assert.equal(
      formatSaveSuccessMessage({
        saved: true,
        confirmed: true,
        filename: 'muscle-lab-2026-12-31 (1).json',
        destination: 'downloads',
      }),
      'Saved muscle-lab-2026-12-31 (1).json to Downloads.'
    );
    assert.equal(
      formatSaveSuccessMessage({
        saved: true,
        confirmed: false,
        filename: 'muscle-lab-2026-12-31.json',
        destination: 'share-sheet',
      }),
      'Share sheet opened for muscle-lab-2026-12-31.json.'
    );
  });
});
