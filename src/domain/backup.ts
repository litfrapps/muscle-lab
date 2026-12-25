import { z } from 'zod';
import {
  AUTO_START_REST_MODES,
  MUSCLE_GROUPS,
  SET_CATEGORIES,
  type MeasurementUnit,
  type Session,
  type WeightUnit,
} from './types.ts';
import { BUILTIN_EXERCISES, importedExercise } from './exercises.ts';
import { uniqueIds } from './history.ts';
import {
  MEASUREMENT_SITE_KEYS,
  MEASUREMENT_SITES,
  convertLength,
  defaultLengthUnit,
  validateBodyMeasurement,
  type BodyMeasurementEntry,
} from './measurements.ts';
import {
  STANDARD_PLATES,
  defaultAvailablePlates,
  normalizeAvailablePlatesForUnit,
} from './plates.ts';
import { convertWeight } from './progression.ts';
import { validateSetState } from './sessions.ts';

const id = z.string().refine((v) => !!v.trim());
const date = z.iso.datetime({ offset: true });
const unit = z.enum(['kg', 'lbs']);
const positive = z.int().positive();
const muscle = z.enum(MUSCLE_GROUPS);
const set = z.strictObject({
  id,
  exerciseEntryId: id,
  setOrder: positive,
  sourceSetNumber: z.int().optional(),
  weight: z.number().nonnegative().nullable(),
  reps: positive.nullable(),
  category: z.enum(SET_CATEGORIES),
  completed: z.boolean(),
});
const entry = z.strictObject({
  id,
  sessionId: id,
  sourceLogId: id.optional(),
  note: z.string().optional(),
  exerciseId: id,
  exerciseName: id,
  unit,
  entryOrder: z.int().nonnegative(),
  sets: z.array(set),
});
const session = z.strictObject({
  id,
  status: z.enum(['completed', 'in_progress']),
  startedAt: date,
  completedAt: date.nullable(),
  durationSeconds: z.int().nonnegative().nullable(),
  note: z.string(),
  routineName: id.nullable(),
  entries: z.array(entry),
});
const exercise = z.strictObject({
  id,
  name: id,
  primaryMuscle: muscle,
  secondaryMuscles: z.array(muscle),
  equipment: id,
  isBodyweight: z.boolean(),
  archivedAt: date.nullable(),
  isCustom: z.literal(true),
});
const routine = z.strictObject({
  id,
  name: id,
  items: z
    .array(
      z.strictObject({
        exerciseId: id,
        exerciseName: id,
        target: positive.max(1000),
      })
    )
    .min(1),
});
const bodyMeasurementSchema = z.strictObject({
  id,
  measuredAt: date,
  bodyweightKg: z.number().nullable(),
  bodyFatPercent: z.number().nullable(),
  measurementsCm: z.partialRecord(z.enum(MEASUREMENT_SITE_KEYS), z.number()),
  note: z.string(),
});
const schema = z.strictObject({
  app: z.literal('Muscle Lab'),
  version: z.literal(2),
  exportedAt: date,
  settings: z.strictObject({
    preferredUnit: unit,
    defaultRestSeconds: positive.max(3600),
    soundEnabled: z.boolean(),
    hapticsEnabled: z.boolean(),
    showSetDeleteButton: z.boolean().default(false),
    keepScreenAwake: z.boolean().default(false),
    autoStartRestMode: z.enum(AUTO_START_REST_MODES).default('all'),
    measurementUnit: z.enum(['cm', 'in']).optional(),
    lastBackupAt: date.nullable().default(null),
    availablePlates: z
      .strictObject({
        kg: z.array(
          z.number().refine((plate) => STANDARD_PLATES.kg.includes(plate))
        ),
        lbs: z.array(
          z.number().refine((plate) => STANDARD_PLATES.lbs.includes(plate))
        ),
      })
      .optional(),
  }).transform((settings) => ({
    ...settings,
    measurementUnit: settings.measurementUnit ?? defaultLengthUnit(settings.preferredUnit),
    availablePlates: settings.availablePlates
      ? {
          kg: normalizeAvailablePlatesForUnit('kg', settings.availablePlates.kg),
          lbs: normalizeAvailablePlatesForUnit('lbs', settings.availablePlates.lbs),
        }
      : defaultAvailablePlates(),
  })),
  favoriteExerciseIds: z.array(id),
  deletedBuiltinExerciseIds: z.array(id).default([]),
  restDurations: z.record(id, positive),
  exerciseNotes: z.record(id, z.string().min(1)).default({}),
  sessions: z.array(session),
  bodyMeasurements: z.array(bodyMeasurementSchema).default([]),
  routines: z.array(routine),
  customExercises: z.array(exercise),
  importKeys: z.array(z.tuple([id, id])).default([]),
});
export type Backup = z.infer<typeof schema>;
function distinct(ids: string[]) {
  if (new Set(ids).size !== ids.length)
    throw Error('Duplicate IDs in Native Backup.');
}

export function validateBackup(raw: unknown): Backup {
  const parsed = schema.safeParse(raw);
  if (!parsed.success)
    throw Error(
      'Invalid Native Backup field — ' +
        parsed.error.issues[0].path.join('.')
    );
  const data = parsed.data;
  if (data.sessions.filter((s) => s.status === 'in_progress').length > 1)
    throw Error('Only one Active Session is allowed.');
  distinct(data.sessions.map((s) => s.id));
  distinct(data.bodyMeasurements.map((entry) => entry.id));
  for (const entry of data.bodyMeasurements) validateBodyMeasurement(entry);
  distinct(data.routines.map((r) => r.id));
  distinct(data.favoriteExerciseIds);
  distinct(data.deletedBuiltinExerciseIds);
  distinct([...BUILTIN_EXERCISES, ...data.customExercises].map((e) => e.id));
  for (const ex of data.customExercises)
    distinct([ex.primaryMuscle, ...ex.secondaryMuscles]);
  distinct(data.importKeys.map(([key]) => key));
  const completed = new Set(
    data.sessions.filter((s) => s.status === 'completed').map((s) => s.id)
  );
  if (
    data.importKeys.some(
      ([key, s]) => !completed.has(s) || !/^(csv|v1-json):/.test(key)
    )
  )
    throw Error('Invalid import history.');
  uniqueIds(data.sessions);
  for (const s of data.sessions) {
    const done = s.status === 'completed';
    if (done !== !!s.completedAt || (done && !s.entries.length))
      throw Error('Invalid Session status.');
    s.entries.forEach((e, i) => {
      if (
        s.id !== e.sessionId ||
        e.entryOrder !== i ||
        (done && !e.sets.length)
      )
        throw Error('Invalid Exercise Entry.');
      e.sets.forEach((set, j) => {
        if (
          set.exerciseEntryId !== e.id ||
          set.setOrder !== j + 1 ||
          (done && !set.completed)
        )
          throw Error('Invalid Set.');
        validateSetState(set);
      });
    });
  }
  const known = new Set(
    [...BUILTIN_EXERCISES, ...data.customExercises].map((e) => e.id)
  );
  function include(exerciseId: string, label = exerciseId) {
    if (known.has(exerciseId)) return;
    data.customExercises.push(importedExercise(exerciseId, label));
    known.add(exerciseId);
  }
  for (const s of data.sessions)
    for (const e of s.entries) include(e.exerciseId, e.exerciseName);
  for (const r of data.routines)
    for (const e of r.items) include(e.exerciseId, e.exerciseName);
  for (const key of [
    ...data.favoriteExerciseIds,
    ...Object.keys(data.restDurations),
    ...Object.keys(data.exerciseNotes),
  ])
    include(key);
  return data;
}

function csvText(value: string) {
  return /^[=+@\t\r-]/.test(value) ? "'" + value : value;
}

function csvRow(values: (string | number | null | undefined)[]) {
  return values.map((value) => {
    const field = String(value ?? '');
    return /[",\r\n]/.test(field) ? '"' + field.replaceAll('"', '""') + '"' : field;
  }).join(',');
}

export function measurementsCsvExport(
  entries: readonly BodyMeasurementEntry[],
  weightUnit: WeightUnit,
  lengthUnit: MeasurementUnit
): string {
  const rows = [
    csvRow([
      'Date',
      `Bodyweight (${weightUnit})`,
      'Body Fat (%)',
      ...MEASUREMENT_SITES.map(({ label }) => `${label} (${lengthUnit})`),
      'Notes',
    ]),
  ];
  for (const entry of entries) {
    rows.push(csvRow([
      entry.measuredAt,
      entry.bodyweightKg === null ? null : convertWeight(entry.bodyweightKg, 'kg', weightUnit),
      entry.bodyFatPercent,
      ...MEASUREMENT_SITES.map(({ key }) => {
        const cm = entry.measurementsCm[key];
        return cm === undefined ? null : convertLength(cm, lengthUnit);
      }),
      csvText(entry.note),
    ]));
  }
  return rows.join('\r\n');
}

export function csvExport(sessions: Session[]) {
  const rows = [
    'Date,Session ID,Duration (Seconds),Exercise ID,Exercise Name,Set Order,Weight,Unit,Reps,Category,Notes',
  ];
  for (const s of sessions) {
    if (s.status !== 'completed') continue;
    for (const e of s.entries)
      for (const set of e.sets) {
        if (!set.completed) continue;
        rows.push(
          csvRow([
            s.startedAt,
            csvText(s.id),
            s.durationSeconds,
            csvText(e.exerciseId),
            csvText(e.exerciseName),
            set.setOrder,
            set.weight,
            e.unit,
            set.reps,
            set.category,
            csvText([s.note, e.note].filter(Boolean).join('\n')),
          ])
        );
      }
  }
  return rows.join('\r\n');
}
