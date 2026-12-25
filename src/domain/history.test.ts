import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  compareSessionsChronologically,
  editHistory,
  historyCatalog,
  series,
  uniqueIds,
} from './history.ts';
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
  assert.throws(
    () =>
      editHistory(session, {
        ...session,
        entries: [{ ...session.entries[0], id: '   ' }],
      }),
    /Duplicate or missing Exercise Entry ID/
  );
  assert.throws(
    () =>
      editHistory(session, {
        ...session,
        entries: [
          {
            ...session.entries[0],
            sets: [{ ...session.entries[0].sets[0], id: '' }],
          },
        ],
      }),
    /Duplicate or missing Set ID/
  );
  assert.throws(
    () => editHistory({ ...session, status: 'in_progress' }, session),
    /Completed Session required/
  );
  assert.throws(
    () => editHistory(session, { ...session, entries: [] }),
    /Keep at least one Exercise Entry/
  );
  assert.throws(
    () =>
      editHistory(session, {
        ...session,
        entries: [
          {
            ...session.entries[0],
            sets: [{ ...session.entries[0].sets[0], completed: false }],
          },
        ],
      }),
    /Complete or remove each Set/
  );
  assert.throws(
    () => uniqueIds([session, session]),
    /Duplicate or missing Exercise Entry ID/
  );
  const sA: Session = {
    ...session,
    id: 'a',
    startedAt: '2026-12-01T10:00:00Z',
    completedAt: null,
  };
  const sB: Session = {
    ...session,
    id: 'b',
    startedAt: '2026-12-01T10:00:00Z',
    completedAt: null,
  };
  assert.ok(compareSessionsChronologically(sA, sB) < 0);
  assert.equal(compareSessionsChronologically(sA, sA), 0);
});
