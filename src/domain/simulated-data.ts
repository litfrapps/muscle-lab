import { validateBackup, type Backup } from './backup.ts';
import { BUILTIN_EXERCISES } from './exercises.ts';
import type { BodyMeasurementEntry } from './measurements.ts';
import { cloneAvailablePlates } from './plates.ts';
import { convertWeight } from './progression.ts';
import type { Routine } from './routines.ts';
import {
  DEFAULT_SETTINGS,
  type AppSettings,
  type Exercise,
  type ExerciseEntry,
  type Session,
  type SessionSet,
  type SetCategory,
  type WeightUnit,
} from './types.ts';

type TrendKind = 'progressing' | 'plateau' | 'declining';

interface ExercisePlan {
  id: string;
  target: number;
  baseWeightKg: number;
  endWeightKg: number;
  baseReps: number;
  trend: TrendKind;
  hasWarmup?: boolean;
  includeFailure?: boolean;
  includeDropset?: boolean;
}

const CUSTOM_ACTIVE_EXERCISE: Exercise = {
  id: 'custom-sim-chest-supported-tbar',
  name: 'Chest-Supported T-Bar Row',
  primaryMuscle: 'Back',
  secondaryMuscles: ['Biceps'],
  equipment: 'T-Bar Row Machine',
  isBodyweight: false,
  archivedAt: null,
  isCustom: true,
};

const CUSTOM_ARCHIVED_EXERCISE_BASE = {
  id: 'custom-sim-cable-y-raise',
  name: 'Cable Y-Raise',
  primaryMuscle: 'Shoulders' as const,
  secondaryMuscles: [] as const,
  equipment: 'Cable Machine',
  isBodyweight: false,
  isCustom: true as const,
};

const DELETED_BUILTIN_IDS = ['pec-deck-fly'] as const;

const FAVORITE_EXERCISE_IDS = [
  'flat-barbell-bench-press',
  'barbell-squat',
  'pull-ups',
  'hip-thrust',
  'barbell-row',
] as const;

const REST_DURATIONS: Record<string, number> = {
  'flat-barbell-bench-press': 150,
  'barbell-squat': 180,
  'lateral-raises': 60,
};

const EXERCISE_NOTES: Record<string, string> = {
  'flat-barbell-bench-press': 'Paused the first rep of each set.',
  'barbell-squat': 'Rack position 6. Rest three minutes between top sets.',
  'overhead-press': 'Hold current load until all three sets feel crisp.',
  'hip-thrust': 'Hold each lockout for a full two-second squeeze.',
  'hammer-curl': 'Keep elbows pinned at sides without torso swing.',
};

const UPPER_A_PLAN: readonly ExercisePlan[] = [
  {
    id: 'flat-barbell-bench-press',
    target: 4,
    baseWeightKg: 70,
    endWeightKg: 87.5,
    baseReps: 8,
    trend: 'progressing',
    hasWarmup: true,
    includeFailure: true,
  },
  {
    id: 'barbell-row',
    target: 4,
    baseWeightKg: 72.5,
    endWeightKg: 65,
    baseReps: 8,
    trend: 'declining',
    hasWarmup: true,
  },
  {
    id: 'pull-ups',
    target: 3,
    baseWeightKg: 0,
    endWeightKg: 0,
    baseReps: 7,
    trend: 'progressing',
    includeFailure: true,
  },
  {
    id: 'overhead-press',
    target: 3,
    baseWeightKg: 42.5,
    endWeightKg: 42.5,
    baseReps: 8,
    trend: 'plateau',
  },
  {
    id: 'tricep-pushdown',
    target: 3,
    baseWeightKg: 25,
    endWeightKg: 32.5,
    baseReps: 11,
    trend: 'progressing',
    includeDropset: true,
  },
  {
    id: 'dumbbell-curl',
    target: 2,
    baseWeightKg: 12.5,
    endWeightKg: 16,
    baseReps: 11,
    trend: 'progressing',
  },
];

const LOWER_A_PLAN: readonly ExercisePlan[] = [
  {
    id: 'barbell-squat',
    target: 4,
    baseWeightKg: 95,
    endWeightKg: 117.5,
    baseReps: 6,
    trend: 'progressing',
    hasWarmup: true,
  },
  {
    id: 'romanian-deadlift',
    target: 3,
    baseWeightKg: 85,
    endWeightKg: 102.5,
    baseReps: 8,
    trend: 'progressing',
    hasWarmup: true,
  },
  {
    id: 'leg-extension',
    target: 3,
    baseWeightKg: 50,
    endWeightKg: 65,
    baseReps: 12,
    trend: 'progressing',
    includeDropset: true,
  },
  {
    id: 'standing-calf-raise',
    target: 3,
    baseWeightKg: 70,
    endWeightKg: 87.5,
    baseReps: 14,
    trend: 'progressing',
  },
  {
    id: 'cable-crunch',
    target: 3,
    baseWeightKg: 35,
    endWeightKg: 45,
    baseReps: 15,
    trend: 'progressing',
  },
];

const UPPER_B_PLAN: readonly ExercisePlan[] = [
  {
    id: 'flat-barbell-bench-press',
    target: 3,
    baseWeightKg: 65,
    endWeightKg: 80,
    baseReps: 10,
    trend: 'progressing',
    hasWarmup: true,
  },
  {
    id: 'lat-pulldown',
    target: 4,
    baseWeightKg: 55,
    endWeightKg: 67.5,
    baseReps: 10,
    trend: 'progressing',
  },
  {
    id: 'custom-sim-chest-supported-tbar',
    target: 3,
    baseWeightKg: 42.5,
    endWeightKg: 55,
    baseReps: 10,
    trend: 'progressing',
  },
  {
    id: 'cable-flyes',
    target: 3,
    baseWeightKg: 12.5,
    endWeightKg: 17.5,
    baseReps: 13,
    trend: 'progressing',
    includeFailure: true,
  },
  {
    id: 'lateral-raises',
    target: 3,
    baseWeightKg: 8,
    endWeightKg: 12,
    baseReps: 14,
    trend: 'progressing',
    includeDropset: true,
  },
  {
    id: 'hammer-curl',
    target: 2,
    baseWeightKg: 14,
    endWeightKg: 14,
    baseReps: 11,
    trend: 'plateau',
  },
  {
    id: 'dumbbell-shrug',
    target: 2,
    baseWeightKg: 26,
    endWeightKg: 34,
    baseReps: 13,
    trend: 'progressing',
  },
];

const LOWER_B_PLAN: readonly ExercisePlan[] = [
  {
    id: 'hip-thrust',
    target: 4,
    baseWeightKg: 105,
    endWeightKg: 135,
    baseReps: 9,
    trend: 'progressing',
    hasWarmup: true,
  },
  {
    id: 'leg-press',
    target: 4,
    baseWeightKg: 140,
    endWeightKg: 175,
    baseReps: 11,
    trend: 'progressing',
  },
  {
    id: 'seated-leg-curl',
    target: 3,
    baseWeightKg: 57.5,
    endWeightKg: 50,
    baseReps: 11,
    trend: 'declining',
  },
  {
    id: 'seated-calf-raise',
    target: 3,
    baseWeightKg: 45,
    endWeightKg: 57.5,
    baseReps: 15,
    trend: 'progressing',
  },
  {
    id: 'hanging-leg-raise',
    target: 3,
    baseWeightKg: 0,
    endWeightKg: 0,
    baseReps: 10,
    trend: 'progressing',
    includeFailure: true,
  },
  {
    id: 'wrist-curl',
    target: 2,
    baseWeightKg: 17.5,
    endWeightKg: 22.5,
    baseReps: 15,
    trend: 'progressing',
  },
];

interface RoutineSpec {
  id: string;
  name: string;
  dayOffset: number;
  baseDurationMinutes: number;
  plan: readonly ExercisePlan[];
}

const ROUTINE_SPECS: readonly RoutineSpec[] = [
  {
    id: 'sim-r-upper-a',
    name: 'Upper A',
    dayOffset: 0,
    baseDurationMinutes: 58,
    plan: UPPER_A_PLAN,
  },
  {
    id: 'sim-r-lower-a',
    name: 'Lower A',
    dayOffset: 1,
    baseDurationMinutes: 54,
    plan: LOWER_A_PLAN,
  },
  {
    id: 'sim-r-upper-b',
    name: 'Upper B',
    dayOffset: 3,
    baseDurationMinutes: 61,
    plan: UPPER_B_PLAN,
  },
  {
    id: 'sim-r-lower-b',
    name: 'Lower B',
    dayOffset: 4,
    baseDurationMinutes: 52,
    plan: LOWER_B_PLAN,
  },
];

const BUILTIN_BY_ID = new Map(BUILTIN_EXERCISES.map((ex) => [ex.id, ex]));

function roundHalf(value: number): number {
  return Math.round(value * 2) / 2;
}

function roundTenth(value: number): number {
  return Math.round(value * 10) / 10;
}

function startOfLocalWeek(now: Date): Date {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const offset = (start.getDay() + 6) % 7;
  start.setDate(start.getDate() - offset);
  return start;
}

function addLocalDays(base: Date, days: number, hours: number, minutes: number): Date {
  return new Date(
    base.getFullYear(),
    base.getMonth(),
    base.getDate() + days,
    hours,
    minutes,
    0,
    0
  );
}

function resolveExercise(id: string): Exercise {
  if (id === CUSTOM_ACTIVE_EXERCISE.id) return CUSTOM_ACTIVE_EXERCISE;
  const builtin = BUILTIN_BY_ID.get(id);
  if (!builtin) {
    throw new Error(`Unknown simulated exercise ID: ${id}`);
  }
  return builtin;
}

function toDisplayWeight(weightKg: number, unit: WeightUnit): number {
  if (weightKg <= 0) return 0;
  return unit === 'kg' ? roundHalf(weightKg) : convertWeight(roundHalf(weightKg), 'kg', 'lbs');
}

function computeLoadAndReps(
  spec: ExercisePlan,
  isBodyweight: boolean,
  progress: number,
  weekIndex: number
): { weightKg: number; reps: number } {
  if (isBodyweight) {
    const reps =
      spec.trend === 'progressing'
        ? Math.round(spec.baseReps + progress * 4)
        : spec.trend === 'declining'
          ? Math.max(4, Math.round(spec.baseReps - progress * 2))
          : spec.baseReps;
    return { weightKg: 0, reps };
  }

  if (spec.trend === 'plateau') {
    return { weightKg: spec.baseWeightKg, reps: spec.baseReps };
  }

  if (spec.trend === 'declining') {
    // Hold steady early, then dip in the final 4 weeks so Overload Radar flags Declining.
    const dipRatio = Math.max(0, (progress - 0.55) / 0.45);
    const weightKg = roundHalf(
      spec.baseWeightKg + (spec.endWeightKg - spec.baseWeightKg) * dipRatio
    );
    const reps = Math.max(5, spec.baseReps - (dipRatio > 0.5 ? 1 : 0));
    return { weightKg, reps };
  }

  // Smooth progressive overload with small realistic wave in reps.
  const weightKg = roundHalf(
    spec.baseWeightKg + (spec.endWeightKg - spec.baseWeightKg) * progress
  );
  const repWave = weekIndex % 3 === 2 ? 1 : 0;
  return { weightKg, reps: spec.baseReps + repWave };
}

function buildSetsForEntry(
  entryId: string,
  spec: ExercisePlan,
  exercise: Exercise,
  unit: WeightUnit,
  progress: number,
  weekIndex: number,
  isLatestUpperA: boolean,
  isLatestUpperB: boolean
): SessionSet[] {
  const { weightKg, reps } = computeLoadAndReps(
    spec,
    exercise.isBodyweight,
    progress,
    weekIndex
  );
  const sets: SessionSet[] = [];
  let order = 1;

  const pushSet = (wKg: number, r: number, category: SetCategory) => {
    sets.push({
      id: `${entryId}-set-${order}`,
      exerciseEntryId: entryId,
      setOrder: order,
      weight: exercise.isBodyweight ? 0 : toDisplayWeight(wKg, unit),
      reps: r,
      category,
      completed: true,
    });
    order += 1;
  };

  if (spec.hasWarmup && !exercise.isBodyweight) {
    pushSet(roundHalf(weightKg * 0.6), Math.max(5, reps - 2), 'warmup');
  }

  // Ensure Flat Barbell Bench Press covers all 5 rep brackets (1-3, 4-6, 7-10, 11-15, 16+)
  // and fires both a 1RM PR (heavy 2-rep set) and a Rep PR in recent sessions.
  if (spec.id === 'flat-barbell-bench-press' && isLatestUpperA) {
    pushSet(roundHalf(weightKg + 12.5), 2, 'working'); // 1-3 bracket + 1RM PR
    pushSet(roundHalf(weightKg + 5), 5, 'working'); // 4-6 bracket
    pushSet(roundHalf(weightKg + 2.5), 8, 'failure'); // 7-10 bracket + Rep PR
    pushSet(roundHalf(weightKg - 10), 12, 'working'); // 11-15 bracket
    pushSet(roundHalf(weightKg - 22.5), 17, 'dropset'); // 16+ bracket
    return sets;
  }

  if (spec.id === 'flat-barbell-bench-press' && isLatestUpperB) {
    pushSet(roundHalf(weightKg - 2.5), 10, 'working');
    pushSet(roundHalf(weightKg - 7.5), 13, 'working');
    pushSet(roundHalf(weightKg - 20), 16, 'dropset');
    return sets;
  }

  for (let i = 0; i < spec.target; i += 1) {
    const isLast = i === spec.target - 1;
    let category: SetCategory = 'working';
    let setWeightKg = weightKg;
    let setReps = Math.max(1, reps - (i === spec.target - 1 && spec.target >= 4 ? 1 : 0));

    if (isLast && spec.includeFailure && weekIndex % 2 === 1) {
      category = 'failure';
      setReps = reps;
    } else if (isLast && spec.includeDropset && !exercise.isBodyweight && weekIndex % 2 === 0) {
      category = 'dropset';
      setWeightKg = roundHalf(weightKg * 0.78);
      setReps = reps + 3;
    }

    pushSet(setWeightKg, setReps, category);
  }

  return sets;
}

function buildBodyMeasurements(now: Date): BodyMeasurementEntry[] {
  const count = 14;
  const entries: BodyMeasurementEntry[] = [];
  const todayMidnight = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate()
  );

  for (let i = 0; i < count; i += 1) {
    const t = i / (count - 1);
    const daysBack = (count - 1 - i) * 7;
    let measured = addLocalDays(todayMidnight, -daysBack, 7, 30);
    if (measured.getTime() > now.getTime()) {
      measured = new Date(now.getTime() - 15 * 60_000);
    }

    const wave = i % 3 === 1 ? 0.1 : i % 3 === 2 ? -0.1 : 0;
    const isFirst = i === 0;
    const isLast = i === count - 1;

    entries.push({
      id: `sim-bm-${i + 1}`,
      measuredAt: measured.toISOString(),
      bodyweightKg: roundTenth(78.4 - 1.4 * t + wave),
      bodyFatPercent: roundTenth(18.6 - 1.8 * t),
      measurementsCm: {
        neck: roundTenth(38.1 + 0.3 * t),
        shoulders: roundTenth(117.2 + 2.4 * t),
        chest: roundTenth(101.4 + 1.9 * t),
        waist: roundTenth(86.2 - 2.8 * t),
        hips: roundTenth(99.3 - 1.0 * t),
        bicepLeftRelaxed: roundTenth(31.8 + 1.0 * t),
        bicepRightRelaxed: roundTenth(32.3 + 0.8 * t), // right-leaning symmetry
        bicepLeft: roundTenth(34.6 + 1.2 * t),
        bicepRight: roundTenth(35.2 + 0.9 * t), // right-leaning symmetry
        forearmLeft: roundTenth(28.7 + 0.7 * t),
        forearmRight: roundTenth(29.1 + 0.5 * t), // right-leaning symmetry
        forearmLeftFlexed: roundTenth(30.1 + 0.8 * t),
        forearmRightFlexed: roundTenth(30.6 + 0.6 * t),
        thighLeft: roundTenth(56.8 + 1.4 * t), // left-leaning symmetry
        thighRight: roundTenth(56.3 + 1.6 * t),
        thighLeftFlexed: roundTenth(58.6 + 1.6 * t), // left-leaning symmetry
        thighRightFlexed: roundTenth(58.1 + 1.8 * t),
        calfLeft: roundTenth(37.3 + 0.7 * t),
        calfRight: isLast ? 38.0 : roundTenth(37.6 + 0.4 * t), // even symmetry on latest
        calfLeftFlexed: roundTenth(38.6 + 0.8 * t),
        calfRightFlexed: isLast ? 39.4 : roundTenth(38.9 + 0.5 * t), // even symmetry on latest
      },
      note: isFirst
        ? 'Baseline morning check-in before training block.'
        : isLast
          ? 'Latest check-in. Calves measured even on both sides.'
          : i === 7
            ? 'Mid-block check-in. Waist trending down while strength climbs.'
            : '',
    });
  }

  return entries.reverse();
}

export function createSimulatedBackup(
  baseSettings: AppSettings = DEFAULT_SETTINGS,
  now: Date = new Date()
): Backup {
  const unit: WeightUnit = baseSettings.preferredUnit;
  const currentWeekMonday = startOfLocalWeek(now);
  const nowMs = now.getTime();
  const currentWeekMondayMs = currentWeekMonday.getTime();

  // Build 13 calendar weeks (weeks 0..12) so the trailing 12-week heatmap is always full
  // and the current Mon-Sun week always has at least one completed session (even on Monday morning).
  const TOTAL_WEEKS = 13;

  interface ScheduledSlot {
    weekIndex: number;
    routineIndex: number;
    spec: RoutineSpec;
    startedAt: Date;
    completedAt: Date;
    durationSeconds: number;
  }

  const slots: ScheduledSlot[] = [];

  for (let weekIndex = 0; weekIndex < TOTAL_WEEKS; weekIndex += 1) {
    const weeksFromCurrent = TOTAL_WEEKS - 1 - weekIndex;
    const weekMonday = addLocalDays(currentWeekMonday, -weeksFromCurrent * 7, 0, 0);
    const shiftSat = weekIndex < TOTAL_WEEKS - 1 && weekIndex % 3 === 2;

    for (let routineIndex = 0; routineIndex < ROUTINE_SPECS.length; routineIndex += 1) {
      const spec = ROUTINE_SPECS[routineIndex];
      const dayOffset =
        shiftSat && routineIndex === 3
          ? 5
          : shiftSat && routineIndex === 2
            ? 4
            : shiftSat && routineIndex === 1
              ? 2
              : spec.dayOffset;
      const durationSeconds =
        (spec.baseDurationMinutes + ((weekIndex + routineIndex) % 5) * 2) * 60;

      const startHour = dayOffset === 5 ? 8 : 18;
      const startMinute = (weekIndex * 7 + routineIndex * 11) % 30;
      let startedAt = addLocalDays(weekMonday, dayOffset, startHour, startMinute);
      let completedAt = new Date(startedAt.getTime() + durationSeconds * 1000);

      const isCurrentWeekMondayUpperA =
        weekIndex === TOTAL_WEEKS - 1 && routineIndex === 0;

      if (completedAt.getTime() > nowMs) {
        if (isCurrentWeekMondayUpperA) {
          // Guarantee at least one completed session inside the current Mon-Sun week.
          const boundedDuration = Math.min(
            durationSeconds,
            Math.floor((nowMs - currentWeekMondayMs) / 1000)
          );
          completedAt = new Date(nowMs);
          startedAt = new Date(nowMs - boundedDuration * 1000);
          slots.push({
            weekIndex,
            routineIndex,
            spec,
            startedAt,
            completedAt,
            durationSeconds: boundedDuration,
          });
        }
        continue;
      }

      slots.push({
        weekIndex,
        routineIndex,
        spec,
        startedAt,
        completedAt,
        durationSeconds,
      });
    }
  }

  // Find the most recent Upper A and Upper B slots for PR & 5-rep-bracket showcase.
  let latestUpperAIdx = -1;
  let latestUpperBIdx = -1;
  for (let i = slots.length - 1; i >= 0; i -= 1) {
    if (latestUpperAIdx === -1 && slots[i].routineIndex === 0) {
      latestUpperAIdx = i;
    }
    if (latestUpperBIdx === -1 && slots[i].routineIndex === 2) {
      latestUpperBIdx = i;
    }
    if (latestUpperAIdx !== -1 && latestUpperBIdx !== -1) break;
  }

  const sessions: Session[] = slots.map((slot, slotIdx) => {
    const sessionId = `sim-session-${slotIdx + 1}`;
    const progress =
      slots.length <= 1 ? 1 : slotIdx / (slots.length - 1);
    const isLatestUpperA = slotIdx === latestUpperAIdx;
    const isLatestUpperB = slotIdx === latestUpperBIdx;

    const entries: ExerciseEntry[] = slot.spec.plan.map((planItem, entryOrder) => {
      const exercise = resolveExercise(planItem.id);
      const entryId = `${sessionId}-entry-${entryOrder + 1}`;
      const savedNote = EXERCISE_NOTES[planItem.id];
      return {
        id: entryId,
        sessionId,
        exerciseId: exercise.id,
        exerciseName: exercise.name,
        unit,
        entryOrder,
        ...(savedNote && slotIdx >= slots.length - 8 ? { note: savedNote } : {}),
        sets: buildSetsForEntry(
          entryId,
          planItem,
          exercise,
          unit,
          progress,
          slot.weekIndex,
          isLatestUpperA,
          isLatestUpperB
        ),
      };
    });

    return {
      id: sessionId,
      status: 'completed',
      startedAt: slot.startedAt.toISOString(),
      completedAt: slot.completedAt.toISOString(),
      durationSeconds: slot.durationSeconds,
      note: isLatestUpperA
        ? 'Felt snappy on bench. Hit a heavy double and full back-off pyramid.'
        : '',
      routineName: slot.spec.name,
      entries,
    };
  });

  // Return newest first, matching repository order.
  sessions.reverse();

  const routines: Routine[] = ROUTINE_SPECS.map((spec) => ({
    id: spec.id,
    name: spec.name,
    items: spec.plan.map((item) => ({
      exerciseId: item.id,
      exerciseName: resolveExercise(item.id).name,
      target: item.target,
    })),
  }));

  const archivedAt = new Date(nowMs - 21 * 86_400_000).toISOString();
  const customExercises: Exercise[] = [
    CUSTOM_ACTIVE_EXERCISE,
    {
      ...CUSTOM_ARCHIVED_EXERCISE_BASE,
      secondaryMuscles: [...CUSTOM_ARCHIVED_EXERCISE_BASE.secondaryMuscles],
      archivedAt,
    },
  ];

  const inheritedSettings: AppSettings = {
    ...baseSettings,
    lastBackupAt: null,
    availablePlates: cloneAvailablePlates(baseSettings.availablePlates),
  };

  return validateBackup({
    app: 'Muscle Lab',
    version: 2,
    exportedAt: now.toISOString(),
    settings: inheritedSettings,
    customExercises,
    favoriteExerciseIds: [...FAVORITE_EXERCISE_IDS],
    deletedBuiltinExerciseIds: [...DELETED_BUILTIN_IDS],
    restDurations: { ...REST_DURATIONS },
    exerciseNotes: { ...EXERCISE_NOTES },
    routines,
    sessions,
    bodyMeasurements: buildBodyMeasurements(now),
    importKeys: [],
  });
}
