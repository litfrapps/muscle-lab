import { compareSessionsChronologically } from './history.ts';
import {
  calculateE1RM,
  convertWeight,
  convertWeightExact,
  qualifies,
  personalRecords,
} from './progression.ts';
import {
  MUSCLE_GROUPS,
  type Exercise,
  type ExerciseEntry,
  type Session,
  type SessionSet,
  type WeightUnit,
} from './types.ts';

export function weekSessions(history: Session[], now: Date) {
  return coverageSessions(history, 'This week', now);
}

export const COVERAGE_PERIODS = ['This week', 'Last 7 days', 'All time'] as const;
export type CoveragePeriod = (typeof COVERAGE_PERIODS)[number];

export function coverageSessions(history: Session[], period: CoveragePeriod, now: Date) {
  if (period === 'All time') return history.filter(s => s.status === 'completed');
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  const daysBack = period === 'Last 7 days' ? 6 : (start.getDay() + 6) % 7;
  start.setDate(start.getDate() - daysBack);
  const end = new Date(start);
  end.setDate(end.getDate() + 7);
  return history.filter(
    (s) =>
      s.status === 'completed' &&
      Date.parse(s.startedAt) >= +start &&
      Date.parse(s.startedAt) < +end
  );
}

export interface WeeklyExerciseVolume {
  exerciseName: string;
  workingSets: number;
  volume: number;
}

export interface WeeklySessionVolume {
  session: Session;
  workingSets: number;
  volume: number;
  exercises: WeeklyExerciseVolume[];
}

export function weeklyStats(week: Session[], unit: WeightUnit = 'kg') {
  const byExercise = new Map<string, number>();
  const sessions: WeeklySessionVolume[] = [];
  let workingSets = 0;
  let totalVolume = 0;
  let totalDurationSeconds = 0;
  let timedSessions = 0;
  for (const session of week) {
    if (session.durationSeconds !== null) {
      timedSessions += 1;
      if (session.durationSeconds > 0) {
        totalDurationSeconds += session.durationSeconds;
      }
    }
    let sessionWorkingSets = 0;
    let sessionRawVolume = 0;
    const sessionExercises = new Map<
      string,
      { workingSets: number; rawVolume: number }
    >();
    for (const entry of session.entries) {
      const qualifying = entry.sets.filter(qualifies);
      if (!qualifying.length) continue;
      const count = qualifying.length;
      const rawLoad = convertWeightExact(
        qualifying.reduce((sum, s) => sum + s.weight * s.reps, 0),
        entry.unit,
        unit
      );
      workingSets += count;
      sessionWorkingSets += count;
      sessionRawVolume += rawLoad;
      totalVolume += rawLoad;
      byExercise.set(
        entry.exerciseName,
        (byExercise.get(entry.exerciseName) ?? 0) + count
      );
      const existing = sessionExercises.get(entry.exerciseName) ?? {
        workingSets: 0,
        rawVolume: 0,
      };
      existing.workingSets += count;
      existing.rawVolume += rawLoad;
      sessionExercises.set(entry.exerciseName, existing);
    }
    sessions.push({
      session,
      workingSets: sessionWorkingSets,
      volume: roundVolume(sessionRawVolume),
      exercises: Array.from(sessionExercises, ([exerciseName, data]) => ({
        exerciseName,
        workingSets: data.workingSets,
        volume: roundVolume(data.rawVolume),
      })),
    });
  }
  return {
    workingSets,
    totalVolume: roundVolume(totalVolume),
    byExercise,
    sessions,
    totalDurationSeconds,
    timedSessions,
  };
}

export function focusLevel(share: number) {
  return share === 0 ? 'No direct sets' : share < 0.08 ? 'Light' : share < 0.18 ? 'Moderate' : 'High';
}

export const roundVolume = (n: number) => Math.round(n * 100) / 100;

export function muscleCoverage(sessions: Session[], catalog: Map<string, Exercise>, unit: WeightUnit) {
  const groups = new Map(MUSCLE_GROUPS.map(group => [group, {
    group, direct: 0, secondary: 0, tonnage: 0,
    details: new Map<string, { direct: number; secondary: number }>(),
  }]));
  let workingSets = 0, tonnage = 0, unmapped = 0;
  for (const session of sessions) {
    if (session.status !== 'completed') continue;
    for (const entry of session.entries) {
      const exercise = catalog.get(entry.exerciseId);
      const sets = entry.sets.filter(qualifies);
      if (!sets.length) continue;
      const load = convertWeightExact(sets.reduce((sum, s) => sum + s.weight * s.reps, 0), entry.unit, unit);
      workingSets += sets.length;
      tonnage += load;
      if (!exercise) {
        unmapped += sets.length;
        continue;
      }
      const { primaryMuscle, secondaryMuscles, name } = exercise;
      for (const group of new Set([primaryMuscle, ...secondaryMuscles])) {
        const row = groups.get(group)!;
        const role = group === primaryMuscle ? 'direct' : 'secondary';
        row[role] += sets.length;
        if (role === 'direct') row.tonnage += load;
        const detail = row.details.get(name) ?? { direct: 0, secondary: 0 };
        detail[role] += sets.length;
        row.details.set(name, detail);
      }
    }
  }
  const rows = Array.from(groups.values(), row => {
    const share = workingSets ? row.direct / workingSets : 0;
    return { ...row, tonnage: roundVolume(row.tonnage), share, level: focusLevel(share), total: row.direct + row.secondary / 2 } as const;
  }).sort((a, b) => b.direct - a.direct);
  return { rows, workingSets, tonnage: roundVolume(tonnage), unmapped };
}

export function effectiveVolume(week: Session[], catalog: Map<string, Exercise>) {
  return muscleCoverage(week, catalog, 'kg').rows
    .filter(row => row.total > 0)
    .sort((a, b) => b.total - a.total)
    .map(({ group, total, details }) => ({
      group, total,
      details: new Map(Array.from(details, ([name, d]) => [name, d.direct + d.secondary / 2])),
    }));
}

type RecentPR = {
  setId: string;
  exerciseName: string;
  kind: 'Weight PR' | 'Rep PR' | 'Est. 1RM PR';
  value: string;
};

export function recentPRs(history: Session[], catalog: Map<string, Exercise>) {
  const ordered = history
    .filter((s) => s.status === 'completed')
    .sort(compareSessionsChronologically);
  const bestByExercise = new Map<
    string,
    Record<WeightUnit, { weight: number; e1rm: number; reps: number }>
  >();
  const bySession: RecentPR[][] = [];

  for (const session of ordered) {
    const groups = new Map<string, ExerciseEntry[]>();
    for (const entry of session.entries) {
      const list = groups.get(entry.exerciseId) ?? [];
      list.push(entry);
      groups.set(entry.exerciseId, list);
    }

    const sessionHighlights: RecentPR[] = [];
    for (const [exerciseId, entries] of groups) {
      const prior = bestByExercise.get(exerciseId);
      if (prior) {
        const qualifyingUnits = new Set(
          entries.filter((e) => e.sets.some(qualifies)).map((e) => e.unit)
        );
        if (qualifyingUnits.size > 0) {
          const bw = catalog.get(exerciseId)?.isBodyweight ?? false;
          const compareUnit: WeightUnit =
            qualifyingUnits.size === 1 ? [...qualifyingUnits][0] : 'kg';
          const originById = new Map<
            string,
            { entry: ExerciseEntry; set: SessionSet }
          >();
          const combinedSets: SessionSet[] = [];
          for (const entry of entries) {
            for (const set of entry.sets) {
              originById.set(set.id, { entry, set });
              combinedSets.push(
                entry.unit === compareUnit || set.weight === null
                  ? set
                  : {
                      ...set,
                      weight: convertWeight(
                        set.weight,
                        entry.unit,
                        compareUnit
                      ),
                    }
              );
            }
          }
          const prs = personalRecords(combinedSets, prior[compareUnit], bw);
          for (const set of combinedSets) {
            const kind = prs.get(set.id);
            if (!kind) continue;
            const { entry, set: original } = originById.get(set.id)!;
            sessionHighlights.push({
              setId: set.id,
              exerciseName: entry.exerciseName,
              kind: bw ? 'Rep PR' : kind === '1RM PR' ? 'Weight PR' : 'Est. 1RM PR',
              value: bw
                ? `${original.reps} reps`
                : `${original.weight} ${entry.unit} × ${original.reps}`,
            });
          }
        }
      }

      const best = prior ?? {
        kg: { weight: 0, e1rm: 0, reps: 0 },
        lbs: { weight: 0, e1rm: 0, reps: 0 },
      };
      for (const entry of entries) {
        for (const set of entry.sets) {
          if (!qualifies(set)) continue;
          for (const u of ['kg', 'lbs'] as const) {
            const load = convertWeight(set.weight, entry.unit, u);
            best[u].weight = Math.max(best[u].weight, load);
            best[u].reps = Math.max(best[u].reps, set.reps);
            best[u].e1rm = Math.max(best[u].e1rm, calculateE1RM(load, set.reps));
          }
        }
      }
      bestByExercise.set(exerciseId, best);
    }

    if (sessionHighlights.length) bySession.push(sessionHighlights);
  }

  const highlights: RecentPR[] = [];
  for (let i = bySession.length - 1; i >= 0; i--) {
    for (const item of bySession[i]) {
      highlights.push(item);
      if (highlights.length === 3) return highlights;
    }
  }
  return highlights;
}
