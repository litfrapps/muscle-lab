import { BUILTIN_EXERCISES, RETIRED_EXERCISES } from './builtin-exercises.ts';
import {
  MUSCLE_GROUPS,
  type CustomExerciseInput,
  type EquipmentOption,
  type Exercise,
  type MuscleGroup,
} from './types.ts';

export { BUILTIN_EXERCISES, MUSCLE_GROUPS };

const BUILTIN_EXERCISE_IDS = new Set(
  BUILTIN_EXERCISES.map((exercise) => exercise.id)
);

export function isBuiltinExerciseId(id: string): boolean {
  return BUILTIN_EXERCISE_IDS.has(id);
}

export function mergeExerciseCatalog(
  customExercises: readonly Exercise[],
  deletedBuiltinIds: ReadonlySet<string> | readonly string[] = []
): Exercise[] {
  const deleted =
    deletedBuiltinIds instanceof Set
      ? deletedBuiltinIds
      : new Set(deletedBuiltinIds);
  if (deleted.size === 0) {
    return [...customExercises, ...BUILTIN_EXERCISES];
  }
  return [
    ...customExercises,
    ...BUILTIN_EXERCISES.map((exercise) =>
      deleted.has(exercise.id)
        ? { ...exercise, archivedAt: 'deleted' }
        : exercise
    ),
  ];
}

export function importedExercise(id: string, label: string) {
  const previous = RETIRED_EXERCISES.get(id);
  const name = previous?.name ?? label;
  const key = name.toLowerCase();
  const primaryMuscle: MuscleGroup = /leg curl|deadlift/.test(key)
    ? 'Hamstrings'
    : /squat|leg press/.test(key)
      ? 'Quads'
      : /curl/.test(key)
        ? 'Biceps'
        : /press|fly/.test(key)
          ? 'Chest'
          : /row|pull/.test(key)
            ? 'Back'
            : 'Core';
  return {
    id,
    name,
    isCustom: true as const,
    archivedAt: null,
    isBodyweight: previous?.isBodyweight ?? /bodyweight/.test(key),
    primaryMuscle: previous?.primaryMuscle ?? primaryMuscle,
    secondaryMuscles: previous?.secondaryMuscles ?? [],
    equipment: previous?.equipment ?? 'Other',
  };
}

export const EQUIPMENT_OPTIONS: readonly EquipmentOption[] = [
  { id: 'flat-bench', label: 'Flat Bench' },
  { id: 'adjustable-bench', label: 'Adjustable Bench' },
  { id: 'dumbbells', label: 'Dumbbells' },
  { id: 'barbell', label: 'Barbell' },
  { id: 'kettlebell', label: 'Kettlebells' },
  { id: 'bodyweight', label: 'Bodyweight' },
  { id: 'bands', label: 'Resistance Bands' },
  { id: 'suspension-rings', label: 'Rings / Suspension' },
  { id: 'pull-up-dip', label: 'Pull-Up / Dip Station' },
  { id: 'machines', label: 'Machines' },
  { id: 'cables', label: 'Cable Machine' },
  { id: 'smith-machine', label: 'Smith Machine' },
  { id: 'plates', label: 'Weight Plates' },
  { id: 'specialty-bars', label: 'EZ / Specialty Bar' },
];

const MUSCLE_GROUP_SET = new Set<string>(MUSCLE_GROUPS);

export function exerciseUsesEquipment(
  exercise: { equipment?: string; isBodyweight?: boolean } | null | undefined,
  equipmentId: string
): boolean {
  if (!exercise) return false;
  const eq = (exercise.equipment ?? '').toLowerCase();
  switch (equipmentId) {
    case 'flat-bench':
      return (
        eq.includes('flat bench') ||
        (eq.includes('bench') &&
          !eq.includes('incline') &&
          !eq.includes('decline') &&
          !eq.includes('hyper') &&
          !eq.includes('preacher') &&
          !eq.includes('ghr') &&
          !eq.includes('nordic') &&
          !eq.includes('sissy'))
      );
    case 'adjustable-bench':
      return (
        eq.includes('incline bench') ||
        eq.includes('decline bench') ||
        eq.includes('adjustable') ||
        eq.includes('hyper bench') ||
        eq.includes('preacher bench') ||
        eq.includes('ghr bench')
      );
    case 'dumbbells':
      return eq.includes('dumbbell');
    case 'barbell':
      return eq.includes('barbell');
    case 'kettlebell':
      return eq.includes('kettlebell');
    case 'suspension-rings':
      return eq.includes('ring') || eq.includes('suspension') || eq.includes('trx');
    case 'machines':
      return eq.includes('machine');
    case 'cables':
      return eq.includes('cable');
    case 'smith-machine':
      return eq.includes('smith machine');
    case 'plates':
      return eq.includes('plate');
    case 'bodyweight':
      return eq.includes('bodyweight') || Boolean(exercise.isBodyweight);
    case 'pull-up-dip':
      return eq.includes('pull-up') || eq.includes('dip station') || eq.includes('captain');
    case 'bands':
      return eq.includes('band');
    case 'specialty-bars':
      return (
        eq.includes('ez bar') ||
        eq.includes('trap bar') ||
        eq.includes('safety squat') ||
        eq.includes('landmine') ||
        eq.includes('wrist roller')
      );
    default:
      return eq.includes(equipmentId.toLowerCase());
  }
}

function normalizeSearchText(value: string): string {
  return value.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

function damerauLevenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  let prev2 = new Array<number>(n + 1).fill(0);
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  let curr = new Array<number>(n + 1).fill(0);

  for (let i = 1; i <= m; i++) {
    curr[0] = i;
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let val = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        val = Math.min(val, prev2[j - 2] + 1);
      }
      curr[j] = val;
    }
    const tmp = prev2;
    prev2 = prev;
    prev = curr;
    curr = tmp;
  }
  return prev[n];
}

interface SearchableExercise {
  name?: string;
  primaryMuscle?: string;
  secondaryMuscles?: readonly string[];
  equipment?: string;
  aliases?: readonly string[];
}

interface PrecomputedSearch {
  fieldsLower: string[];
  spaced: string;
  collapsed: string;
  words: string[];
}

const searchCache = new WeakMap<SearchableExercise, PrecomputedSearch>();

function getPrecomputedSearch(exercise: SearchableExercise): PrecomputedSearch {
  const cached = searchCache.get(exercise);
  if (cached) return cached;
  const fields = [
    exercise.name ?? '',
    exercise.primaryMuscle ?? '',
    ...(exercise.secondaryMuscles ?? []),
    exercise.equipment ?? '',
    ...(exercise.aliases ?? []),
  ];
  const fieldsLower = fields.map((f) => f.toLowerCase());
  const spaced = fields.map(normalizeSearchText).filter(Boolean).join(' ');
  const collapsed = fieldsLower
    .map((f) => f.replace(/[^\p{L}\p{N}]/gu, ''))
    .join(' ');
  const words = spaced.split(' ').filter(Boolean);
  const entry = { fieldsLower, spaced, collapsed, words };
  searchCache.set(exercise, entry);
  return entry;
}

export function matchesExerciseSearch(
  exercise: SearchableExercise | null | undefined,
  query: string
): boolean {
  const rawQuery = query.trim().toLowerCase();
  if (!rawQuery) return true;
  if (!exercise) return false;

  const { fieldsLower, spaced, collapsed, words } =
    getPrecomputedSearch(exercise);

  const tokens = normalizeSearchText(rawQuery).split(' ').filter(Boolean);
  if (tokens.length === 0) {
    return fieldsLower.some((f) => f.includes(rawQuery));
  }

  return tokens.every((token) => {
    if (spaced.includes(token) || collapsed.includes(token)) return true;

    const maxDist = token.length >= 7 ? 2 : token.length >= 4 ? 1 : 0;
    if (maxDist === 0) return false;

    return words.some(
      (word) =>
        Math.abs(word.length - token.length) <= maxDist &&
        damerauLevenshtein(token, word) <= maxDist
    );
  });
}

export function isBodyweightExercise(
  exercise?: {
    id?: string;
    name?: string;
    isBodyweight?: boolean;
  } | null,
  catalog: readonly Exercise[] = BUILTIN_EXERCISES
): boolean {
  if (!exercise) return false;
  if (typeof exercise.isBodyweight === 'boolean') return exercise.isBodyweight;
  const match = catalog.find(
    (e) =>
      (exercise.id && e.id === exercise.id) ||
      (exercise.name && e.name.toLowerCase() === exercise.name.toLowerCase())
  );
  if (match) return match.isBodyweight;
  const name = (exercise.name ?? '').toLowerCase();
  if (name.includes('weighted')) return false;
  return (
    name.includes('(bodyweight)') ||
    name.startsWith('bodyweight ') ||
    name === 'dragon flag'
  );
}

interface ExerciseFilterOptions {
  query?: string;
  muscleGroup?: MuscleGroup | null;
  equipmentIds?: readonly string[];
  favoritesOnly?: boolean;
  favoriteIds?: ReadonlySet<string>;
  includeArchived?: boolean;
}

export function filterExercises(
  exercises: readonly Exercise[],
  options: ExerciseFilterOptions = {}
): Exercise[] {
  const {
    query = '',
    muscleGroup = null,
    equipmentIds = [],
    favoritesOnly = false,
    favoriteIds,
    includeArchived = false,
  } = options;

  const filtered = exercises.filter((exercise) => {
    if (!includeArchived && exercise.archivedAt !== null) return false;
    if (muscleGroup && exercise.primaryMuscle !== muscleGroup) return false;
    if (
      equipmentIds.length > 0 &&
      !equipmentIds.some((equipmentId) => exerciseUsesEquipment(exercise, equipmentId))
    ) {
      return false;
    }
    if (favoritesOnly && (!favoriteIds || !favoriteIds.has(exercise.id))) return false;
    return matchesExerciseSearch(exercise, query);
  });

  if (!favoriteIds || favoriteIds.size === 0) {
    return filtered;
  }

  return filtered.sort((a, b) => {
    const aFav = favoriteIds.has(a.id) ? 0 : 1;
    const bFav = favoriteIds.has(b.id) ? 0 : 1;
    return aFav - bFav;
  });
}

export function validateCustomExerciseInput(
  input: CustomExerciseInput
): CustomExerciseInput {
  const name = input.name.trim();
  if (!name) {
    throw new Error('Exercise name is required.');
  }
  if (!MUSCLE_GROUP_SET.has(input.primaryMuscle)) {
    throw new Error(`Invalid Primary Muscle: ${String(input.primaryMuscle)}`);
  }

  const secondarySet = new Set<MuscleGroup>();
  for (const muscle of input.secondaryMuscles) {
    if (muscle !== input.primaryMuscle && MUSCLE_GROUP_SET.has(muscle)) {
      secondarySet.add(muscle);
    }
  }

  const trimmedEquipment = input.equipment.trim();
  const equipment = trimmedEquipment || (input.isBodyweight ? 'Bodyweight' : 'Other');

  return {
    name,
    primaryMuscle: input.primaryMuscle,
    secondaryMuscles: [...secondarySet],
    equipment,
    isBodyweight: Boolean(input.isBodyweight),
  };
}
