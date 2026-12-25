import assert from 'node:assert/strict';
import test from 'node:test';
import {
  consistencyHeatmap,
  overloadRadar,
  exerciseRepBrackets,
  repRangeAndEffortSplit,
} from './analytics.ts';
import { mergeExerciseCatalog } from './exercises.ts';
import { bilateralSymmetry } from './measurements.ts';
import { createSimulatedBackup } from './simulated-data.ts';
import { DEFAULT_SETTINGS, type AppSettings } from './types.ts';
import { recentPRs, weekSessions } from './volume.ts';

test('createSimulatedBackup builds valid 12-week dataset anchored to today', () => {
  const now = new Date('2026-12-25T14:30:00.000Z');
  const backup = createSimulatedBackup(DEFAULT_SETTINGS, now);

  assert.equal(backup.app, 'Muscle Lab');
  assert.equal(backup.version, 2);
  assert.ok(backup.sessions.length >= 49 && backup.sessions.length <= 52);
  assert.equal(backup.routines.length, 4);
  assert.equal(backup.bodyMeasurements.length, 14);
  assert.equal(backup.customExercises.length, 2);
  assert.equal(backup.deletedBuiltinExerciseIds.length, 1);
  assert.equal(Object.keys(backup.restDurations).length, 3);
  assert.equal(Object.keys(backup.exerciseNotes).length, 5);
  assert.equal(backup.settings.lastBackupAt, null);

  // Never emits future timestamps.
  for (const s of backup.sessions) {
    assert.ok(Date.parse(s.startedAt) <= now.getTime());
    assert.ok(s.completedAt && Date.parse(s.completedAt) <= now.getTime());
  }
  for (const bm of backup.bodyMeasurements) {
    assert.ok(Date.parse(bm.measuredAt) <= now.getTime());
  }

  // Current week & 12-week heatmap are always populated.
  const thisWeek = weekSessions(backup.sessions, now);
  assert.ok(thisWeek.length >= 1);
  const heatmap = consistencyHeatmap(backup.sessions, 12, now);
  assert.equal(heatmap.activeWeeks, 12);
  assert.equal(heatmap.currentWeekStreak, 12);

  // All 4 set categories represented (working, warmup, failure, dropset).
  const split = repRangeAndEffortSplit(backup.sessions, '12W', now);
  assert.ok(split.warmupSets > 0);
  for (const effort of split.effortSplit) {
    assert.ok(effort.count > 0, `expected ${effort.key} sets > 0`);
  }

  // All 3 overload radar bands populated.
  const catalog = new Map(
    mergeExerciseCatalog(
      backup.customExercises,
      backup.deletedBuiltinExerciseIds
    ).map((ex) => [ex.id, ex])
  );
  const radar = overloadRadar(backup.sessions, catalog, 'kg');
  assert.ok(radar.progressing.length >= 10);
  assert.ok(radar.plateau.length >= 2);
  assert.ok(radar.declining.length >= 2);

  // Bench press covers all 5 rep brackets and recent PRs exist.
  const brackets = exerciseRepBrackets(
    backup.sessions,
    'flat-barbell-bench-press',
    'kg',
    false
  );
  for (const item of brackets) {
    assert.ok(item.best !== null, `expected bench bracket ${item.bracket}`);
  }
  const prs = recentPRs(backup.sessions, catalog);
  assert.ok(prs.length > 0);

  // Latest body check-in demonstrates left, right, and even bilateral symmetry.
  const symmetry = bilateralSymmetry(backup.bodyMeasurements[0], 'cm');
  const sides = new Set(symmetry.map((s) => s.dominant));
  assert.ok(sides.has('L'));
  assert.ok(sides.has('R'));
  assert.ok(sides.has('Even'));
});

test('createSimulatedBackup works on early Monday morning and preserves imperial settings', () => {
  const earlyMonday = new Date(2026, 11, 21, 0, 5, 0); // Local Monday 00:05
  const imperialSettings: AppSettings = {
    ...DEFAULT_SETTINGS,
    preferredUnit: 'lbs',
    measurementUnit: 'in',
    soundEnabled: false,
    hapticsEnabled: false,
    showSetDeleteButton: true,
    keepScreenAwake: true,
    lastBackupAt: '2026-12-01T12:00:00.000Z',
  };

  const backup = createSimulatedBackup(imperialSettings, earlyMonday);

  assert.equal(backup.settings.preferredUnit, 'lbs');
  assert.equal(backup.settings.measurementUnit, 'in');
  assert.equal(backup.settings.soundEnabled, false);
  assert.equal(backup.settings.showSetDeleteButton, true);
  assert.equal(backup.settings.keepScreenAwake, true);
  assert.equal(backup.settings.lastBackupAt, null);

  for (const s of backup.sessions) {
    for (const e of s.entries) {
      assert.equal(e.unit, 'lbs');
    }
  }

  const thisWeek = weekSessions(backup.sessions, earlyMonday);
  assert.ok(thisWeek.length >= 1, 'Monday 00:05 should still have a session in current week');

  const heatmap = consistencyHeatmap(backup.sessions, 12, earlyMonday);
  assert.equal(heatmap.activeWeeks, 12);
  assert.equal(heatmap.currentWeekStreak, 12);

  const catalog = new Map(
    mergeExerciseCatalog(
      backup.customExercises,
      backup.deletedBuiltinExerciseIds
    ).map((ex) => [ex.id, ex])
  );
  const radar = overloadRadar(backup.sessions, catalog, 'lbs');
  assert.ok(radar.progressing.length >= 10);
  assert.ok(radar.plateau.length >= 2);
  assert.ok(radar.declining.length >= 2);
});

test('the first simulated workout stays inside the week at Monday midnight', () => {
  const now = new Date(2026, 11, 21, 0, 0, 0);
  const backup = createSimulatedBackup(DEFAULT_SETTINGS, now);
  const [session] = weekSessions(backup.sessions, now);
  assert.equal(session.startedAt, now.toISOString());
  assert.equal(session.completedAt, now.toISOString());
  assert.equal(session.durationSeconds, 0);
});
