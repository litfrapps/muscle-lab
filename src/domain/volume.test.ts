import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  coverageSessions, effectiveVolume, focusLevel, muscleCoverage, weekSessions, weeklyStats,
} from './volume.ts';
import { createMemoryRepository } from '../data/memory-repository.ts';
import { BUILTIN_EXERCISES } from './exercises.ts';
test('Local Monday inclusive through Sunday 23:59:59.999, including secondary credit', async () => {
  const repo = createMemoryRepository();
  const s = await repo.startActiveSession();
  const ex = BUILTIN_EXERCISES.find(
    (e) => e.id === 'flat-barbell-bench-press'
  )!;
  const entry = await repo.addExerciseEntry(s.id, {
    exerciseId: ex.id,
    exerciseName: ex.name,
    initialSetCount: 4,
  });
  for (const [i, category] of (
    ['warmup', 'failure', 'dropset', 'working'] as const
  ).entries())
    await repo.updateSet(entry.sets[i].id, {
      category,
      weight: 90,
      reps: 7,
      completed: true,
    });
  const finished = await repo.finishActiveSession(s.id);
  const monday = +new Date(2026, 11, 14),
    next = +new Date(2026, 11, 21);
  const history = [monday - 1, monday, next - 1, next].map((t) => ({
    ...finished,
    startedAt: new Date(t).toISOString(),
  }));
  const week = weekSessions(history, new Date(2026, 11, 20, 21));
  assert.deepEqual(week, history.slice(1, 3));
  const stats = weeklyStats([...week, week[0]]);
  assert.equal(stats.days, 2);
  assert.equal(stats.workingSets, 9);
  assert.equal(stats.byExercise.get(ex.name), 9);
  const groups = effectiveVolume(week, new Map([[ex.id, ex]]));
  assert.equal(groups[0].total, 6);
  assert.equal(groups[1].total, 3);
  assert.equal(groups[1].details.get(ex.name), 3);
});

test('Last 7 days starts six local midnights ago and includes all of today', async () => {
  const repo = createMemoryRepository();
  const active = await repo.startActiveSession();
  const now = new Date(2026, 0, 2, 12);
  const start = +new Date(2025, 11, 27);
  const end = +new Date(2026, 0, 3);
  const history = [start - 1, start, end - 1, end].map(t => ({
    ...active, status: 'completed' as const, startedAt: new Date(t).toISOString(),
  }));
  const sessions = [...history, { ...active, startedAt: now.toISOString() }];
  assert.deepEqual(coverageSessions(sessions, 'Last 7 days', now), history.slice(1, 3));
  assert.deepEqual(coverageSessions(sessions, 'All time', now), history);
});

test('coverage counts direct work once, credits secondary sets and converts tonnage', async () => {
  const repo = createMemoryRepository();
  const session = await repo.startActiveSession();
  const ex = BUILTIN_EXERCISES.find(e => e.id === 'flat-barbell-bench-press')!;
  const catalog = new Map([[ex.id, ex]]);
  const entry = await repo.addExerciseEntry(session.id, {
    exerciseId: ex.id, exerciseName: ex.name, initialSetCount: 1,
  });
  const set = { ...entry.sets[0], completed: true, weight: 100, reps: 5 };
  const finished = { ...session, status: 'completed' as const, entries: [
    { ...entry, sets: [set, { ...set, completed: false }, { ...set, category: 'warmup' as const }] },
    { ...entry, unit: 'lbs' as const, sets: [set] },
    { ...entry, exerciseId: 'missing', sets: [{ ...set, weight: 0 }] },
  ] };
  const report = muscleCoverage([session, finished], catalog, 'kg');
  assert.equal(report.workingSets, 3);
  assert.equal(report.unmapped, 1);
  assert.equal(report.tonnage, 726.8);
  assert.equal(report.rows.length, 13);
  const chest = report.rows[0];
  assert.equal(chest.share, 2 / 3);
  assert.equal(chest.tonnage, report.tonnage);
  assert.deepEqual(chest.details.get(ex.name), { direct: 2, secondary: 0 });
  const helper = report.rows.find(row => row.group === ex.secondaryMuscles[0])!;
  assert.equal(helper.total, 1);
  assert.equal(helper.secondary, 2);
  assert.equal(helper.tonnage, 0);
  assert.equal(helper.level, 'No direct sets');
  assert.equal(muscleCoverage([finished], catalog, 'lbs').tonnage, 1602.3);
});

test('empty coverage and exact focus boundaries', () => {
  const empty = muscleCoverage([], new Map(), 'kg');
  assert.ok(empty.rows.every(row => row.share === 0 && row.total === 0));
  assert.deepEqual([0, 0.079, 0.08, 0.179, 0.18, 1].map(focusLevel),
    ['No direct sets', 'Light', 'Moderate', 'Moderate', 'High', 'High']);
});
