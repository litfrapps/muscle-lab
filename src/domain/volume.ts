import { isBodyweightExercise } from './exercises.ts';
import { compareSessionsChronologically } from './history.ts';
import {
  calculateE1RM,
  convertWeight,
  convertWeightExact,
  qualifies,
  personalRecords,
} from './progression.ts';
import { sessionDisplayTitle } from './sessions.ts';
import {
  MUSCLE_GROUPS,
  type Exercise,
  type ExerciseEntry,
  type MuscleGroup,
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

export function muscleCoverage(sessions: Session[], catalog: ReadonlyMap<string, Exercise>, unit: WeightUnit) {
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

export type RecentPR = {
  setId: string;
  exerciseName: string;
  kind: 'Weight PR' | 'Rep PR' | 'Est. 1RM PR';
  value: string;
};

export interface LastWorkoutRecap {
  session: Session;
  title: string;
  volume: number;
  workingSets: number;
  exerciseCount: number;
  durationSeconds: number | null;
  prs: RecentPR[];
}

export interface SessionPRIndex {
  ordered: Session[];
  prsBySessionId: Map<string, RecentPR[]>;
}

export function sessionPRsByHistory(
  history: Session[],
  catalog: ReadonlyMap<string, Exercise>
): SessionPRIndex {
  const ordered = history
    .filter((s) => s.status === 'completed')
    .sort(compareSessionsChronologically);
  const bestByExercise = new Map<
    string,
    Record<WeightUnit, { weight: number; e1rm: number; reps: number }>
  >();
  const prsBySessionId = new Map<string, RecentPR[]>();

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
          const bw = isBodyweightExercise(
            catalog.get(exerciseId) ?? {
              id: exerciseId,
              name: entries[0]?.exerciseName,
            }
          );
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
              kind: bw
                ? 'Rep PR'
                : kind === '1RM PR'
                  ? 'Weight PR'
                  : 'Est. 1RM PR',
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

    if (sessionHighlights.length) {
      prsBySessionId.set(session.id, sessionHighlights);
    }
  }

  return { ordered, prsBySessionId };
}

export function recentPRs(
  history: Session[],
  catalog: ReadonlyMap<string, Exercise>,
  prIndex: SessionPRIndex = sessionPRsByHistory(history, catalog)
) {
  const { ordered, prsBySessionId } = prIndex;
  const highlights: RecentPR[] = [];
  for (let i = ordered.length - 1; i >= 0; i--) {
    const items = prsBySessionId.get(ordered[i].id);
    if (!items) continue;
    for (const item of items) {
      highlights.push(item);
      if (highlights.length === 3) return highlights;
    }
  }
  return highlights;
}

export function lastWorkoutRecap(
  history: Session[],
  catalog: ReadonlyMap<string, Exercise>,
  unit: WeightUnit,
  prIndex: SessionPRIndex = sessionPRsByHistory(history, catalog)
): LastWorkoutRecap | null {
  const { ordered, prsBySessionId } = prIndex;
  const session = ordered[ordered.length - 1];
  if (!session) return null;

  const { workingSets, tonnage } = muscleCoverage([session], catalog, unit);

  return {
    session,
    title: sessionDisplayTitle(session, catalog),
    volume: tonnage,
    workingSets,
    exerciseCount: session.entries.length,
    durationSeconds: session.durationSeconds,
    prs: prsBySessionId.get(session.id) ?? [],
  };
}

export type SessionMuscleShareGroup = MuscleGroup | 'Unmapped';

export interface SessionMuscleShare {
  group: SessionMuscleShareGroup;
  directSets: number;
  share: number;
}

export interface SessionEntrySummary {
  entryId: string;
  isBodyweight: boolean;
  workingSets: number;
  warmupSets: number;
  topSetLabel: string | null;
  volume: number;
  hasPR: boolean;
}

export interface SessionDetailSummary {
  volume: number;
  workingSets: number;
  exerciseCount: number;
  muscleShares: SessionMuscleShare[];
  prs: RecentPR[];
  prBySetId: Map<string, RecentPR>;
  byEntryId: Map<string, SessionEntrySummary>;
}

export function formatSessionSetValue(
  set: Pick<SessionSet, 'weight' | 'reps'>,
  unit: WeightUnit,
  isBodyweight: boolean
): string {
  if (set.reps === null) return '—';
  if (isBodyweight) {
    if (set.weight !== null && set.weight > 0) {
      return `BW +${set.weight} ${unit} × ${set.reps}`;
    }
    return `${set.reps} ${set.reps === 1 ? 'rep' : 'reps'}`;
  }
  if (set.weight === null) return '—';
  return `${set.weight} ${unit} × ${set.reps}`;
}

export function sessionDetailSummary(
  session: Session,
  history: Session[],
  catalog: ReadonlyMap<string, Exercise>,
  unit: WeightUnit,
  prIndex: SessionPRIndex = sessionPRsByHistory(history, catalog)
): SessionDetailSummary {
  const prs = prIndex.prsBySessionId.get(session.id) ?? [];
  const prBySetId = new Map(prs.map((pr) => [pr.setId, pr]));

  const coverage = muscleCoverage([session], catalog, unit);
  const muscleShares: SessionMuscleShare[] = coverage.rows
    .filter((row) => row.direct > 0)
    .map((row) => ({
      group: row.group,
      directSets: row.direct,
      share: row.share,
    }));
  if (coverage.unmapped > 0 && coverage.workingSets > 0) {
    muscleShares.push({
      group: 'Unmapped',
      directSets: coverage.unmapped,
      share: coverage.unmapped / coverage.workingSets,
    });
  }

  const byEntryId = new Map<string, SessionEntrySummary>();

  for (const entry of session.entries) {
    const isBodyweight = isBodyweightExercise(
      catalog.get(entry.exerciseId) ?? {
        id: entry.exerciseId,
        name: entry.exerciseName,
      }
    );
    const qualifying = entry.sets.filter(qualifies);
    const warmupSets = entry.sets.filter((s) => s.category === 'warmup').length;
    const entryRawVolume = convertWeightExact(
      qualifying.reduce((sum, s) => sum + s.weight * s.reps, 0),
      entry.unit,
      unit
    );

    let topSet: (typeof qualifying)[number] | null = null;
    for (const set of qualifying) {
      if (
        !topSet ||
        set.weight > topSet.weight ||
        (set.weight === topSet.weight && set.reps > topSet.reps)
      ) {
        topSet = set;
      }
    }

    byEntryId.set(entry.id, {
      entryId: entry.id,
      isBodyweight,
      workingSets: qualifying.length,
      warmupSets,
      topSetLabel: topSet
        ? formatSessionSetValue(topSet, entry.unit, isBodyweight)
        : null,
      volume: roundVolume(entryRawVolume),
      hasPR: entry.sets.some((s) => prBySetId.has(s.id)),
    });
  }

  return {
    volume: coverage.tonnage,
    workingSets: coverage.workingSets,
    exerciseCount: session.entries.length,
    muscleShares,
    prs,
    prBySetId,
    byEntryId,
  };
}

export function formatRelativeWorkoutDay(iso: string, now: Date): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;

  const todayStart = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate()
  );
  const sessionStart = new Date(
    parsed.getFullYear(),
    parsed.getMonth(),
    parsed.getDate()
  );
  const diffDays = Math.round(
    (todayStart.getTime() - sessionStart.getTime()) / 86400000
  );

  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Yesterday';
  if (diffDays >= 2 && diffDays <= 6) return `${diffDays} days ago`;

  const sameYear = parsed.getFullYear() === now.getFullYear();
  return parsed.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    ...(sameYear ? {} : { year: 'numeric' }),
  });
}
