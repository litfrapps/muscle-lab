import { test } from 'node:test';
import assert from 'node:assert/strict';
import { editHistory, series, historyCatalog } from './history.ts';
import { BUILTIN_EXERCISES } from './exercises.ts';
import type { Session } from './types.ts';
test('Progress keeps archived history and aggregates repeated entries in one unit', () => {
  const ex = {
    ...BUILTIN_EXERCISES[0],
    archivedAt: '2026-12-01',
    isCustom: true,
  };
  const session: Session = {
    id: 's',
    startedAt: '2026-11-03',
    completedAt: '2026-11-03',
    durationSeconds: 0,
    routineName: null,
    status: 'completed',
    note: '',
    entries: [100, 110].map((weight, i) => ({
      exerciseId: ex.id,
      exerciseName: ex.name,
      id: String(i),
      sessionId: 's',
      entryOrder: i,
      unit: 'lbs',
      sets: [
        {
          id: 's' + i,
          exerciseEntryId: String(i),
          weight,
          reps: i ? 1 : 10,
          category: 'working',
          completed: true,
          setOrder: 1,
        },
      ],
    })),
  };
  assert.deepEqual(historyCatalog([ex], []), []);
  assert.deepEqual(historyCatalog([ex], [session]), [ex]);
  assert.deepEqual(series([session], ex.id, 'kg'), [
    { session, weight: 49.9, reps: 10, e1rm: 60.5 },
  ]);
  assert.equal(
    editHistory(session, { ...session, routineName: '  Chest & Tris  ' })
      .routineName,
    'Chest & Tris'
  );
  assert.equal(
    editHistory(session, { ...session, routineName: '   ' }).routineName,
    null
  );
});
