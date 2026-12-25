import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fromSession, routineEntries, validateRoutine, type Routine } from './routines.ts';
import type { Session } from './types.ts';

const baseRoutine: Routine = {
  id: 'routine-1',
  name: 'Upper A',
  items: [{ exerciseId: 'flat-barbell-bench-press', exerciseName: 'Bench Press', target: 3 }],
};

test('validateRoutine rejects blank identifiers, empty items, and out-of-range targets', () => {
  assert.doesNotThrow(() => validateRoutine(baseRoutine));
  for (const bad of [
    { ...baseRoutine, id: '   ' },
    { ...baseRoutine, name: '   ' },
    { ...baseRoutine, items: [] },
  ]) {
    assert.throws(() => validateRoutine(bad), /Enter a Routine name/);
  }
  for (const item of [
    { exerciseId: ' ', exerciseName: 'Bench', target: 3 },
    { exerciseId: 'bench', exerciseName: ' ', target: 3 },
    { exerciseId: 'bench', exerciseName: 'Bench', target: 0 },
    { exerciseId: 'bench', exerciseName: 'Bench', target: 1001 },
    { exerciseId: 'bench', exerciseName: 'Bench', target: 2.5 },
  ]) {
    assert.throws(
      () => validateRoutine({ ...baseRoutine, items: [item] }),
      /1–1000 Working Sets/
    );
  }
});

test('fromSession falls back on blank names and counts non-warmup sets with a floor of 1', () => {
  const session: Session = {
    id: 's1',
    status: 'completed',
    startedAt: '2026-12-01T10:00:00.000Z',
    completedAt: '2026-12-01T10:45:00.000Z',
    durationSeconds: 2700,
    note: '',
    routineName: '   ',
    entries: [
      {
        id: 'e1',
        sessionId: 's1',
        exerciseId: 'bench',
        exerciseName: 'Bench Press',
        unit: 'kg',
        entryOrder: 0,
        sets: [
          { id: 'set1', exerciseEntryId: 'e1', setOrder: 1, weight: 40, reps: 10, category: 'warmup', completed: true },
          { id: 'set2', exerciseEntryId: 'e1', setOrder: 2, weight: 80, reps: 8, category: 'working', completed: true },
          { id: 'set3', exerciseEntryId: 'e1', setOrder: 3, weight: 80, reps: 7, category: 'failure', completed: true },
        ],
      },
      {
        id: 'e2',
        sessionId: 's1',
        exerciseId: 'warmups-only',
        exerciseName: 'Band Pull Apart',
        unit: 'kg',
        entryOrder: 1,
        sets: [
          { id: 'set4', exerciseEntryId: 'e2', setOrder: 1, weight: 0, reps: 15, category: 'warmup', completed: true },
        ],
      },
    ],
  };

  assert.deepEqual(fromSession(session), {
    id: '',
    name: 'My Routine',
    items: [
      { exerciseId: 'bench', exerciseName: 'Bench Press', target: 2 },
      { exerciseId: 'warmups-only', exerciseName: 'Band Pull Apart', target: 1 },
    ],
  });
});

test('routineEntries attaches own exercise notes and ignores prototype keys', () => {
  let n = 0;
  const entries = routineEntries(
    {
      id: 'r1',
      name: 'Push',
      items: [
        { exerciseId: 'toString', exerciseName: 'Weird ID', target: 1 },
        { exerciseId: 'bench', exerciseName: 'Bench Press', target: 2 },
      ],
    },
    'session-1',
    'kg',
    (prefix) => `${prefix}-${++n}`,
    { bench: 'Pin hole 4' }
  );
  assert.equal(entries[0].note, undefined);
  assert.equal(entries[1].note, 'Pin hole 4');
  assert.equal(entries[1].sets.length, 2);
});
