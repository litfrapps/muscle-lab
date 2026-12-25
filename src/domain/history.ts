import type { Exercise, Session, WeightUnit } from './types.ts';
import { normalizeSessionName, validateSetState } from './sessions.ts';
import { previousBest, qualifies } from './progression.ts';

export function historyCatalog(exercises: Exercise[], sessions: Session[]) {
  const used = new Set(
    sessions.flatMap((s) =>
      s.status === 'completed' ? s.entries.map((e) => e.exerciseId) : []
    )
  );
  return exercises.filter((e) => !e.archivedAt || used.has(e.id));
}

export function compareSessionsChronologically(a: Session, b: Session) {
  return (
    Date.parse(a.completedAt ?? a.startedAt) -
      Date.parse(b.completedAt ?? b.startedAt) ||
    (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
  );
}

export function series(
  sessions: Session[],
  exerciseId: string,
  unit: WeightUnit
) {
  return sessions
    .flatMap((session) => {
      if (session.status !== 'completed') return [];
      const entries = session.entries.filter(
        (e) => e.exerciseId === exerciseId
      );
      if (!entries.some((e) => e.sets.some(qualifies))) return [];
      return [{ session, ...previousBest(entries, unit) }];
    })
    .sort((a, b) => compareSessionsChronologically(a.session, b.session));
}

export function editHistory(
  current: Session | undefined | null,
  edited: Session
) {
  if (current?.status !== 'completed' || edited.status !== 'completed')
    throw Error('Completed Session required.');
  if (!edited.entries.length) throw Error('Keep at least one Exercise Entry.');
  const entries = edited.entries.map((e, entryOrder) => {
    if (
      !e.exerciseId.trim() ||
      !e.exerciseName.trim() ||
      !e.sets.length ||
      !['kg', 'lbs'].includes(e.unit)
    )
      throw Error('Each Exercise needs a valid Set and unit.');
    const { note, ...rest } = e;
    return {
      ...rest,
      ...(note ? { note } : {}),
      sessionId: current.id,
      entryOrder,
      sets: e.sets.map((s, index) => {
        if (!s.completed)
          throw Error('Complete or remove each Set before saving.');
        validateSetState(s);
        return { ...s, exerciseEntryId: e.id, setOrder: index + 1 };
      }),
    };
  });
  const next: Session = {
    ...current,
    note: edited.note,
    routineName: normalizeSessionName(edited.routineName),
    entries,
  };
  uniqueIds([next]);
  return next;
}

export function uniqueIds(sessions: Session[]) {
  const entries = new Set<string>(),
    sets = new Set<string>();
  for (const session of sessions)
    for (const entry of session.entries) {
      if (!entry.id.trim() || entries.has(entry.id))
        throw Error('Duplicate or missing Exercise Entry ID.');
      entries.add(entry.id);
      for (const set of entry.sets) {
        if (!set.id.trim() || sets.has(set.id))
          throw Error('Duplicate or missing Set ID.');
        sets.add(set.id);
      }
    }
}
