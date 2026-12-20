import assert from 'node:assert/strict';
import { test } from 'node:test';
import { weekSessions, weeklyStats, effectiveVolume } from './volume.ts';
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
});
