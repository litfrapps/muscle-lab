import { defaultAvailablePlates, type AvailablePlates } from './plates.ts';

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
export type MeasurementUnit = 'cm' | 'in';

export const AUTO_START_REST_MODES = ['all', 'working_only', 'manual'] as const;
export type AutoStartRestMode = (typeof AUTO_START_REST_MODES)[number];

export interface AppSettings {
  preferredUnit: WeightUnit;
  defaultRestSeconds: number;
  soundEnabled: boolean;
  hapticsEnabled: boolean;
  showSetDeleteButton: boolean;
  keepScreenAwake: boolean;
  autoStartRestMode: AutoStartRestMode;
  measurementUnit: MeasurementUnit;
  lastBackupAt: string | null;
  availablePlates: AvailablePlates;
}

export const DEFAULT_SETTINGS: AppSettings = {
  preferredUnit: 'kg',
  defaultRestSeconds: 120,
  soundEnabled: true,
  hapticsEnabled: true,
  showSetDeleteButton: false,
  keepScreenAwake: false,
  autoStartRestMode: 'all',
  measurementUnit: 'cm',
  lastBackupAt: null,
  availablePlates: defaultAvailablePlates(),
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

export const SET_CATEGORIES = [
  'working',
  'warmup',
  'failure',
  'dropset',
] as const;

export type SetCategory = (typeof SET_CATEGORIES)[number];

export type SessionStatus = 'in_progress' | 'completed';

export interface SessionSet {
  id: string;
  exerciseEntryId: string;
  setOrder: number;
  sourceSetNumber?: number;
  weight: number | null;
  reps: number | null;
  category: SetCategory;
  completed: boolean;
}

export interface ExerciseEntry {
  id: string;
  sessionId: string;
  sourceLogId?: string;
  note?: string;
  exerciseId: string;
  exerciseName: string;
  unit: WeightUnit;
  entryOrder: number;
  sets: SessionSet[];
}

export interface Session {
  id: string;
  status: SessionStatus;
  startedAt: string;
  completedAt: string | null;
  durationSeconds: number | null;
  note: string;
  routineName: string | null;
  entries: ExerciseEntry[];
}

export interface StartSessionInput {
  routine?: import('./routines.ts').Routine;
  routineName?: string | null;
  startedAt?: string;
}

export interface AddExerciseEntryInput {
  exerciseId: string;
  exerciseName: string;
  unit?: WeightUnit;
  initialSetCount?: number;
  defaultWeight?: number | null;
}

export interface ReplaceExerciseEntryInput {
  exerciseId: string;
  exerciseName: string;
}

export interface WarmupSetInput {
  weight: number;
  reps: number;
}

export interface PrependWarmupSetsOptions {
  replaceExistingWarmups?: boolean;
}

export interface AddSetInput {
  weight?: number | null;
  reps?: number | null;
  category?: SetCategory;
}

export interface SetUpdatePatch {
  weight?: number | null;
  reps?: number | null;
  category?: SetCategory;
  completed?: boolean;
}

