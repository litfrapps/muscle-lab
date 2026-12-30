import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BUILTIN_EXERCISES } from './builtin-exercises.ts';
import type { ExerciseEntry } from './types.ts';
import {
  defaultWarmupBarWeight,
  findTargetSetForCalculator,
  generateWarmupSets,
  resolveEntryTargetWeight,
} from './warmups.ts';

function builtIn(id: string) {
  const ex = BUILTIN_EXERCISES.find((item) => item.id === id);
  assert.ok(ex, `Missing ${id}`);
  return ex;
}

test('defaultWarmupBarWeight detects barbells, smith machines, specialty bars, and non-barbells', () => {
  assert.equal(defaultWarmupBarWeight(builtIn('flat-barbell-bench-press'), 'kg'), 20);
  assert.equal(defaultWarmupBarWeight(builtIn('flat-barbell-bench-press'), 'lbs'), 45);
  assert.equal(defaultWarmupBarWeight(builtIn('dumbbell-flat-bench-press'), 'kg'), 0);
  assert.equal(defaultWarmupBarWeight(builtIn('cable-flyes'), 'kg'), 0);
  assert.equal(defaultWarmupBarWeight(builtIn('dips-chest'), 'kg'), 0);
  assert.equal(defaultWarmupBarWeight({ equipment: 'EZ Bar', isBodyweight: false }, 'kg'), 10);
  assert.equal(defaultWarmupBarWeight({ equipment: 'EZ Bar', isBodyweight: false }, 'lbs'), 25);
  assert.equal(defaultWarmupBarWeight({ equipment: 'Smith Machine', isBodyweight: false }, 'kg'), 20);
});

test('generateWarmupSets builds standard barbell ramp rounded to available gym plates', () => {
  const steps = generateWarmupSets({
    workingWeight: 100,
    unit: 'kg',
    barWeight: 20,
    availablePlates: [25, 20, 15, 10, 5, 2.5],
    scheme: 'standard',
  });
  assert.deepEqual(
    steps.map(({ weight, reps }) => ({ weight, reps })),
    [
      { weight: 40, reps: 10 },
      { weight: 55, reps: 6 },
      { weight: 70, reps: 4 },
      { weight: 85, reps: 2 },
    ]
  );
  assert.ok(steps.every((step) => step.weight < 100));
});

test('generateWarmupSets respects disabled small plates and includes empty bar for light barbell loads', () => {
  const steps = generateWarmupSets({
    workingWeight: 45,
    unit: 'kg',
    barWeight: 20,
    availablePlates: [20, 10, 5],
    scheme: 'standard',
  });
  // Only 10 kg pairs (20, 30, 40) are achievable under 45 kg
  assert.deepEqual(
    steps.map(({ weight, reps, label }) => ({ weight, reps, label })),
    [
      { weight: 20, reps: 10, label: 'Empty bar' },
      { weight: 30, reps: 4, label: '67%' },
    ]
  );
});

test('generateWarmupSets handles quick 3-step scheme and non-barbell dumbbell/machine loads', () => {
  const quick = generateWarmupSets({
    workingWeight: 225,
    unit: 'lbs',
    barWeight: 45,
    scheme: 'quick',
  });
  assert.equal(quick.length, 3);
  assert.ok(quick.every((s) => s.weight >= 45 && s.weight < 225));

  const dumbbell = generateWarmupSets({
    workingWeight: 30,
    unit: 'kg',
    barWeight: 0,
    scheme: 'quick',
  });
  assert.deepEqual(
    dumbbell.map(({ weight, reps }) => ({ weight, reps })),
    [
      { weight: 15, reps: 8 },
      { weight: 20, reps: 4 },
      { weight: 25, reps: 2 },
    ]
  );
});

test('generateWarmupSets returns empty for invalid weights or loads at/below bar weight', () => {
  assert.deepEqual(generateWarmupSets({ workingWeight: 0, unit: 'kg', barWeight: 20 }), []);
  assert.deepEqual(generateWarmupSets({ workingWeight: -10, unit: 'kg', barWeight: 0 }), []);
  assert.deepEqual(generateWarmupSets({ workingWeight: 20, unit: 'kg', barWeight: 20 }), []);
  assert.deepEqual(generateWarmupSets({ workingWeight: 15, unit: 'kg', barWeight: 20 }), []);
});

test('resolveEntryTargetWeight and findTargetSetForCalculator pick working sets before warmups and history', () => {
  const entry: ExerciseEntry = {
    id: 'entry-1',
    sessionId: 'sess-1',
    exerciseId: 'flat-barbell-bench-press',
    exerciseName: 'Flat Barbell Bench Press',
    unit: 'kg',
    entryOrder: 0,
    sets: [
      { id: 's1', exerciseEntryId: 'entry-1', setOrder: 1, weight: 40, reps: 10, category: 'warmup', completed: false },
      { id: 's2', exerciseEntryId: 'entry-1', setOrder: 2, weight: null, reps: null, category: 'working', completed: false },
      { id: 's3', exerciseEntryId: 'entry-1', setOrder: 3, weight: 90, reps: 8, category: 'working', completed: false },
    ],
  };
  assert.equal(resolveEntryTargetWeight(entry), 90);
  assert.equal(findTargetSetForCalculator(entry)?.id, 's2');

  const emptyEntry: ExerciseEntry = {
    ...entry,
    sets: [
      { id: 's1', exerciseEntryId: 'entry-1', setOrder: 1, weight: null, reps: null, category: 'working', completed: false },
    ],
  };
  const lastHistoryEntry: ExerciseEntry = {
    ...entry,
    sets: [
      { id: 'p1', exerciseEntryId: 'entry-1', setOrder: 1, weight: 82.5, reps: 8, category: 'working', completed: true },
    ],
  };
  assert.equal(resolveEntryTargetWeight(emptyEntry, lastHistoryEntry), 82.5);

  const warmupsOnlyWithBlankWorking: ExerciseEntry = {
    ...entry,
    sets: [
      { id: 'w1', exerciseEntryId: 'entry-1', setOrder: 1, weight: 40, reps: 10, category: 'warmup', completed: false },
      { id: 's1', exerciseEntryId: 'entry-1', setOrder: 2, weight: null, reps: null, category: 'working', completed: false },
    ],
  };
  assert.equal(
    resolveEntryTargetWeight(warmupsOnlyWithBlankWorking, lastHistoryEntry),
    82.5
  );

  const onlyUnfinishedWarmupLeft: ExerciseEntry = {
    ...entry,
    sets: [
      { id: 'w1', exerciseEntryId: 'entry-1', setOrder: 1, weight: 40, reps: 10, category: 'warmup', completed: false },
      { id: 's1', exerciseEntryId: 'entry-1', setOrder: 2, weight: 100, reps: 8, category: 'working', completed: true },
    ],
  };
  assert.equal(findTargetSetForCalculator(onlyUnfinishedWarmupLeft), null);
});
