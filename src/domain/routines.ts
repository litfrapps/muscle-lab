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
    name: session.routineName?.trim() || 'My Routine',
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
  id: (prefix: string) => string,
  notes?: Readonly<Record<string, string>>
): ExerciseEntry[] {
  validateRoutine(r);
  return r.items.map(({ exerciseId, exerciseName, target }, entryOrder) => {
    const entryId = id('entry');
    const savedNote =
      notes && Object.prototype.hasOwnProperty.call(notes, exerciseId)
        ? notes[exerciseId]
        : undefined;
    return {
      id: entryId,
      sessionId,
      unit,
      exerciseId,
      exerciseName,
      ...(savedNote ? { note: savedNote } : {}),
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
