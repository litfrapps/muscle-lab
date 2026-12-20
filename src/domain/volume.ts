import {
  qualifies,
  personalRecords,
  previousBest,
  exerciseHistory,
} from './progression.ts';
import type { Exercise, MuscleGroup, Session } from './types.ts';

export function weekSessions(history: Session[], now: Date) {
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  const end = new Date(start);
  end.setDate(end.getDate() + 7);
  return history.filter(
    (s) =>
      s.status === 'completed' &&
      Date.parse(s.startedAt) >= +start &&
      Date.parse(s.startedAt) < +end
  );
}

export function weeklyStats(week: Session[]) {
  const days = new Set<string>();
  const byExercise = new Map<string, number>();
  let workingSets = 0;
  for (const session of week) {
    days.add(new Date(session.startedAt).toDateString());
    for (const { exerciseName, sets } of session.entries) {
      const count = sets.filter(qualifies).length;
      if (!count) continue;
      workingSets += count;
      byExercise.set(exerciseName, (byExercise.get(exerciseName) ?? 0) + count);
    }
  }
  return { days: days.size, workingSets, byExercise };
}

export function effectiveVolume(
  week: Session[],
  catalog: Map<string, Exercise>
) {
  const groups = new Map<MuscleGroup, Map<string, number>>();
  for (const session of week) {
    if (session.status !== 'completed') continue;
    for (const entry of session.entries) {
      const exercise = catalog.get(entry.exerciseId);
      const count = entry.sets.filter(qualifies).length;
      if (!exercise || !count) continue;
      for (const group of [
        exercise.primaryMuscle,
        ...exercise.secondaryMuscles,
      ]) {
        const details = groups.get(group) ?? new Map<string, number>();
        details.set(
          exercise.name,
          (details.get(exercise.name) ?? 0) +
            count * (group === exercise.primaryMuscle ? 1 : 0.5)
        );
        groups.set(group, details);
      }
    }
  }
  return Array.from(groups, ([group, details]) => ({
    group,
    details,
    total: Array.from(details.values()).reduce((a, b) => a + b, 0),
  })).sort((a, b) => b.total - a.total);
}

export function recentPRs(history: Session[], catalog: Map<string, Exercise>) {
  const highlights: string[] = [];
  for (const [i, s] of history.entries()) {
    for (const entry of s.entries) {
      const bw = catalog.get(entry.exerciseId)?.isBodyweight ?? false;
      const best = previousBest(
        exerciseHistory(history.slice(i + 1), entry.exerciseId),
        entry.unit
      );
      const prs = personalRecords(entry.sets, best, bw);
      for (const set of entry.sets) {
        if (prs.has(set.id))
          highlights.push(
            [
              entry.exerciseName,
              prs.get(set.id),
              bw
                ? set.reps + ' reps'
                : set.weight + ' ' + entry.unit + ' × ' + set.reps,
            ].join(' · ')
          );
        if (highlights.length === 3) return highlights;
      }
    }
  }
  return highlights;
}
