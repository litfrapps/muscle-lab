import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BUILTIN_EXERCISES, RETIRED_EXERCISES } from './builtin-exercises.ts';
import {
  EQUIPMENT_OPTIONS,
  exerciseUsesEquipment,
  filterExercises,
  isBodyweightExercise,
  isBuiltinExerciseId,
  matchesExerciseSearch,
  mergeExerciseCatalog,
  rankSimilarExercises,
  validateCustomExerciseInput,
} from './exercises.ts';
import { MUSCLE_GROUPS, type CustomExerciseInput, type Exercise } from './types.ts';

function builtIn(id: string): Exercise {
  const exercise = BUILTIN_EXERCISES.find((entry) => entry.id === id);
  assert.ok(exercise, `Missing built-in exercise: ${id}`);
  return exercise;
}

test('the common catalog covers all muscles and preserves retired IDs for import', () => {
  assert.equal(BUILTIN_EXERCISES.length, 120);
  assert.deepEqual(new Set(BUILTIN_EXERCISES.map(e => e.primaryMuscle)), new Set(MUSCLE_GROUPS));
  const all = [...BUILTIN_EXERCISES, ...RETIRED_EXERCISES.values()];
  assert.equal(new Set(all.map(({ id }) => id)).size, 317);

  for (const exercise of all) {
    const { id, name, primaryMuscle, secondaryMuscles, isCustom, archivedAt } = exercise;
    assert.match(id, /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
    assert.ok(name.trim(), `${id}: empty name`);
    assert.ok(MUSCLE_GROUPS.includes(primaryMuscle), `${id}: invalid primary muscle`);
    assert.ok(Array.isArray(secondaryMuscles), `${id}: secondary muscles must be an array`);
    for (const muscle of secondaryMuscles) {
      assert.ok(MUSCLE_GROUPS.includes(muscle), `${id}: invalid secondary muscle ${muscle}`);
    }
    assert.equal(isCustom, false, id);
    assert.equal(archivedAt, null, id);
  }
});

test('search accepts blank queries and handles missing exercises or fields', () => {
  for (const exercise of [builtIn('pull-ups'), {}, null, undefined]) {
    assert.equal(matchesExerciseSearch(exercise, ''), true);
    assert.equal(matchesExerciseSearch(exercise, ' \t\n '), true);
  }
  for (const exercise of [{}, null, undefined]) {
    assert.equal(matchesExerciseSearch(exercise, 'bench'), false);
  }
});

test('search normalizes case, dashes, spaces, and parentheses', () => {
  const cases = [
    ['pull-ups', '  PuLLuP  '],
    ['pull-ups', 'pull ups (bodyweight)'],
    ['t-bar-row', 'tbar'],
    ['single-arm-cable-fly', 'single arm cable fly'],
  ] as const;

  for (const [id, query] of cases) {
    const { name } = builtIn(id);
    assert.equal(matchesExerciseSearch({ name }, query), true, `${id}: ${query}`);
  }
});

test('search tolerates common typos without matching unrelated short terms', () => {
  const cases = [
    ['flat-barbell-bench-press', 'bnech'],
    ['flat-barbell-bench-press', 'barbel'],
    ['dumbbell-flat-bench-press', 'dumbell'],
    ['deadlift', 'deadlft'],
    ['barbell-squat', 'sqaut'],
  ] as const;

  for (const [id, query] of cases) {
    assert.equal(matchesExerciseSearch(builtIn(id), query), true, `${id}: ${query}`);
  }
  const bench = builtIn('flat-barbell-bench-press');
  for (const query of ['row', 'arm', 'bench row', 'bench arm']) {
    assert.equal(matchesExerciseSearch(bench, query), false, query);
  }
  assert.equal(matchesExerciseSearch(builtIn('t-bar-row'), 'bench'), false);
});

test('search matches aliases and secondary muscles', () => {
  for (const [id, query] of [
    ['romanian-deadlift', 'rdl'],
    ['overhead-press', 'ohp'],
    ['flat-barbell-bench-press', 'bench press'],
  ] as const) {
    const exercise = builtIn(id);
    assert.equal(matchesExerciseSearch(exercise, query), true, id);
    assert.equal(matchesExerciseSearch({ aliases: exercise.aliases }, query), true, id);
  }
  assert.equal(matchesExerciseSearch(builtIn('flat-barbell-bench-press'), 'triceps'), true);
});

test('equipment options have unique IDs and match their equipment descriptions', () => {
  const examples = {
    'flat-bench': ['Barbell, Flat Bench', 'Bench'],
    'adjustable-bench': ['Incline Bench', 'Decline Bench', 'Adjustable Bench'],
    dumbbells: ['Dumbbells'],
    barbell: ['BARBELL'],
    cables: ['Cable Machine'],
    machines: ['Leg Press Machine'],
    'smith-machine': ['Smith Machine'],
    plates: ['Weight Plate'],
    bodyweight: ['Bodyweight'],
    'pull-up-dip': ['Pull-Up Bar', 'Dip Station'],
    kettlebell: ['Kettlebell', 'Kettlebells'],
    'suspension-rings': ['Gymnastic Rings', 'TRX Suspension Trainer'],
    bands: ['Resistance Bands'],
    'specialty-bars': ['EZ Bar', 'Trap Bar', 'Landmine'],
  };

  assert.deepEqual(
    EQUIPMENT_OPTIONS.map(({ id }) => id).sort(),
    Object.keys(examples).sort(),
  );
  for (const { id, label } of EQUIPMENT_OPTIONS) {
    assert.ok(label.trim(), id);
  }
  for (const [id, descriptions] of Object.entries(examples)) {
    for (const equipment of descriptions) {
      assert.equal(exerciseUsesEquipment({ equipment }, id), true, `${id}: ${equipment}`);
    }
    assert.equal(exerciseUsesEquipment({ equipment: 'Jump Rope' }, id), false, id);
  }
  assert.equal(exerciseUsesEquipment(builtIn('incline-barbell-bench-press'), 'flat-bench'), false);
  assert.equal(exerciseUsesEquipment(builtIn('flat-barbell-bench-press'), 'adjustable-bench'), false);
  assert.equal(exerciseUsesEquipment({ isBodyweight: true }, 'bodyweight'), true);
  assert.equal(exerciseUsesEquipment(null, 'bodyweight'), false);
  assert.equal(exerciseUsesEquipment(undefined, 'barbell'), false);
});

test('bodyweight classification honors flags, catalog lookups, and weighted names', () => {
  assert.equal(isBodyweightExercise({ name: 'Custom dip', isBodyweight: true }), true);
  assert.equal(isBodyweightExercise({ id: 'pistol-squat', isBodyweight: false }), false);
  assert.equal(isBodyweightExercise({ id: 'pistol-squat' }), true);
  assert.equal(isBodyweightExercise({ id: 'pike-push-ups' }), true);
  assert.equal(isBodyweightExercise({ name: 'pike push-ups (bodyweight)' }), true);
  assert.equal(isBodyweightExercise({ id: 'weighted-pull-ups' }), false);
  assert.equal(isBodyweightExercise({ name: 'Bodyweight custom dips' }), true);
  assert.equal(isBodyweightExercise({ name: 'Bodyweight custom dips (weighted)' }), false);
});

test('filtering hides archived custom exercises unless requested', () => {
  const active = { ...builtIn('flat-barbell-bench-press'), id: 'custom-active', isCustom: true };
  const archived = { ...active, id: 'custom-archived', archivedAt: '2026-12-01T00:00:00.000Z' };
  assert.deepEqual(filterExercises([active, archived]), [active]);
  assert.deepEqual(filterExercises([active, archived], { includeArchived: true }), [active, archived]);
});

test('mergeExerciseCatalog marks deleted built-in exercises archived while preserving metadata', () => {
  const target = builtIn('flat-barbell-bench-press');
  assert.equal(isBuiltinExerciseId(target.id), true);
  assert.equal(isBuiltinExerciseId('not-a-builtin'), false);

  const custom = { ...target, id: 'custom-1', name: 'My Press', isCustom: true };
  const merged = mergeExerciseCatalog([custom], [target.id]);
  const deleted = merged.find((e) => e.id === target.id);
  assert.ok(deleted);
  assert.notEqual(deleted.archivedAt, null);
  assert.equal(deleted.primaryMuscle, target.primaryMuscle);
  assert.equal(
    filterExercises(merged).some((e) => e.id === target.id),
    false
  );
  assert.equal(
    filterExercises(merged, { includeArchived: true }).some(
      (e) => e.id === target.id
    ),
    true
  );
  assert.equal(target.archivedAt, null);
});

test('filtering combines muscle, equipment, query, and favorites', () => {
  const match = builtIn('flat-barbell-bench-press');
  const wrongMuscle = { ...match, id: 'wrong-muscle', primaryMuscle: 'Back' } as const;
  const wrongEquipment = { ...match, id: 'wrong-equipment', equipment: 'Dumbbells, Incline Bench' };
  const wrongQuery = { ...match, id: 'wrong-query', name: 'Barbell Pullover', aliases: [] };
  const nonFavorite = { ...match, id: 'non-favorite' };

  assert.deepEqual(filterExercises([wrongMuscle, wrongEquipment, wrongQuery, nonFavorite, match], {
    muscleGroup: 'Chest',
    equipmentIds: ['cables', 'flat-bench'],
    query: 'press',
    favoritesOnly: true,
    favoriteIds: new Set([match.id, wrongMuscle.id, wrongEquipment.id, wrongQuery.id]),
  }), [match]);
  assert.deepEqual(filterExercises([match], { favoritesOnly: true }), []);
});

test('filtering puts favorites first and preserves relative order within both groups', () => {
  const [first, second, third, fourth] = [
    builtIn('pull-ups'),
    builtIn('t-bar-row'),
    builtIn('barbell-squat'),
    builtIn('pistol-squat'),
  ];
  const input = Object.freeze([first, second, third, fourth]);
  assert.deepEqual(filterExercises(input, {
    favoriteIds: new Set([fourth.id, second.id]),
  }), [second, fourth, first, third]);
});

const customInput: CustomExerciseInput = {
  name: 'Cable Press',
  primaryMuscle: 'Chest',
  secondaryMuscles: ['Triceps'],
  equipment: 'Cable Machine',
  isBodyweight: false,
};

test('custom exercise validation rejects empty and whitespace-only names', () => {
  for (const name of ['', ' \t\n ']) {
    assert.throws(() => validateCustomExerciseInput({ ...customInput, name }), /name is required/i);
  }
});

test('custom exercise validation trims text and normalizes secondary muscles', () => {
  assert.deepEqual(validateCustomExerciseInput({
    ...customInput,
    name: ' Cable Press ',
    equipment: ' Cable Machine ',
    secondaryMuscles: ['Triceps', 'Chest', 'Triceps', 'Shoulders'],
  }), {
    ...customInput,
    secondaryMuscles: ['Triceps', 'Shoulders'],
  });
});

test('custom exercise validation defaults empty equipment based on bodyweight', () => {
  assert.deepEqual(validateCustomExerciseInput({ ...customInput, equipment: '' }), {
    ...customInput,
    equipment: 'Other',
  });
  assert.deepEqual(validateCustomExerciseInput({ ...customInput, equipment: ' \t ', isBodyweight: true }), {
    ...customInput,
    equipment: 'Bodyweight',
    isBodyweight: true,
  });
});

test('rankSimilarExercises recommends matching built-in and custom exercises by muscle, equipment, and pattern', () => {
  const bench = builtIn('flat-barbell-bench-press');
  const customChestPress: Exercise = {
    id: 'custom-hammer-chest',
    name: 'Hammer Strength Chest Press',
    primaryMuscle: 'Chest',
    secondaryMuscles: ['Triceps'],
    equipment: 'Barbell, Flat Bench',
    isBodyweight: false,
    isCustom: true,
    archivedAt: null,
  };
  const customArchived: Exercise = {
    ...customChestPress,
    id: 'custom-archived-press',
    archivedAt: '2026-12-01T00:00:00.000Z',
  };
  const unrelated: Exercise = builtIn('barbell-squat');

  const ranked = rankSimilarExercises(bench, [
    bench,
    unrelated,
    customArchived,
    builtIn('cable-flyes'),
    builtIn('dumbbell-flat-bench-press'),
    customChestPress,
  ]);

  assert.equal(ranked.some((m) => m.exercise.id === bench.id), false);
  assert.equal(ranked.some((m) => m.exercise.id === customArchived.id), false);
  assert.equal(ranked.some((m) => m.exercise.id === unrelated.id), false);
  assert.equal(ranked[0].exercise.id, customChestPress.id);
  assert.equal(ranked[1].exercise.id, 'dumbbell-flat-bench-press');
  assert.ok(ranked[0].reasons.includes('Chest'));
  assert.ok(ranked[0].reasons.includes('Same equipment'));
});

test('rankSimilarExercises respects excludeIds and matches custom equipment strings', () => {
  const customA: Exercise = {
    id: 'custom-a',
    name: 'Pendulum Squat',
    primaryMuscle: 'Quads',
    secondaryMuscles: ['Glutes'],
    equipment: 'Pendulum Machine',
    isBodyweight: false,
    isCustom: true,
    archivedAt: null,
  };
  const customB: Exercise = {
    id: 'custom-b',
    name: 'Single-Leg Pendulum Squat',
    primaryMuscle: 'Quads',
    secondaryMuscles: ['Glutes'],
    equipment: 'Pendulum Machine',
    isBodyweight: false,
    isCustom: true,
    archivedAt: null,
  };
  const ranked = rankSimilarExercises(
    customA,
    [customA, customB, builtIn('barbell-squat'), builtIn('leg-extension')],
    { excludeIds: new Set(['barbell-squat']), limit: 3 }
  );
  assert.equal(ranked.some((m) => m.exercise.id === 'barbell-squat'), false);
  assert.equal(ranked[0].exercise.id, customB.id);
});

test('rankSimilarExercises does not match unrelated substrings like narrow as row', () => {
  const widePulldown: Exercise = {
    id: 'custom-wide-pulldown',
    name: 'Wide Grip Pulldown',
    primaryMuscle: 'Back',
    secondaryMuscles: ['Biceps'],
    equipment: 'Cable Machine',
    isBodyweight: false,
    isCustom: true,
    archivedAt: null,
  };
  const narrowPulldown: Exercise = {
    ...widePulldown,
    id: 'custom-narrow-pulldown',
    name: 'Narrow Grip Pulldown',
  };
  const cableRow: Exercise = {
    id: 'custom-cable-row',
    name: 'Seated Cable Row',
    primaryMuscle: 'Back',
    secondaryMuscles: ['Biceps'],
    equipment: 'Cable Machine',
    isBodyweight: false,
    isCustom: true,
    archivedAt: null,
  };
  const wideScore = rankSimilarExercises(widePulldown, [cableRow])[0].score;
  const narrowScore = rankSimilarExercises(narrowPulldown, [cableRow])[0].score;
  assert.equal(narrowScore, wideScore);
});
