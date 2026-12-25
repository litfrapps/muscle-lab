import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  calculateE1RM,
  convertWeight,
  convertWeightExact,
  exerciseHistory,
  ghostValue,
  personalRecords,
  previousBest,
  suspectReps,
} from './progression.ts';
import type { ExerciseEntry, SessionSet, Session } from './types.ts';

function set(
  weight: number,
  reps: number,
  patch: Partial<SessionSet> = {}
): SessionSet {
  return {
    weight,
    reps,
    id: weight + '-' + reps,
    completed: true,
    setOrder: 1,
    exerciseEntryId: 'e',
    category: 'working',
    ...patch,
  };
}
function entry(...sets: SessionSet[]): ExerciseEntry {
  return {
    id: 'e',
    exerciseId: 'bench',
    exerciseName: 'Bench',
    entryOrder: 0,
    sessionId: 's',
    unit: 'kg',
    sets,
  };
}

test('Epley and unit rounding preserve singles and same-unit precision', () => {
  assert.equal(calculateE1RM(71.25, 1), 71.25);
  assert.equal(calculateE1RM(85, 8), 107.7);
  assert.equal(calculateE1RM(-1, 5), 0);
  assert.equal(calculateE1RM(100, 0), 0);
  assert.equal(convertWeight(100, 'kg', 'lbs'), 220.5);
  assert.equal(convertWeight(225, 'lbs', 'kg'), 102.1);
  assert.equal(convertWeight(71.25, 'kg', 'kg'), 71.25);
  assert.equal(convertWeightExact(1, 'lbs', 'kg'), 0.45359237);
  assert.equal(convertWeightExact(1, 'kg', 'lbs'), 2.20462262185);
  assert.equal(convertWeightExact(NaN, 'kg', 'kg'), 0);
});

test('Ghost Values use the last matching entry of newest Completed Session, without filling gaps', () => {
  const first = entry(set(45, 5), set(60, 8));
  const last = entry(
    set(100, 6, { category: 'warmup' }),
    set(20, 4, { completed: false })
  );
  const session: Session = {
    id: 's',
    status: 'completed',
    startedAt: '2026-10-01T12:00:00Z',
    completedAt: '2026-10-01T13:00:00Z',
    durationSeconds: 3600,
    note: '',
    routineName: null,
    entries: [first, last],
  };
  const [previous] = exerciseHistory(
    [
      { ...session, status: 'in_progress', entries: [first] },
      session,
      { ...session, entries: [first] },
    ],
    'bench'
  );
  assert.deepEqual(ghostValue(previous, 0, 'lbs'), { weight: 220.5, reps: 6 });
  assert.equal(ghostValue(previous, 1, 'kg'), undefined);
  assert.equal(ghostValue(previous, 2, 'kg'), undefined);
  assert.equal(ghostValue(undefined, 0, 'kg'), undefined);
});

test('PRs need qualifying history, and strict, independent weight and E1RM improvements', () => {
  const warmup = set(200, 12, { category: 'warmup' });
  for (const entries of [
    [],
    [entry(warmup, set(100, 2, { completed: false }))],
  ]) {
    assert.equal(
      personalRecords([set(300, 1)], previousBest(entries, 'kg'), false).size,
      0
    );
  }
  const best = previousBest(
    [entry(warmup, set(90, 10)), { ...entry(set(225, 1)), unit: 'lbs' }],
    'kg'
  );
  assert.equal(best.weight, 102.1);
  assert.equal(best.e1rm, 120);
  const check = (...sets: SessionSet[]) =>
    Array.from(personalRecords(sets, best, false));
  assert.deepEqual(
    check(
      set(102.1, 1),
      set(90, 10),
      warmup,
      set(120, 5, { completed: false })
    ),
    []
  );
  assert.deepEqual(
    check(
      set(105, 2),
      set(95, 10, { category: 'failure' }),
      set(98, 10, { category: 'dropset' })
    ),
    [
      ['105-2', '1RM PR'],
      ['98-10', 'Rep PR'],
    ]
  );
  assert.deepEqual(check(set(105, 1), set(105, 10)), [['105-10', 'Rep PR']]);
  assert.deepEqual(check(set(105, 2), set(110, 9)), [['110-9', 'Rep PR']]);
  // Heavy 1-2 rep set with higher E1RM prevents a weaker follow-up set from claiming Rep PR.
  assert.deepEqual(
    Array.from(
      personalRecords(
        [set(125, 2), set(100, 8)],
        previousBest([entry(set(120, 1))], 'kg'),
        false
      )
    ),
    [['125-2', '1RM PR']]
  );
  const bw = previousBest([entry(set(0, 12))], 'kg');
  assert.deepEqual(
    [...personalRecords([set(10, 12), set(0, 13)], bw, true)],
    [['0-13', 'Rep PR']]
  );
});

test('Rep-Typo Guard checks absolute bounds and comparable loads, preferring non-Warmup Sets', () => {
  for (const [w, r, expected] of [
    [0, 49, false],
    [0, 50, true],
    [1, 39, false],
    [1, 40, true],
    [90, 1313, true],
  ] as const)
    assert.equal(suspectReps(set(w, r), []), expected);
  const target = set(100, 15);
  assert.ok(
    suspectReps(target, [
      target,
      set(105, 6),
      set(100, 20, { category: 'warmup' }),
    ])
  );
  assert.ok(!suspectReps(target, [set(105.1, 5)]));
  assert.ok(!suspectReps(set(100, 14), [set(100, 6)]));
  assert.ok(!suspectReps(set(0, 18), [set(0.5, 4)]));
  assert.ok(!suspectReps(set(40, 20), [set(100, 5)]));
  assert.ok(suspectReps(set(5, 20), [set(5.5, 8, { category: 'warmup' })]));
  assert.ok(!suspectReps(set(5, 19), [set(5, 8)]));
  assert.ok(!suspectReps(set(5, 11), [set(5, 4)]));
  assert.ok(suspectReps(set(5, 12), [set(5, 4)]));
});
