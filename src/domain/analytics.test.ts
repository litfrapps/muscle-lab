import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  antagonistRatios, consistencyHeatmap, exercisePickerSummaries, exerciseRepBrackets,
  exerciseTelemetrySeries, filterHistorySessions, monthlyHistorySummary, overloadRadar,
  periodSessions, repRangeAndEffortSplit, weeklyVolumeSeries,
} from './analytics.ts';
import type { Exercise, ExerciseEntry, Session, SetCategory, WeightUnit } from './types.ts';

const bench: Exercise = {
  id: 'bench', name: 'Bench', primaryMuscle: 'Chest', secondaryMuscles: ['Shoulders', 'Triceps'],
  equipment: 'Barbell', isBodyweight: false, isCustom: false, archivedAt: null,
};
const pull: Exercise = {
  ...bench, id: 'pull', name: 'Pull-up', primaryMuscle: 'Back', secondaryMuscles: ['Biceps', 'Traps'],
  isBodyweight: true,
};
const squat: Exercise = {
  ...bench, id: 'squat', name: 'Squat', primaryMuscle: 'Quads', secondaryMuscles: [],
};
const catalog = new Map([bench, pull, squat].map(e => [e.id, e]));
const now = new Date(2026, 2, 11, 12); // Wednesday after the US spring clock change.
const date = (offset: number) => new Date(2026, 2, 11 + offset);

type Lift = [weight: number, reps: number, category?: SetCategory, completed?: boolean];
function entry(exercise: Exercise, lifts: Lift[], unit: WeightUnit = 'kg'): ExerciseEntry {
  return {
    id: exercise.id, exerciseId: exercise.id, exerciseName: exercise.name, unit, entryOrder: 0, sessionId: '',
    sets: lifts.map(([weight, reps, category = 'working', completed = true], i) => ({
      id: exercise.id + i, weight, reps, category, completed, setOrder: i + 1, exerciseEntryId: exercise.id,
    })),
  };
}

function workout(offset: number, ...entries: ExerciseEntry[]): Session {
  const startedAt = date(offset).toISOString();
  return {
    id: String(offset), startedAt, completedAt: startedAt, entries, status: 'completed',
    durationSeconds: 1800, note: '', routineName: null,
  };
}

function training(offset: number, count = 1) {
  return workout(offset, entry(bench, Array.from({ length: count }, () => [50, 2])));
}

const active: Session = { ...training(0, 30), status: 'in_progress', completedAt: null };
const warmups = workout(0, entry(bench, [[300, 12, 'warmup'], [400, 5, 'failure', false]]));

test('periods use local midnight boundaries aligned with weekly buckets and preserve input order', () => {
  // now = Wed 2026-03-11 -> Monday is -2 (2026-03-09); 4W starts -23 (2026-02-16), 12W starts -79 (2025-12-22).
  for (const [period, first] of [['Last 7 days', -6], ['4W', -23], ['12W', -79]] as const) {
    const start = training(first);
    const before = { ...start, startedAt: new Date(+date(first) - 1).toISOString() };
    const late = { ...training(0), startedAt: new Date(+date(1) - 1).toISOString() };
    const history = [late, active, training(1), before, start];
    assert.deepEqual(periodSessions(history, period, now), [late, start]);
    assert.deepEqual(periodSessions(history, 'All time', now), [late, ...history.slice(2)]);
  }
  const week = [-3, -2, 4, 5].map(i => training(i));
  assert.deepEqual(periodSessions(week, 'This week', now), week.slice(1, 3));
  assert.equal(now.getHours(), 12);
});

test('weekly series includes empty Mon-Sun weeks and keeps 4W rolling averages consistent across ranges', () => {
  const history = [training(0, 4), active, warmups, training(-3, 2), training(-9), training(-30, 5)];
  const weeks = weeklyVolumeSeries(history, 'kg', 'All', now);
  assert.deepEqual(weeks.map(w => w.weekStart), ['2026-02-09', '2026-02-16', '2026-02-23', '2026-03-02', '2026-03-09']);
  assert.deepEqual(weeks.map(w => w.sessions), [1, 0, 0, 2, 2]);
  assert.deepEqual(weeks.map(w => w.workingSets), [5, 0, 0, 3, 4]);
  assert.deepEqual(weeks.map(w => w.tonnage), [500, 0, 0, 300, 400]);
  assert.deepEqual(weeks.map(w => w.rollingAvgSets), [5, 2.5, 1.7, 2, 1.8]);
  assert.deepEqual(weeks.map(w => w.rollingAvgTonnage), [500, 250, 166.7, 200, 175]);
  const four = weeklyVolumeSeries(history, 'lbs', '4W', now);
  assert.equal(four.length, 4);
  // Rolling average uses preceding 2026-02-09 data so 4W matches All for the same week.
  assert.equal(four[0].rollingAvgSets, 2.5);
  assert.equal(four[3].tonnage, 881.85);
  assert.ok(four.every(w => w.label));
  assert.deepEqual(weeklyVolumeSeries([active], 'kg', 'All', now), []);
  const twelve = weeklyVolumeSeries([], 'kg', '12W', now);
  assert.equal(twelve.length, 12);
  assert.equal(twelve[0].weekStart, '2025-12-22');
  assert.ok(twelve.every(w => !w.sessions && !w.rollingAvgSets && !w.rollingAvgTonnage));
});

test('rolling averages ignore range padding before training and count gaps after training began', () => {
  for (const history of [[training(-7, 4)], [training(-120), training(-79, 4), training(-23, 4)]]) {
    const all = weeklyVolumeSeries(history, 'kg', 'All', now);
    for (const range of ['4W', '12W'] as const) {
      const visible = weeklyVolumeSeries(history, 'kg', range, now);
      assert.deepEqual(visible.slice(-all.length), all.slice(-visible.length));
    }
  }
});

test('antagonists use primary and half secondary sets, with null for zero denominators', () => {
  const session = workout(0,
    entry(bench, [[50, 5], [50, 5, 'failure']]),
    entry(pull, [[0, 10, 'dropset']]), entry(squat, [[60, 8]]));
  const ratios = antagonistRatios([session, active, warmups, training(-7)], catalog, 'This week', now);
  assert.deepEqual(ratios.map(r => [r.id, r.leftSets, r.rightSets, r.ratio, r.leftShare]), [
    ['push-pull', 4, 2, 2, 2 / 3],
    ['quads-hamstrings', 1, 0, null, 1],
    ['biceps-triceps', 0.5, 1, 0.5, 1 / 3],
  ]);
  assert.ok(antagonistRatios([], catalog, 'All time', now).every(r => r.ratio === null && r.leftShare === 0));
});

test('fractional loads retain their precision until rolling averages are displayed', () => {
  const history = [workout(0, entry(bench, [[71.25, 1]]))];
  const [week] = weeklyVolumeSeries(history, 'kg', 'All', now);
  assert.equal(week.tonnage, 71.25);
  assert.equal(week.rollingAvgTonnage, 71.3);
  assert.equal(monthlyHistorySummary(history, 2026, 2, 'kg').tonnage, 71.25);
  assert.equal(exerciseTelemetrySeries(history, bench.id, 'kg', false)[0].volume, 71.25);
});

test('weekly, monthly and exercise totals round once after summing unrounded loads', () => {
  for (const [weight, reps, unit, expected] of [[100, 10, 'lbs', 453.59], [1.1, 3, 'kg', 3.3]] as const) {
    const history = [workout(0, entry(bench, [[weight, reps]], unit))];
    assert.equal(weeklyVolumeSeries(history, 'kg', 'All', now)[0].tonnage, expected);
    assert.equal(monthlyHistorySummary(history, 2026, 2, 'kg').tonnage, expected);
    assert.equal(exerciseTelemetrySeries(history, bench.id, 'kg', false)[0].volume, expected);
  }
});

test('Monday morning preserves the streak through Sunday until a full week is missed', () => {
  const history = [training(-10), training(-3)];
  assert.equal(consistencyHeatmap(history, 4, date(-2)).currentWeekStreak, 2);
  assert.equal(consistencyHeatmap([...history, training(-2)], 4, date(-2)).currentWeekStreak, 3);
  assert.equal(consistencyHeatmap(history, 4, date(5)).currentWeekStreak, 0);
});

test('heatmap density combines same-day sessions and marks today and future days', () => {
  const history = [8, 9, 16, 17, 24, 25, 0].map((n, i) => training(i - 9, n));
  const result = consistencyHeatmap([...history, training(0, 8), training(0), training(1), training(-10), active], 2, now);
  assert.equal(result.grid.length, 2);
  assert.deepEqual(result.grid[0].map(d => d.intensity), [1, 2, 2, 3, 3, 4, 0]);
  assert.deepEqual(result.grid[0].map(d => d.dayIndex), [0, 1, 2, 3, 4, 5, 6]);
  assert.equal(result.grid[0][0].dateKey, '2026-03-02');
  assert.deepEqual(result.grid[1][2], {
    dateKey: '2026-03-11', sets: 9, sessions: 2, intensity: 2, dayIndex: 2, isToday: true, isFuture: false,
  });
  assert.ok(result.grid[1].slice(3).every(d => d.isFuture && !d.isToday && !d.sessions));
  assert.equal(result.totalSessions, 9);
  assert.equal(result.totalWorkingSets, 108);
  assert.equal(result.sessionsPerWeek, 4.5);
});

test('heatmap streak resets at gaps and only timed sessions contribute to duration and density', () => {
  const history = [
    { ...training(-23, 30), durationSeconds: null }, { ...training(-9, 10), durationSeconds: 0 },
    { ...training(-3, 4), durationSeconds: 3600 }, training(0, 6), active,
  ];
  const map = consistencyHeatmap(history, 4, now);
  assert.equal(map.activeWeeks, 3);
  assert.equal(map.currentWeekStreak, 2);
  assert.equal(map.totalWorkingSets, 50);
  assert.equal(map.avgDurationSeconds, 2700);
  assert.equal(map.setsPerHour, 6.7);
  const empty = consistencyHeatmap([], 3, now);
  assert.equal(empty.grid.flat().length, 21);
  assert.equal(empty.currentWeekStreak, 0);
  assert.equal(empty.avgDurationSeconds, null);
  assert.equal(empty.setsPerHour, null);
  assert.equal(consistencyHeatmap([], 0, now).sessionsPerWeek, 0);
});

test('rep zones include each boundary and shares exclude warmups, incomplete and out-of-period sets', () => {
  const session = workout(0, entry(bench, [
    [100, 1], [80, 5], [70, 6], [55, 12, 'failure'], [40, 13, 'dropset'],
    [20, 15, 'warmup'], [20, 1, 'warmup', false], [50, 12, 'working', false],
  ]), entry(pull, [[0, 20, 'failure']]));
  const split = repRangeAndEffortSplit([session, training(-28), active], '4W', now);
  assert.equal(split.warmupSets, 1);
  assert.equal(split.totalQualifyingSets, 6);
  assert.deepEqual(split.repZones.map(z => z.key), ['strength', 'hypertrophy', 'metabolic']);
  assert.ok(split.repZones.every(z => z.count === 2 && z.share === 1 / 3));
  assert.deepEqual(split.effortSplit.map(e => [e.key, e.count, e.share]), [
    ['working', 3, 0.5], ['failure', 2, 1 / 3], ['dropset', 1, 1 / 6],
  ]);
  const empty = repRangeAndEffortSplit([warmups], 'All time', now);
  assert.equal(empty.totalQualifyingSets, 0);
  assert.ok([...empty.repZones, ...empty.effortSplit].every(row => row.share === 0));
});

test('radar uses the last six qualifying sessions, includes both 2% thresholds and keeps the all-time best', () => {
  const history = [150, 100, 100, 90, 95, 101, 103].map((weight, i) => workout(i - 6,
    entry(bench, [[weight, 1]]), entry(bench, [[40, 1]]),
    entry(pull, [[0, i < 5 ? 50 : 49]]), entry(squat, [[i < 5 ? 100 : 101, 1]]),
  )).reverse();
  const result = overloadRadar([active, warmups, ...history], catalog, 'kg');
  assert.equal(result.all.length, 3);
  assert.deepEqual(result.progressing, [{
    exerciseId: bench.id, exerciseName: bench.name, isBodyweight: false,
    sessionCount: 7, latestValue: 103, bestValue: 150, deltaPercent: 2, status: 'progressing', unitLabel: 'kg',
  }]);
  assert.equal(result.declining[0].exerciseId, pull.id);
  assert.equal(result.declining[0].unitLabel, 'reps');
  assert.equal(result.declining[0].deltaPercent, -2);
  assert.equal(result.plateau[0].exerciseId, squat.id);
  assert.equal(result.plateau[0].deltaPercent, 1);
  assert.deepEqual(overloadRadar([...history.slice(0, 2), active, warmups], catalog, 'kg').all, []);
  const unitBoundary = [80, 80, 81.6, 81.6].map((w, i) => workout(i - 3, entry(bench, [[w, 1]])));
  assert.equal(overloadRadar(unitBoundary, catalog, 'kg').progressing.length, 1);
  assert.equal(overloadRadar(unitBoundary, catalog, 'lbs').progressing.length, 1);
});

test('radar excludes zero E1RMs from the minimum and baseline but keeps bodyweight reps', () => {
  const history = [0, 0, 100, 100, 110].map((weight, i) =>
    workout(i - 4, entry(bench, [[weight, 1]]), entry(pull, [[0, 8]])));
  const first = overloadRadar(history.slice(0, 3), catalog, 'lbs');
  assert.deepEqual(first.all.map(item => item.exerciseId), [pull.id]);
  const [trend] = overloadRadar(history, catalog, 'kg').progressing;
  assert.equal(trend.sessionCount, 3);
  assert.equal(trend.deltaPercent, 5);
});

test('telemetry and radar order workouts by completion instant then ID', () => {
  const history = [80, 90, 100].map((weight, i) => ({
    ...workout(-i, entry(bench, [[weight, 1]])), id: String(i), completedAt: now.toISOString(),
  }));
  for (const input of [history, [...history].reverse()]) {
    const points = exerciseTelemetrySeries(input, bench.id, 'kg', false);
    assert.deepEqual(points.map(p => p.weight), [80, 90, 100]);
    assert.deepEqual(points.map(p => p.isPr), [false, true, true]);
    assert.equal(overloadRadar(input, catalog, 'kg').progressing[0].latestValue, 100);
  }
});

test('picker includes untrained exercises and agrees with radar at three qualifying sessions', () => {
  const history = [
    workout(0, entry(bench, [[90, 10]]), entry(pull, [[0, 10]])),
    workout(-2, entry(bench, [[90, 1]])), workout(-1, entry(bench, [[90, 1]])),
    active, warmups,
  ];
  const picker = exercisePickerSummaries([pull, bench, squat], history, 'kg');
  assert.deepEqual(picker.map(p => p.sessionCount), [1, 3, 0]);
  assert.equal(picker[0].status, null);
  assert.equal(picker[0].lastTrainedAt, history[0].startedAt);
  assert.equal(picker[1].deltaPercent, 16.7);
  assert.equal(picker[1].status, 'progressing');
  assert.equal(picker[1].deltaPercent, overloadRadar(history, catalog, 'kg').all[0].deltaPercent);
  assert.deepEqual(picker[2], { exercise: squat, sessionCount: 0, lastTrainedAt: null, deltaPercent: null, status: null });
});

test('radar applies the threshold before rounding percentage labels', () => {
  const trend = (load: number) => {
    const sessions = [80, 80, load, load].map((w, i) => workout(i - 3, entry(bench, [[w, 1]])));
    return overloadRadar(sessions, catalog, 'kg').all[0].status;
  };
  assert.equal(trend(81.6), 'progressing');
  assert.equal(trend(81.59), 'plateau');
  assert.equal(trend(78.4), 'declining');
  assert.equal(trend(78.41), 'plateau');
});

test('telemetry groups entries, converts load, and pins heavier singles and higher E1RMs against all prior sessions', () => {
  const first = workout(-4, entry(bench, [[80, 10]]));
  const heavy = workout(-3, entry(bench, [[90, 1]]));
  const tie = workout(-2, entry(bench, [[80, 10]]));
  const mixed = workout(-1, entry(bench, [[100, 2], [200, 5, 'warmup']]),
    entry(bench, [[200, 8, 'failure']], 'lbs'), entry(squat, [[200, 10]]));
  const lower = workout(0, entry(bench, [[85, 5]]));
  const history = [lower, mixed, tie, active, heavy, first, warmups];
  const points = exerciseTelemetrySeries(history, bench.id, 'kg', false);
  assert.deepEqual(points.map(p => p.session), [first, heavy, tie, mixed, lower]);
  assert.deepEqual(points.map(p => p.isPr), [false, true, false, true, false]);
  assert.deepEqual(points[3], {
    session: mixed, dateLabel: new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' }).format(date(-1)),
    e1rm: 114.9, weight: 100, reps: 8, volume: 925.75, qualifyingSets: 2,
    topSetLabel: '90.7 kg × 8', isPr: true,
  });
  assert.equal(history[0], lower);
  assert.deepEqual(exerciseTelemetrySeries(history, 'missing', 'kg', false), []);
});

test('changing display units or adding a warmup cannot turn a tied E1RM into a PR', () => {
  const first = workout(-1, entry(bench, [[50, 12]]));
  const tie = workout(0, entry(bench, [[60, 5]]), entry(bench, [[95, 5, 'warmup']], 'lbs'));
  for (const unit of ['kg', 'lbs'] as const) {
    const points = exerciseTelemetrySeries([tie, first], bench.id, unit, false);
    assert.deepEqual(points.map(p => p.isPr), [false, false]);
  }
});

test('bodyweight telemetry uses total reps for volume and best reps for PRs and brackets', () => {
  const history = [
    workout(0, entry(pull, [[0, 10], [0, 9, 'dropset'], [0, 18, 'warmup']])),
    workout(-1, entry(pull, [[0, 8]])), workout(-2, entry(pull, [[0, 8]])),
  ];
  const points = exerciseTelemetrySeries(history, pull.id, 'lbs', true);
  assert.deepEqual(points.map(p => p.isPr), [false, false, true]);
  assert.equal(points[2].topSetLabel, '10 reps');
  assert.equal(points[2].volume, 19);
  assert.equal(points[2].e1rm, 0);
  assert.equal(points[2].qualifyingSets, 2);
  const brackets = exerciseRepBrackets(history.reverse(), pull.id, 'lbs', true);
  assert.deepEqual(brackets.map(b => b.best?.reps ?? null), [null, null, 10, null, null]);
});

test('brackets retain the best estimated max in each range with source session and date', () => {
  const older = workout(-1, entry(bench, [[200, 3], [180, 4], [160, 7], [140, 11], [120, 16]], 'lbs'));
  const newer = workout(0, entry(bench, [[85, 1], [80, 6], [75, 10], [60, 15], [45, 20]]));
  const brackets = exerciseRepBrackets([older, newer, warmups, active], bench.id, 'kg', false);
  assert.deepEqual(brackets.map(b => b.bracket), ['1-3', '4-6', '7-10', '11-15', '16+']);
  assert.deepEqual(brackets.map(b => b.best?.reps), [3, 6, 10, 15, 16]);
  assert.deepEqual(brackets[0].best, {
    weight: 90.7, reps: 3, e1rm: 99.8, date: older.startedAt, sessionId: older.id,
  });
  assert.ok(exerciseRepBrackets([], bench.id, 'kg', false).every(b => b.best === null));
  const zeroWeighted = workout(0, entry(bench, [[0, 8]]));
  assert.ok(
    exerciseRepBrackets([zeroWeighted], bench.id, 'kg', false).every(
      (b) => b.best === null
    )
  );
});

test('bracket winners use exact kg scores and break ties by completion and ID', () => {
  const heavier = workout(-1, entry(bench, [[100, 1]], 'lbs'));
  const lighter = workout(0, entry(bench, [[45.35, 1]]));
  const tie = { ...heavier, id: 'z', completedAt: lighter.completedAt };
  for (const unit of ['kg', 'lbs'] as const) {
    const winner = (...sessions: Session[]) => exerciseRepBrackets(sessions, bench.id, unit, false)[0].best?.sessionId;
    assert.equal(winner(lighter, heavier), heavier.id);
    assert.equal(winner(heavier, tie), tie.id);
    assert.equal(winner({ ...tie, id: 'a' }, tie), tie.id);
  }
});

test('monthly summary uses local zero-based months, aggregates by day and skips absent durations', () => {
  const first = { ...training(-10, 8), durationSeconds: null };
  const second = workout(-10, entry(bench, [[100, 5]], 'lbs'));
  const last = { ...training(20), startedAt: new Date(+date(21) - 1).toISOString(), durationSeconds: 0 };
  const sessions = [first, second, last, warmups, active, training(-11), training(21)];
  const result = monthlyHistorySummary(sessions, 2026, 2, 'kg');
  assert.equal(result.sessionCount, 4);
  assert.equal(result.workingSets, 10);
  assert.equal(result.tonnage, 1126.8);
  assert.equal(result.avgDurationSeconds, 1800);
  assert.deepEqual(result.days[1], { sets: 9, sessions: [first, second], intensity: 2 });
  assert.equal(result.days[11].intensity, 0);
  assert.equal(result.days[31].sets, 1);
  assert.deepEqual(monthlyHistorySummary(sessions, 2025, 2, 'kg'), {
    days: {}, sessionCount: 0, workingSets: 0, tonnage: 0, avgDurationSeconds: null,
  });
});

test('history combines routine, primary or secondary muscle and local day without reordering', () => {
  const a = { ...training(0), routineName: 'A' };
  const b = { ...training(0), routineName: 'B' };
  const prior = { ...training(-1), routineName: 'A' };
  const other = { ...workout(0, entry(pull, [[0, 10]])), routineName: 'A' };
  const history = [a, b, prior, other, warmups, active];
  assert.deepEqual(filterHistorySessions(history, catalog, { routineName: null, dateKey: null, muscle: null }), history.slice(0, -1));
  assert.deepEqual(filterHistorySessions(history, catalog, { muscle: 'Chest' }), [a, b, prior]);
  assert.deepEqual(filterHistorySessions(history, catalog, {
    routineName: 'A', muscle: 'Triceps', dateKey: '2026-03-11',
  }), [a]);
  assert.deepEqual(filterHistorySessions(history, new Map(), { muscle: 'Chest' }), []);
});
