import { exerciseUsesEquipment } from './exercises.ts';
import {
  BAR_WEIGHT_PRESETS,
  STANDARD_PLATES,
  calculatePlates,
  defaultBarWeight,
} from './plates.ts';
import type { ExerciseEntry, WeightUnit } from './types.ts';

export type WarmupScheme = 'standard' | 'quick';

export interface WarmupStep {
  weight: number;
  reps: number;
  percent: number | null;
  label: string;
}

export interface GenerateWarmupOptions {
  workingWeight: number;
  unit: WeightUnit;
  barWeight?: number;
  availablePlates?: readonly number[];
  scheme?: WarmupScheme;
}

interface SchemeStage {
  ratio: number;
  reps: number;
  allowEmptyBar?: boolean;
}

const SCHEMES: Record<WarmupScheme, readonly SchemeStage[]> = {
  standard: [
    { ratio: 0.4, reps: 10, allowEmptyBar: true },
    { ratio: 0.55, reps: 6 },
    { ratio: 0.7, reps: 4 },
    { ratio: 0.85, reps: 2 },
  ],
  quick: [
    { ratio: 0.5, reps: 8, allowEmptyBar: true },
    { ratio: 0.7, reps: 4 },
    { ratio: 0.85, reps: 2 },
  ],
};

function roundToStep(value: number, step: number): number {
  const rounded = Math.round(value / step) * step;
  return Math.round(rounded * 100) / 100;
}

export function defaultWarmupBarWeight(
  exercise: { equipment?: string; isBodyweight?: boolean } | null | undefined,
  unit: WeightUnit
): number {
  if (!exercise || exercise.isBodyweight) return 0;
  if (
    exerciseUsesEquipment(exercise, 'barbell') ||
    exerciseUsesEquipment(exercise, 'smith-machine')
  ) {
    return defaultBarWeight(unit);
  }
  if (exerciseUsesEquipment(exercise, 'specialty-bars')) {
    return BAR_WEIGHT_PRESETS[unit][2];
  }
  return 0;
}

function snapWarmupWeight(
  rawWeight: number,
  workingWeight: number,
  unit: WeightUnit,
  barWeight: number,
  availablePlates: readonly number[]
): number {
  if (barWeight > 0) {
    if (rawWeight <= barWeight) return barWeight;
    const breakdown = calculatePlates(rawWeight, barWeight, unit, availablePlates);
    return breakdown.valid && !breakdown.belowBar
      ? breakdown.achievableWeight
      : barWeight;
  }

  const step =
    unit === 'kg'
      ? workingWeight <= 15
        ? 1
        : 2.5
      : workingWeight <= 25
        ? 2.5
        : 5;
  const snapped = roundToStep(rawWeight, step);
  if (snapped <= 0) return step < workingWeight ? step : 0;
  if (snapped >= workingWeight) {
    const lower = Math.round((snapped - step) * 100) / 100;
    return lower > 0 && lower < workingWeight ? lower : 0;
  }
  return snapped;
}

export function generateWarmupSets({
  workingWeight,
  unit,
  barWeight = 0,
  availablePlates,
  scheme = 'standard',
}: GenerateWarmupOptions): WarmupStep[] {
  if (!Number.isFinite(workingWeight) || workingWeight <= 0) return [];
  const safeBar = Number.isFinite(barWeight) && barWeight > 0 ? barWeight : 0;
  if (safeBar > 0 && workingWeight <= safeBar) return [];

  const plates = availablePlates ?? STANDARD_PLATES[unit];
  const stages = SCHEMES[scheme];
  const steps: WarmupStep[] = [];

  for (const stage of stages) {
    const raw = workingWeight * stage.ratio;
    const target =
      stage.allowEmptyBar && safeBar > 0 && raw <= safeBar ? safeBar : raw;
    const weight = snapWarmupWeight(
      target,
      workingWeight,
      unit,
      safeBar,
      plates
    );
    if (weight <= 0 || weight >= workingWeight) continue;

    const isBarOnly = safeBar > 0 && weight === safeBar;
    const percent = isBarOnly ? null : Math.round((weight / workingWeight) * 100);
    const label = isBarOnly ? 'Empty bar' : `${percent}%`;

    const prev = steps[steps.length - 1];
    if (prev && prev.weight === weight) {
      continue;
    }
    steps.push({ weight, reps: stage.reps, percent, label });
  }

  return steps;
}

export function resolveEntryTargetWeight(
  entry: ExerciseEntry,
  lastHistoryEntry?: ExerciseEntry
): number | null {
  const firstUncompletedWorking = entry.sets.find(
    (set) => !set.completed && set.category !== 'warmup' && set.weight !== null && set.weight > 0
  );
  if (firstUncompletedWorking?.weight) return firstUncompletedWorking.weight;

  for (let i = entry.sets.length - 1; i >= 0; i -= 1) {
    const set = entry.sets[i];
    if (set.category !== 'warmup' && set.weight !== null && set.weight > 0) {
      return set.weight;
    }
  }

  if (lastHistoryEntry && lastHistoryEntry.unit === entry.unit) {
    const prevWorking = lastHistoryEntry.sets.find(
      (set) => set.completed && set.category !== 'warmup' && set.weight !== null && set.weight > 0
    );
    if (prevWorking?.weight) return prevWorking.weight;
  }

  const anyWeighted = entry.sets.find(
    (set) => set.weight !== null && set.weight > 0
  );
  if (anyWeighted?.weight) return anyWeighted.weight;

  return null;
}

export function findTargetSetForCalculator(entry: ExerciseEntry) {
  return (
    entry.sets.find((set) => !set.completed && set.category !== 'warmup') ??
    null
  );
}
