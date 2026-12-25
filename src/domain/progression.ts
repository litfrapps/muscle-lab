import type {
  ExerciseEntry,
  Session,
  SessionSet,
  WeightUnit,
} from './types.ts';

export function calculateE1RM(weight: number, reps: number) {
  if (!(weight > 0 && reps > 0)) return 0;
  return reps === 1 ? weight : Math.round(weight * (1 + reps / 30) * 10) / 10;
}

export function convertWeightExact(
  weight: number,
  from: WeightUnit,
  to: WeightUnit
): number {
  if (!(weight > 0)) return 0;
  if (from === to) return weight;
  return weight * (from === 'kg' ? 2.20462262185 : 0.45359237);
}

export function convertWeight(weight: number, from: WeightUnit, to: WeightUnit) {
  const converted = convertWeightExact(weight, from, to);
  return from === to ? converted : Math.round(converted * 10) / 10;
}

export type CompletedSet = SessionSet & { weight: number; reps: number };

export function qualifies(set: SessionSet): set is CompletedSet {
  return (
    set.completed &&
    set.category !== 'warmup' &&
    set.weight !== null &&
    set.reps !== null
  );
}

export function exerciseHistory(sessions: Session[], exerciseId: string) {
  return sessions.flatMap((session) =>
    session.status === 'completed'
      ? session.entries
          .filter((entry) => entry.exerciseId === exerciseId)
          .reverse()
      : []
  );
}

export function ghostValue(
  previous: ExerciseEntry | undefined,
  index: number,
  unit: WeightUnit
) {
  const set = previous?.sets[index];
  if (!previous || !set?.completed || set.weight === null || set.reps === null)
    return;
  return {
    weight: convertWeight(set.weight, previous.unit, unit),
    reps: set.reps,
  };
}

export function previousBest(entries: ExerciseEntry[], unit: WeightUnit) {
  let weight = 0,
    e1rm = 0,
    reps = 0;
  for (const entry of entries) {
    for (const set of entry.sets) {
      if (!qualifies(set)) continue;
      const load = convertWeight(set.weight, entry.unit, unit);
      weight = Math.max(weight, load);
      reps = Math.max(reps, set.reps);
      e1rm = Math.max(e1rm, calculateE1RM(load, set.reps));
    }
  }
  return { weight, e1rm, reps };
}

export type PersonalRecord = '1RM PR' | 'Rep PR';

export function personalRecords(
  sets: SessionSet[],
  best: ReturnType<typeof previousBest>,
  bodyweight: boolean
) {
  const records = new Map<string, PersonalRecord>();
  let heavy: CompletedSet | undefined;
  let rep: CompletedSet | undefined;
  const threshold = bodyweight ? best.reps : best.e1rm;
  if (!threshold) return records;
  let highest = threshold;
  for (const set of sets) {
    if (!qualifies(set)) continue;
    if (!bodyweight && set.reps <= 2 && set.weight > best.weight) {
      if (
        !heavy ||
        set.weight > heavy.weight ||
        (set.weight === heavy.weight && set.reps > heavy.reps)
      )
        heavy = set;
      const heavyE1rm = calculateE1RM(set.weight, set.reps);
      if (heavyE1rm >= highest) {
        highest = heavyE1rm;
        rep = undefined;
      }
    } else {
      const score = bodyweight ? set.reps : calculateE1RM(set.weight, set.reps);
      if (
        score > highest ||
        (!bodyweight && rep && score === highest && set.weight > rep.weight)
      ) {
        rep = set;
        highest = score;
      }
    }
  }
  if (heavy && (!rep || heavy.weight > rep.weight))
    records.set(heavy.id, '1RM PR');
  if (rep) records.set(rep.id, 'Rep PR');
  return records;
}

export function suspectReps(
  { id, weight, reps }: SessionSet,
  sets: SessionSet[]
) {
  if (weight === null || !reps) return false;
  if (reps >= 50 || (weight > 0 && reps >= 40)) return true;
  const matches = sets.filter(
    (s) =>
      s.id !== id &&
      s.reps &&
      s.weight !== null &&
      (weight === 0) === (s.weight === 0) &&
      Math.abs(s.weight - weight) <= Math.max(0.5, weight * 0.05)
  );
  const working = matches.filter((s) => s.category !== 'warmup');
  const max = Math.max(
    0,
    ...(working.length ? working : matches).map((s) => s.reps!)
  );
  return (
    max > 0 &&
    ((max <= 6 && reps >= 15) || (reps >= max * 2.5 && reps - max >= 8))
  );
}
