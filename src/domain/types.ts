export const MUSCLE_GROUPS = [
  'Chest',
  'Back',
  'Shoulders',
  'Biceps',
  'Triceps',
  'Quads',
  'Hamstrings',
  'Glutes',
  'Calves',
  'Core',
  'Traps',
  'Forearms',
  'Neck',
] as const;

export type MuscleGroup = (typeof MUSCLE_GROUPS)[number];

export type WeightUnit = 'kg' | 'lbs';

export interface AppSettings {
  preferredUnit: WeightUnit;
  defaultRestSeconds: number;
  soundEnabled: boolean;
  hapticsEnabled: boolean;
}

export const DEFAULT_SETTINGS: AppSettings = {
  preferredUnit: 'kg',
  defaultRestSeconds: 120,
  soundEnabled: true,
  hapticsEnabled: true,
};

export interface Exercise {
  id: string;
  name: string;
  primaryMuscle: MuscleGroup;
  secondaryMuscles: MuscleGroup[];
  equipment: string;
  isBodyweight: boolean;
  aliases?: string[];
  isCustom: boolean;
  archivedAt: string | null;
}

export interface CustomExerciseInput {
  name: string;
  primaryMuscle: MuscleGroup;
  secondaryMuscles: MuscleGroup[];
  equipment: string;
  isBodyweight: boolean;
}

export interface EquipmentOption {
  id: string;
  label: string;
}
