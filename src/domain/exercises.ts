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

const PRIMARY_EQUIPMENT_IDS = [
  'barbell',
  'dumbbells',
  'cables',
  'machines',
  'smith-machine',
  'kettlebell',
  'bodyweight',
  'suspension-rings',
  'pull-up-dip',
  'bands',
  'plates',
  'specialty-bars',
] as const;

const SUPPORT_EQUIPMENT_IDS = ['flat-bench', 'adjustable-bench'] as const;

const MOVEMENT_PATTERN_STEMS = [
  ['press', 'press'],
  ['flye', 'fly'],
  ['fly', 'fly'],
  ['pulldown', 'pulldown'],
  ['pullover', 'pullover'],
  ['pushdown', 'pushdown'],
  ['pull', 'pull'],
  ['row', 'row'],
  ['curl', 'curl'],
  ['extension', 'extension'],
  ['squat', 'squat'],
  ['lunge', 'lunge'],
  ['split', 'lunge'],
  ['deadlift', 'hinge'],
  ['rdl', 'hinge'],
  ['hinge', 'hinge'],
  ['raise', 'raise'],
  ['shrug', 'shrug'],
  ['dip', 'dip'],
  ['calf', 'calf'],
  ['crunch', 'core'],
  ['plank', 'core'],
  ['thrust', 'thrust'],
  ['bridge', 'thrust'],
  ['kickback', 'kickback'],
] as const;

function extractCustomEquipmentTokens(equipment: string): Set<string> {
  const tokens = new Set<string>();
  for (const part of equipment.split(/[,/|]+/)) {
    const normalized = normalizeSearchText(part);
    if (normalized && normalized !== 'other') {
      tokens.add(normalized);
    }
  }
  return tokens;
}

function matchesMovementStem(word: string, stem: string): boolean {
  return (
    word.startsWith(stem) ||
    (stem.endsWith('e') && word.startsWith(`${stem.slice(0, -1)}ing`)) ||
    (stem === 'calf' && word === 'calves')
  );
}

function extractMovementPatterns(name: string): Set<string> {
  const patterns = new Set<string>();
  const words = normalizeSearchText(name).split(' ').filter(Boolean);
  for (const word of words) {
    for (const [stem, group] of MOVEMENT_PATTERN_STEMS) {
      if (matchesMovementStem(word, stem)) {
        patterns.add(group);
        break;
      }
    }
  }
  return patterns;
}

export interface SimilarExerciseMatch {
  exercise: Exercise;
  score: number;
  reasons: string[];
}

export interface SimilarExerciseOptions {
  excludeIds?: ReadonlySet<string>;
  favoriteIds?: ReadonlySet<string>;
  limit?: number;
}

export function rankSimilarExercises(
  source: Exercise,
  candidates: readonly Exercise[],
  options: SimilarExerciseOptions = {}
): SimilarExerciseMatch[] {
  const { excludeIds, favoriteIds, limit = 8 } = options;
  const sourceSecondary = new Set(source.secondaryMuscles);
  const sourcePrimaryEquip = new Set(
    PRIMARY_EQUIPMENT_IDS.filter((id) => exerciseUsesEquipment(source, id))
  );
  const sourceSupportEquip = new Set(
    SUPPORT_EQUIPMENT_IDS.filter((id) => exerciseUsesEquipment(source, id))
  );
  const sourceRawEquip = extractCustomEquipmentTokens(source.equipment);
  const sourceEquipNorm = normalizeSearchText(source.equipment);
  const sourcePatterns = extractMovementPatterns(source.name);

  const scored: SimilarExerciseMatch[] = [];

  for (const candidate of candidates) {
    if (candidate.archivedAt !== null) continue;
    if (candidate.id === source.id) continue;
    if (excludeIds?.has(candidate.id)) continue;

    const samePrimary = candidate.primaryMuscle === source.primaryMuscle;
    const sharedSecondary = candidate.secondaryMuscles.filter((m) =>
      sourceSecondary.has(m)
    );
    const crossMuscle =
      !samePrimary &&
      (sourceSecondary.has(candidate.primaryMuscle) ||
        candidate.secondaryMuscles.includes(source.primaryMuscle));

    if (!samePrimary && !crossMuscle) continue;

    let score = 0;
    const reasons: string[] = [];

    if (samePrimary) {
      score += 50;
      reasons.push(candidate.primaryMuscle);
    } else if (crossMuscle) {
      score += 18;
      reasons.push(candidate.primaryMuscle);
    }

    if (sharedSecondary.length > 0) {
      score += Math.min(30, sharedSecondary.length * 15);
      if (reasons.length < 3) {
        reasons.push(`+${sharedSecondary[0]}`);
      }
    }

    const candEquipNorm = normalizeSearchText(candidate.equipment);
    const exactEquip =
      sourceEquipNorm.length > 0 &&
      sourceEquipNorm !== 'other' &&
      candEquipNorm === sourceEquipNorm;

    const sharedPrimaryEquip = PRIMARY_EQUIPMENT_IDS.some(
      (id) => sourcePrimaryEquip.has(id) && exerciseUsesEquipment(candidate, id)
    );
    const candRawEquip = extractCustomEquipmentTokens(candidate.equipment);
    const sharedCustomEquip = [...sourceRawEquip].some((tok) =>
      candRawEquip.has(tok)
    );
    const sharedSupportEquip = SUPPORT_EQUIPMENT_IDS.some(
      (id) => sourceSupportEquip.has(id) && exerciseUsesEquipment(candidate, id)
    );

    if (exactEquip) {
      score += 24;
      reasons.push('Same equipment');
    } else if (sharedPrimaryEquip || sharedCustomEquip) {
      score += 20;
      reasons.push('Similar equipment');
    } else if (sharedSupportEquip) {
      score += 8;
    }

    if (candidate.isBodyweight === source.isBodyweight) {
      score += 6;
    }

    const candPatterns = extractMovementPatterns(candidate.name);
    let patternMatches = 0;
    for (const pattern of sourcePatterns) {
      if (candPatterns.has(pattern)) patternMatches += 1;
    }
    if (patternMatches > 0) {
      score += Math.min(20, patternMatches * 14);
    }

    if (favoriteIds?.has(candidate.id)) {
      score += 4;
    }

    scored.push({
      exercise: candidate,
      score,
      reasons: reasons.slice(0, 3),
    });
  }

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.exercise.name.localeCompare(b.exercise.name);
  });

  return limit > 0 ? scored.slice(0, limit) : scored;
}
