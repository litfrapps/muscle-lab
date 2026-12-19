import { BUILTIN_EXERCISES } from './exercises.ts';
import type { ExerciseEntry, Session, WeightUnit } from './types.ts';
export interface Routine {
  id: string;
  name: string;
  items: { exerciseId: string; exerciseName: string; target: number }[];
}
export function validateRoutine(r: Routine) {
  if (!r.id.trim() || !r.name.trim() || !r.items.length)
    throw Error('Enter a Routine name and add an Exercise.');
  for (const item of r.items)
    if (
      !item.exerciseId.trim() ||
      !item.exerciseName.trim() ||
      !Number.isSafeInteger(item.target) ||
      item.target < 1 ||
      item.target > 1000
    )
      throw Error('Each Exercise needs 1–1000 Working Sets.');
}
export function fromSession(session: Session): Routine {
  return {
    id: '',
    name: session.routineName || 'My Routine',
    items: session.entries.map((e) => ({
      exerciseId: e.exerciseId,
      exerciseName: e.exerciseName,
      target: Math.max(1, e.sets.filter((s) => s.category !== 'warmup').length),
    })),
  };
}
export function routineEntries(
  r: Routine,
  sessionId: string,
  unit: WeightUnit,
  id: (prefix: string) => string
): ExerciseEntry[] {
  validateRoutine(r);
  return r.items.map(({ exerciseId, exerciseName, target }, entryOrder) => {
    const entryId = id('entry');
    return {
      id: entryId,
      sessionId,
      unit,
      exerciseId,
      exerciseName,
      entryOrder,
      sets: Array.from({ length: target }, (_, i) => ({
        id: id('set'),
        exerciseEntryId: entryId,
        setOrder: i + 1,
        weight: null,
        reps: null,
        category: 'working',
        completed: false,
      })),
    };
  });
}

const templates: [string, string, string[]][] = [
  [
    'template-calisthenics-zero-equipment',
    'Zero-Equipment Calisthenics',
    [
      'push-ups',
      'bodyweight-squats',
      'pike-push-ups',
      'single-leg-glute-bridge',
      'plank',
    ],
  ],
  [
    'template-calisthenics-bar-dip',
    'Bar & Dip Strength',
    [
      'pull-ups',
      'dips-chest',
      'chin-ups',
      'inverted-row',
      'hanging-knee-raise',
    ],
  ],
  [
    'template-calisthenics-rings',
    'Gymnastic Rings Upper Body',
    [
      'ring-push-ups',
      'ring-dips',
      'ring-inverted-row',
      'ring-bicep-curl',
      'ring-triceps-extension',
    ],
  ],
  [
    'template-home-dumbbells-full-body',
    'Home Dumbbell Full Body',
    [
      'dumbbell-floor-press',
      'dumbbell-romanian-deadlift',
      'dumbbell-shoulder-press',
      'dumbbell-bulgarian-split-squat',
      'goblet-squat',
    ],
  ],
  [
    'template-home-resistance-bands',
    'Resistance Band Hypertrophy',
    [
      'band-squat',
      'band-chest-press',
      'band-bent-over-row',
      'band-overhead-press',
      'band-face-pull',
    ],
  ],
  [
    'template-home-quick-circuit',
    'Home Full-Body Circuit',
    [
      'dumbbell-floor-press',
      'bodyweight-squats',
      'single-leg-deadlift-bodyweight',
      'chair-step-ups-bodyweight',
      'hollow-body-hold',
    ],
  ],
  [
    'template-gym-push-classic',
    'Gym Push (Chest, Shoulders & Triceps)',
    [
      'flat-barbell-bench-press',
      'incline-dumbbell-press',
      'dumbbell-shoulder-press',
      'lateral-raises',
      'tricep-pushdown',
    ],
  ],
  [
    'template-gym-pull-classic',
    'Gym Pull (Back, Rear Delts & Biceps)',
    ['barbell-row', 'pull-ups', 'lat-pulldown', 'face-pulls', 'barbell-curl'],
  ],
  [
    'template-gym-legs-classic',
    'Gym Legs (Quads, Hamstrings & Calves)',
    [
      'barbell-squat',
      'romanian-deadlift',
      'leg-press',
      'lying-leg-curl',
      'standing-calf-raise',
    ],
  ],
  [
    'template-kettlebell-full-body',
    'Kettlebell Full-Body Conditioning',
    [
      'kettlebell-swing',
      'kettlebell-goblet-squat',
      'kettlebell-clean-and-press',
      'kettlebell-gorilla-row',
      'turkish-get-up',
    ],
  ],
  [
    'template-kettlebell-upper-core',
    'Kettlebell Upper & Core',
    [
      'kettlebell-floor-press',
      'single-arm-kettlebell-row',
      'kettlebell-overhead-press',
      'kettlebell-halo',
      'kettlebell-windmill',
    ],
  ],
  [
    'template-kettlebell-lower-body',
    'Kettlebell Lower Body & Hinge',
    [
      'kettlebell-swing',
      'kettlebell-romanian-deadlift',
      'double-kettlebell-front-squat',
      'kettlebell-walking-lunge',
      'kettlebell-sumo-deadlift',
    ],
  ],
];
export const STARTER_TEMPLATES: Routine[] = templates.map(
  ([id, name, ids]) => ({
    id,
    name,
    items: ids.map((exerciseId) => ({
      exerciseId,
      exerciseName: BUILTIN_EXERCISES.find((e) => e.id === exerciseId)!.name,
      target: 3,
    })),
  })
);
