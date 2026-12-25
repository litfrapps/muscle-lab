import { compareSessionsChronologically } from './history.ts';
import { calculateE1RM, convertWeight, convertWeightExact, personalRecords, previousBest, qualifies } from './progression.ts';
import type { Exercise, ExerciseEntry, MuscleGroup, Session, WeightUnit } from './types.ts';
import { coverageSessions, muscleCoverage, roundVolume, type CoveragePeriod } from './volume.ts';

export type AnalyticsRange = '4W' | '12W' | 'All';
export type AnalyticsPeriod = CoveragePeriod | '4W' | '12W';

const shortDate = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' });
const round = (n: number) => Math.round(n * 10) / 10;

export function dateKey(date: Date) {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

function localDay(date: Date, offset = 0) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + offset);
}

function monday(date: Date) {
  return localDay(date, -((date.getDay() + 6) % 7));
}

export function periodSessions(history: Session[], period: AnalyticsPeriod, now: Date): Session[] {
  if (period !== '4W' && period !== '12W') return coverageSessions(history, period, now);
  // Align 4W / 12W boundaries with weeklyVolumeSeries Monday-based buckets.
  const start = localDay(monday(now), period === '4W' ? -21 : -77);
  const end = localDay(now, 1);
  return history.filter(s => {
    const time = Date.parse(s.startedAt);
    return s.status === 'completed' && time >= +start && time < +end;
  });
}

function intensity(sets: number): 0 | 1 | 2 | 3 | 4 {
  return sets === 0 ? 0 : sets <= 8 ? 1 : sets <= 16 ? 2 : sets <= 24 ? 3 : 4;
}

type TrainingDay = { sets: number; sessions: Session[]; intensity: ReturnType<typeof intensity> };

export function sessionVolume(entries: ExerciseEntry[], unit: WeightUnit) {
  let count = 0, tonnage = 0;
  for (const entry of entries) {
    const sets = entry.sets.filter(qualifies);
    count += sets.length;
    const load = sets.reduce((sum, s) => sum + s.weight * s.reps, 0);
    tonnage += convertWeightExact(load, entry.unit, unit);
  }
  return { count, tonnage };
}

function calendarTotals(sessions: Session[], start: Date, end: Date, unit: WeightUnit) {
  const days = new Map<string, TrainingDay>();
  let sessionCount = 0, workingSets = 0, tonnage = 0;
  let timedSessions = 0, timedSets = 0, seconds = 0;
  for (const session of sessions) {
    const date = new Date(session.startedAt);
    if (session.status !== 'completed' || date < start || date >= end) continue;
    const key = dateKey(date);
    const day: TrainingDay = days.get(key) ?? { sets: 0, sessions: [], intensity: 0 };
    const { count, tonnage: load } = sessionVolume(session.entries, unit);
    tonnage += load;
    day.sessions.push(session);
    day.sets += count;
    day.intensity = intensity(day.sets);
    days.set(key, day);
    sessionCount++;
    workingSets += count;
    if (session.durationSeconds !== null && session.durationSeconds > 0) {
      timedSessions++;
      timedSets += count;
      seconds += session.durationSeconds;
    }
  }
  return {
    days, sessionCount, workingSets, tonnage: roundVolume(tonnage),
    avgDurationSeconds: timedSessions ? Math.round(seconds / timedSessions) : null,
    setsPerHour: seconds ? round(timedSets * 3600 / seconds) : null,
  };
}

export function weeklyVolumeSeries(sessions: Session[], unit: WeightUnit, range: AnalyticsRange, now: Date) {
  const current = monday(now);
  const tomorrow = +localDay(now, 1);
  const byWeek = new Map<string, { workingSets: number; tonnage: number; sessions: number }>();
  const visibleCount = range === '4W' ? 4 : range === '12W' ? 12 : null;
  const padStart = visibleCount ? localDay(current, -7 * (visibleCount + 2)) : null;
  let earliestDataWeek = current;
  for (const session of sessions) {
    if (session.status !== 'completed') continue;
    const time = Date.parse(session.startedAt);
    if (time >= tomorrow) continue;
    const week = monday(new Date(time));
    if (week > current) continue;
    if (week < earliestDataWeek) earliestDataWeek = week;
    if (padStart && week < padStart) continue;
    const key = dateKey(week);
    const bucket = byWeek.get(key) ?? { workingSets: 0, tonnage: 0, sessions: 0 };
    const { count, tonnage } = sessionVolume(session.entries, unit);
    bucket.workingSets += count;
    bucket.tonnage += tonnage;
    bucket.sessions++;
    byWeek.set(key, bucket);
  }
  if (range === 'All' && !byWeek.size) return [];

  // Count empty weeks after training began, but exclude padding before the first workout.
  const firstKey = dateKey(earliestDataWeek);
  const weeks: { weekStart: string; label: string; workingSets: number; tonnage: number; sessions: number }[] = [];
  for (let week = padStart ?? earliestDataWeek; week <= current; week = localDay(week, 7)) {
    const weekStart = dateKey(week);
    const totals = byWeek.get(weekStart) ?? { workingSets: 0, tonnage: 0, sessions: 0 };
    weeks.push({ weekStart, label: shortDate.format(week), ...totals });
  }
  const withAvg = weeks.map((week, i) => {
    const window = weeks.slice(Math.max(0, i - 3), i + 1).filter(w => w.weekStart >= firstKey);
    const count = window.length || 1;
    return {
      ...week,
      tonnage: roundVolume(week.tonnage),
      rollingAvgSets: round(window.reduce((sum, w) => sum + w.workingSets, 0) / count),
      rollingAvgTonnage: round(window.reduce((sum, w) => sum + w.tonnage, 0) / count),
    };
  });
  return visibleCount ? withAvg.slice(-visibleCount) : withAvg;
}

export function antagonistRatiosFromCoverage(
  rows: readonly { group: MuscleGroup; total: number }[]
) {
  const totals = new Map(rows.map(row => [row.group, row.total]));
  const sets = (...groups: MuscleGroup[]) =>
    groups.reduce((sum, group) => sum + (totals.get(group) ?? 0), 0);
  function pair(
    id: 'push-pull' | 'quads-hamstrings' | 'biceps-triceps',
    leftLabel: string, rightLabel: string, leftSets: number, rightSets: number
  ) {
    const total = leftSets + rightSets;
    return {
      id, leftLabel, rightLabel, leftSets, rightSets,
      ratio: rightSets ? leftSets / rightSets : null,
      leftShare: total ? leftSets / total : 0,
    };
  }
  return [
    pair('push-pull', 'Push', 'Pull', sets('Chest', 'Shoulders', 'Triceps'), sets('Back', 'Biceps', 'Traps')),
    pair('quads-hamstrings', 'Quads', 'Hamstrings', sets('Quads'), sets('Hamstrings')),
    pair('biceps-triceps', 'Biceps', 'Triceps', sets('Biceps'), sets('Triceps')),
  ];
}

export function antagonistRatios(
  sessions: Session[], catalog: Map<string, Exercise>, period: AnalyticsPeriod, now: Date
) {
  const { rows } = muscleCoverage(periodSessions(sessions, period, now), catalog, 'kg');
  return antagonistRatiosFromCoverage(rows);
}

export function consistencyHeatmap(sessions: Session[], weeks: number, now: Date) {
  const first = localDay(monday(now), -7 * (weeks - 1));
  const today = localDay(now);
  const { days, sessionCount, workingSets, avgDurationSeconds, setsPerHour } =
    calendarTotals(sessions, first, localDay(now, 1), 'kg');
  let activeWeeks = 0, currentWeekStreak = 0;
  const grid = Array.from({ length: weeks }, (_, week) => {
    const column = Array.from({ length: 7 }, (_, dayIndex) => {
      const date = localDay(first, week * 7 + dayIndex);
      const key = dateKey(date);
      const day = days.get(key);
      return {
        dateKey: key, dayIndex, sets: day?.sets ?? 0, sessions: day?.sessions.length ?? 0,
        intensity: day?.intensity ?? 0, isFuture: date > today, isToday: +date === +today,
      };
    });
    if (column.some(d => d.sessions > 0)) {
      activeWeeks++;
      currentWeekStreak++;
    } else if (week < weeks - 1) {
      currentWeekStreak = 0;
    }
    return column;
  });
  return {
    grid, totalSessions: sessionCount, totalWorkingSets: workingSets,
    sessionsPerWeek: weeks > 0 ? round(sessionCount / weeks) : 0,
    avgDurationSeconds, setsPerHour, activeWeeks, currentWeekStreak,
  };
}

export function repRangeAndEffortSplit(sessions: Session[], period: AnalyticsPeriod, now: Date) {
  const zones = { strength: 0, hypertrophy: 0, metabolic: 0 };
  const efforts = { working: 0, failure: 0, dropset: 0 };
  let totalQualifyingSets = 0, warmupSets = 0;
  for (const session of periodSessions(sessions, period, now)) {
    for (const entry of session.entries) {
      for (const set of entry.sets) {
        if (set.category === 'warmup') {
          if (set.completed) warmupSets++;
        } else if (qualifies(set)) {
          totalQualifyingSets++;
          efforts[set.category]++;
          zones[set.reps <= 5 ? 'strength' : set.reps <= 12 ? 'hypertrophy' : 'metabolic']++;
        }
      }
    }
  }
  const share = (count: number) => totalQualifyingSets ? count / totalQualifyingSets : 0;
  const repZones = [
    { key: 'strength', label: 'Strength', range: '1-5' },
    { key: 'hypertrophy', label: 'Hypertrophy', range: '6-12' },
    { key: 'metabolic', label: 'Metabolic', range: '13+' },
  ] as const;
  const effortSplit = [
    { key: 'working', label: 'Working' },
    { key: 'failure', label: 'Failure' },
    { key: 'dropset', label: 'Dropset' },
  ] as const;
  return {
    totalQualifyingSets, warmupSets,
    repZones: repZones.map(zone => ({ ...zone, count: zones[zone.key], share: share(zones[zone.key]) })),
    effortSplit: effortSplit.map(effort => ({ ...effort, count: efforts[effort.key], share: share(efforts[effort.key]) })),
  };
}

type OverloadItem = {
  exerciseId: string;
  exerciseName: string;
  isBodyweight: boolean;
  sessionCount: number;
  latestValue: number;
  bestValue: number;
  deltaPercent: number;
  status: 'progressing' | 'plateau' | 'declining';
  unitLabel: string;
};

type SeriesPoint = {
  session: Session;
  weight: number;
  reps: number;
  e1rm: number;
};

function buildExerciseSeriesMap(sessions: Session[], unit: WeightUnit) {
  const ordered = sessions
    .filter((s) => s.status === 'completed')
    .map((session) => ({
      session,
      time: Date.parse(session.completedAt ?? session.startedAt),
    }))
    .sort((a, b) => a.time - b.time || (a.session.id < b.session.id ? -1 : a.session.id > b.session.id ? 1 : 0));

  const map = new Map<string, { display: SeriesPoint[]; canonical: SeriesPoint[] }>();
  for (const { session } of ordered) {
    const byExercise = new Map<string, ExerciseEntry[]>();
    for (const entry of session.entries) {
      if (!entry.sets.some(qualifies)) continue;
      const list = byExercise.get(entry.exerciseId);
      if (list) list.push(entry);
      else byExercise.set(entry.exerciseId, [entry]);
    }
    for (const [exerciseId, entries] of byExercise) {
      let bucket = map.get(exerciseId);
      if (!bucket) {
        bucket = { display: [], canonical: [] };
        map.set(exerciseId, bucket);
      }
      const displayPoint: SeriesPoint = { session, ...previousBest(entries, unit) };
      bucket.display.push(displayPoint);
      bucket.canonical.push(
        unit === 'kg' ? displayPoint : { session, ...previousBest(entries, 'kg') }
      );
    }
  }
  return map;
}

function exerciseTrend(
  exercise: Exercise,
  displayPoints: SeriesPoint[],
  canonicalPoints: SeriesPoint[],
  unit: WeightUnit
): OverloadItem | null {
  if (!exercise.isBodyweight) {
    displayPoints = displayPoints.filter((_, i) => canonicalPoints[i].e1rm > 0);
    canonicalPoints = canonicalPoints.filter(p => p.e1rm > 0);
  }
  if (displayPoints.length < 3) return null;
  const displayValues = displayPoints.map(p => exercise.isBodyweight ? p.reps : p.e1rm);
  // Classify trend in canonical kg (or reps) so switching kg/lbs cannot move radar bands.
  const canonicalValues = canonicalPoints.map(p => exercise.isBodyweight ? p.reps : p.e1rm);
  const recent = canonicalValues.slice(-6);
  const baseline = (recent[0] + recent[1]) / 2;
  const latestMean = (recent[recent.length - 2] + recent[recent.length - 1]) / 2;
  // Remove floating-point noise at the ±2% boundaries before rounding for display.
  const change = baseline ? Number(((latestMean - baseline) * 100 / baseline).toFixed(10)) : 0;
  return {
    exerciseId: exercise.id, exerciseName: exercise.name, isBodyweight: exercise.isBodyweight,
    sessionCount: displayPoints.length,
    latestValue: displayValues[displayValues.length - 1],
    bestValue: Math.max(...displayValues),
    deltaPercent: round(change),
    status: change >= 2 ? 'progressing' : change <= -2 ? 'declining' : 'plateau',
    unitLabel: exercise.isBodyweight ? 'reps' : unit,
  };
}

export function overloadRadar(sessions: Session[], catalog: Map<string, Exercise>, unit: WeightUnit) {
  const seriesMap = buildExerciseSeriesMap(sessions, unit);
  const all: OverloadItem[] = [];
  for (const exercise of catalog.values()) {
    const entry = seriesMap.get(exercise.id);
    if (!entry) continue;
    const trend = exerciseTrend(exercise, entry.display, entry.canonical, unit);
    if (trend) all.push(trend);
  }
  return {
    progressing: all.filter(item => item.status === 'progressing'),
    plateau: all.filter(item => item.status === 'plateau'),
    declining: all.filter(item => item.status === 'declining'),
    all,
  };
}

function convertedSets(entries: ExerciseEntry[], unit: WeightUnit) {
  return entries.flatMap(entry => entry.sets.filter(qualifies).map(set => ({
    ...set, weight: convertWeight(set.weight, entry.unit, unit),
  })));
}

export function exerciseTelemetrySeries(
  sessions: Session[], exerciseId: string, unit: WeightUnit, isBodyweight: boolean
) {
  const ordered = sessions
    .filter(s => s.status === 'completed')
    .sort(compareSessionsChronologically);
  const prior = { kg: previousBest([], 'kg'), lbs: previousBest([], 'lbs') };
  const result = [];
  for (const session of ordered) {
    const entries = session.entries.filter(e => e.exerciseId === exerciseId && e.sets.some(qualifies));
    if (!entries.length) continue;
    const point = { session, ...previousBest(entries, unit) };
    const sets = convertedSets(entries, unit);
    // Match recentPRs in the logged unit so changing display units cannot create a record.
    const compareUnit = entries.every(e => e.unit === entries[0].unit) ? entries[0].unit : 'kg';
    const compareSets = compareUnit === unit ? sets : convertedSets(entries, compareUnit);
    const isPr = personalRecords(compareSets, prior[compareUnit], isBodyweight).size > 0;
    for (const u of ['kg', 'lbs'] as const) {
      const best = u === unit ? point : previousBest(entries, u);
      prior[u].weight = Math.max(prior[u].weight, best.weight);
      prior[u].reps = Math.max(prior[u].reps, best.reps);
      prior[u].e1rm = Math.max(prior[u].e1rm, best.e1rm);
    }
    const canonicalSets = entries.flatMap(entry =>
      entry.sets.filter(qualifies).map(set => ({
        displayWeight: convertWeight(set.weight, entry.unit, unit),
        kgWeight: convertWeightExact(set.weight, entry.unit, 'kg'),
        reps: set.reps,
      }))
    );
    const top = canonicalSets.reduce((best, set) => {
      if (isBodyweight) return set.reps > best.reps ? set : best;
      const score = set.reps === 1 ? set.kgWeight : set.kgWeight * (1 + set.reps / 30);
      const highest = best.reps === 1 ? best.kgWeight : best.kgWeight * (1 + best.reps / 30);
      return score > highest || (score === highest && set.kgWeight > best.kgWeight) ? set : best;
    });
    const volume = isBodyweight
      ? sets.reduce((sum, s) => sum + s.reps, 0)
      : roundVolume(sessionVolume(entries, unit).tonnage);
    result.push({
      ...point, dateLabel: shortDate.format(new Date(point.session.startedAt)),
      volume, qualifyingSets: sets.length,
      topSetLabel: isBodyweight ? `${top.reps} reps` : `${top.displayWeight} ${unit} × ${top.reps}`,
      isPr,
    });
  }
  return result;
}

type BracketBest = { weight: number; reps: number; e1rm: number; date: string; sessionId: string };

export function exerciseRepBrackets(
  sessions: Session[], exerciseId: string, unit: WeightUnit, isBodyweight: boolean
) {
  const brackets = ['1-3', '4-6', '7-10', '11-15', '16+'] as const;
  const bests: { score: number; session: Session; best: BracketBest }[] = [];
  for (const session of sessions) {
    if (session.status !== 'completed') continue;
    for (const entry of session.entries) {
      if (entry.exerciseId !== exerciseId) continue;
      for (const set of entry.sets) {
        if (!qualifies(set)) continue;
        const { reps } = set;
        const index = reps <= 3 ? 0 : reps <= 6 ? 1 : reps <= 10 ? 2 : reps <= 15 ? 3 : 4;
        const kg = convertWeightExact(set.weight, entry.unit, 'kg');
        const score = isBodyweight ? reps : reps === 1 ? kg : kg * (1 + reps / 30);
        if (!isBodyweight && score <= 0) continue;
        const prior = bests[index];
        if (prior && (score < prior.score ||
          (score === prior.score && compareSessionsChronologically(session, prior.session) <= 0))) continue;
        const weight = convertWeight(set.weight, entry.unit, unit);
        bests[index] = {
          score, session,
          best: { weight, reps, e1rm: calculateE1RM(weight, reps), date: session.startedAt, sessionId: session.id },
        };
      }
    }
  }
  return brackets.map((bracket, i) => ({ bracket, best: bests[i]?.best ?? null }));
}

export function exercisePickerSummaries(exercises: Exercise[], sessions: Session[], unit: WeightUnit) {
  const seriesMap = buildExerciseSeriesMap(sessions, unit);
  return exercises.map(exercise => {
    const entry = seriesMap.get(exercise.id);
    const points = entry?.display ?? [];
    const canonicalPoints = entry?.canonical ?? [];
    const trend = exerciseTrend(exercise, points, canonicalPoints, unit);
    return {
      exercise, sessionCount: points.length,
      lastTrainedAt: points.length ? points[points.length - 1].session.startedAt : null,
      deltaPercent: trend?.deltaPercent ?? null, status: trend?.status ?? null,
    };
  });
}

export function monthlyHistorySummary(sessions: Session[], year: number, month: number, unit: WeightUnit) {
  const totals = calendarTotals(sessions, new Date(year, month, 1), new Date(year, month + 1, 1), unit);
  const days: Record<number, TrainingDay> = {};
  for (const [key, day] of totals.days) days[Number(key.slice(-2))] = day;
  const { sessionCount, workingSets, tonnage, avgDurationSeconds } = totals;
  return { days, sessionCount, workingSets, tonnage, avgDurationSeconds };
}

export function filterHistorySessions(
  sessions: Session[], catalog: Map<string, Exercise>,
  filter: { routineName?: string | null; muscle?: MuscleGroup | null; dateKey?: string | null }
) {
  const { routineName, muscle } = filter;
  return sessions.filter(session => {
    if (session.status !== 'completed') return false;
    if (routineName != null && session.routineName !== routineName) return false;
    if (filter.dateKey != null && dateKey(new Date(session.startedAt)) !== filter.dateKey) return false;
    return !muscle || session.entries.some(entry => {
      const exercise = catalog.get(entry.exerciseId);
      return (exercise?.primaryMuscle === muscle || exercise?.secondaryMuscles.includes(muscle))
        && entry.sets.some(qualifies);
    });
  });
}
