import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  coverageSessions,
  effectiveVolume,
  focusLevel,
  formatRelativeWorkoutDay,
  formatSessionSetValue,
  lastWorkoutRecap,
  muscleCoverage,
  recentPRs,
  sessionDetailSummary,
  sessionPRsByHistory,
  weekSessions,
  weeklyStats,
} from './volume.ts';
import type { Session, WeightUnit } from './types.ts';
import { createMemoryRepository } from '../data/memory-repository.ts';
import { BUILTIN_EXERCISES } from './exercises.ts';
test('Local Monday inclusive through Sunday 23:59:59.999, including secondary credit', async () => {
  const repo = createMemoryRepository();
  const s = await repo.startActiveSession();
  const ex = BUILTIN_EXERCISES.find(
    (e) => e.id === 'flat-barbell-bench-press'
  )!;
  const entry = await repo.addExerciseEntry(s.id, {
    exerciseId: ex.id,
    exerciseName: ex.name,
    initialSetCount: 4,
  });
  for (const [i, category] of (
    ['warmup', 'failure', 'dropset', 'working'] as const
  ).entries())
    await repo.updateSet(entry.sets[i].id, {
      category,
      weight: 90,
      reps: 7,
      completed: true,
    });
  const finished = await repo.finishActiveSession(s.id);
  const monday = +new Date(2026, 11, 14),
    next = +new Date(2026, 11, 21);
  const history = [monday - 1, monday, next - 1, next].map((t) => ({
    ...finished,
    startedAt: new Date(t).toISOString(),
  }));
  const week = weekSessions(history, new Date(2026, 11, 20, 21));
  assert.deepEqual(week, history.slice(1, 3));
  const stats = weeklyStats(
    [
      { ...week[0], durationSeconds: 2700 },
      { ...week[1], durationSeconds: null },
      { ...week[0], durationSeconds: 1800 },
    ],
    'kg'
  );
  assert.equal(stats.workingSets, 9);
  assert.equal(stats.totalVolume, 5670);
  assert.equal(stats.byExercise.get(ex.name), 9);
  assert.equal(stats.totalDurationSeconds, 4500);
  assert.equal(stats.timedSessions, 2);
  assert.equal(stats.sessions.length, 3);
  assert.equal(stats.sessions[0].volume, 1890);
  assert.deepEqual(stats.sessions[0].exercises, [
    { exerciseName: ex.name, workingSets: 3, volume: 1890 },
  ]);
  const imperialStats = weeklyStats(
    [
      {
        ...week[0],
        entries: [
          ...week[0].entries,
          {
            ...week[0].entries[0],
            id: 'entry-lbs',
            unit: 'lbs',
            sets: [
              {
                ...week[0].entries[0].sets[3],
                id: 'set-lbs',
                weight: 100,
                reps: 10,
                completed: true,
              },
            ],
          },
        ],
      },
    ],
    'kg'
  );
  assert.equal(imperialStats.totalVolume, 2343.59);
  assert.deepEqual(imperialStats.sessions[0].exercises, [
    { exerciseName: ex.name, workingSets: 4, volume: 2343.59 },
  ]);
  const untimed = weeklyStats([{ ...week[0], durationSeconds: null }]);
  assert.equal(untimed.timedSessions, 0);
  assert.equal(untimed.totalDurationSeconds, 0);
  const groups = effectiveVolume(week, new Map([[ex.id, ex]]));
  assert.equal(groups[0].total, 6);
  assert.equal(groups[1].total, 3);
  assert.equal(groups[1].details.get(ex.name), 3);
});

test('Last 7 days starts six local midnights ago and includes all of today', async () => {
  const repo = createMemoryRepository();
  const active = await repo.startActiveSession();
  const now = new Date(2026, 0, 2, 12);
  const start = +new Date(2025, 11, 27);
  const end = +new Date(2026, 0, 3);
  const history = [start - 1, start, end - 1, end].map(t => ({
    ...active, status: 'completed' as const, startedAt: new Date(t).toISOString(),
  }));
  const sessions = [...history, { ...active, startedAt: now.toISOString() }];
  assert.deepEqual(coverageSessions(sessions, 'Last 7 days', now), history.slice(1, 3));
  assert.deepEqual(coverageSessions(sessions, 'All time', now), history);
});

test('coverage counts direct work once, credits secondary sets and converts tonnage', async () => {
  const repo = createMemoryRepository();
  const session = await repo.startActiveSession();
  const ex = BUILTIN_EXERCISES.find(e => e.id === 'flat-barbell-bench-press')!;
  const catalog = new Map([[ex.id, ex]]);
  const entry = await repo.addExerciseEntry(session.id, {
    exerciseId: ex.id, exerciseName: ex.name, initialSetCount: 1,
  });
  const set = { ...entry.sets[0], completed: true, weight: 100, reps: 5 };
  const finished = { ...session, status: 'completed' as const, entries: [
    { ...entry, sets: [set, { ...set, completed: false }, { ...set, category: 'warmup' as const }] },
    { ...entry, unit: 'lbs' as const, sets: [set] },
    { ...entry, exerciseId: 'missing', sets: [{ ...set, weight: 0 }] },
  ] };
  const report = muscleCoverage([session, finished], catalog, 'kg');
  assert.equal(report.workingSets, 3);
  assert.equal(report.unmapped, 1);
  assert.equal(report.tonnage, 726.8);
  assert.equal(report.rows.length, 13);
  const chest = report.rows[0];
  assert.equal(chest.share, 2 / 3);
  assert.equal(chest.tonnage, report.tonnage);
  assert.deepEqual(chest.details.get(ex.name), { direct: 2, secondary: 0 });
  const helper = report.rows.find(row => row.group === ex.secondaryMuscles[0])!;
  assert.equal(helper.total, 1);
  assert.equal(helper.secondary, 2);
  assert.equal(helper.tonnage, 0);
  assert.equal(helper.level, 'No direct sets');
  assert.equal(muscleCoverage([finished], catalog, 'lbs').tonnage, 1602.31);
  const imperial = { ...finished, entries: [finished.entries[1], finished.entries[1]] };
  const combined = muscleCoverage([imperial], catalog, 'kg');
  assert.equal(combined.tonnage, 453.59);
  assert.equal(combined.rows[0].tonnage, 453.59);
});

test('empty coverage and exact focus boundaries', () => {
  const empty = muscleCoverage([], new Map(), 'kg');
  assert.ok(empty.rows.every(row => row.share === 0 && row.total === 0));
  assert.deepEqual([0, 0.079, 0.08, 0.179, 0.18, 1].map(focusLevel),
    ['No direct sets', 'Light', 'Moderate', 'Moderate', 'High', 'High']);
});

test('recentPRs dedupes repeated entries per session, handles mixed units, skips active sessions, and caps at 3', () => {
  const makeSession = (
    id: string,
    startedAt: string,
    status: 'completed' | 'in_progress',
    entries: { id: string; unit: WeightUnit; weight: number; reps: number; exerciseId?: string; exerciseName?: string }[]
  ): Session => ({
    id,
    status,
    startedAt,
    completedAt: status === 'completed' ? startedAt : null,
    durationSeconds: 1800,
    note: '',
    routineName: null,
    entries: entries.map((e, entryOrder) => ({
      id: e.id,
      sessionId: id,
      exerciseId: e.exerciseId ?? 'flat-barbell-bench-press',
      exerciseName: e.exerciseName ?? 'Bench',
      unit: e.unit,
      entryOrder,
      sets: [
        {
          id: e.id + '-s1',
          exerciseEntryId: e.id,
          setOrder: 1,
          weight: e.weight,
          reps: e.reps,
          category: 'working',
          completed: true,
        },
      ],
    })),
  });

  const base = makeSession('s1', '2026-12-01T10:00:00Z', 'completed', [
    { id: 'e1', unit: 'kg', weight: 80, reps: 8 },
  ]);
  const dupDesc = makeSession('s2', '2026-12-02T10:00:00Z', 'completed', [
    { id: 'e2a', unit: 'kg', weight: 90, reps: 8 },
    { id: 'e2b', unit: 'kg', weight: 85, reps: 8 },
  ]);
  const benchPR = (setId: string, value: string) => ({
    setId, exerciseName: 'Bench', kind: 'Est. 1RM PR', value,
  });
  assert.deepEqual(recentPRs([dupDesc, base], new Map()), [benchPR('e2a-s1', '90 kg × 8')]);
  const tied = { ...dupDesc, completedAt: base.completedAt };
  assert.deepEqual(recentPRs([base, tied], new Map()), [benchPR('e2a-s1', '90 kg × 8')]);

  const dupAsc = makeSession('s2-asc', '2026-12-02T10:00:00Z', 'completed', [
    { id: 'e2c', unit: 'kg', weight: 85, reps: 8 },
    { id: 'e2d', unit: 'kg', weight: 90, reps: 8 },
  ]);
  assert.deepEqual(recentPRs([dupAsc, base], new Map()), [benchPR('e2d-s1', '90 kg × 8')]);

  const pullUp = BUILTIN_EXERCISES.find(e => e.id === 'pull-ups')!;
  const bodyweight = {
    exerciseId: pullUp.id, exerciseName: 'Pull-up · Wide grip', unit: 'kg' as const, weight: 0,
  };
  const first = makeSession('first', '2026-12-01T11:00:00Z', 'completed', [
    { ...bodyweight, id: 'bw1', reps: 10 },
  ]);
  const records = makeSession('records', '2026-12-02T11:00:00Z', 'completed', [
    { id: 'heavy', unit: 'kg', weight: 105, reps: 2 },
    { ...bodyweight, id: 'bw2', reps: 12 },
  ]);
  assert.deepEqual(recentPRs([records, first, base], new Map([[pullUp.id, pullUp]])), [
    { setId: 'heavy-s1', exerciseName: 'Bench', kind: 'Weight PR', value: '105 kg × 2' },
    { setId: 'bw2-s1', exerciseName: 'Pull-up · Wide grip', kind: 'Rep PR', value: '12 reps' },
  ]);

  const mixedUnits = makeSession('s3', '2026-12-03T10:00:00Z', 'completed', [
    { id: 'e3a', unit: 'kg', weight: 92, reps: 8 },
    { id: 'e3b', unit: 'lbs', weight: 210, reps: 8 },
  ]);
  assert.deepEqual(recentPRs([mixedUnits, dupDesc, base], new Map()), [
    benchPR('e3b-s1', '210 lbs × 8'),
    benchPR('e2a-s1', '90 kg × 8'),
  ]);

  const newer1 = makeSession('s4', '2026-12-04T10:00:00Z', 'completed', [
    { id: 'e4', unit: 'kg', weight: 100, reps: 8 },
  ]);
  const newer2 = makeSession('s5', '2026-12-05T10:00:00Z', 'completed', [
    { id: 'e5', unit: 'kg', weight: 105, reps: 8 },
  ]);
  const active = makeSession('s6', '2026-12-06T10:00:00Z', 'in_progress', [
    { id: 'e6', unit: 'kg', weight: 200, reps: 8 },
  ]);
  assert.deepEqual(
    recentPRs([active, newer2, newer1, mixedUnits, dupDesc, base], new Map()),
    [
      benchPR('e5-s1', '105 kg × 8'),
      benchPR('e4-s1', '100 kg × 8'),
      benchPR('e3b-s1', '210 lbs × 8'),
    ]
  );

  // Warmup-only entry in lbs must not flip rounding on an equal-E1RM kg lift.
  const prior50 = makeSession('p1', '2026-12-01T10:00:00Z', 'completed', [
    { id: 'pe1', unit: 'kg', weight: 50, reps: 12 },
  ]);
  const equalWithLbsWarmup = (order: 'kg-first' | 'lbs-first'): Session => {
    const kgEntry = {
      id: 'eq-kg',
      sessionId: 'eq',
      exerciseId: 'flat-barbell-bench-press',
      exerciseName: 'Bench',
      unit: 'kg' as const,
      entryOrder: order === 'kg-first' ? 0 : 1,
      sets: [
        {
          id: 'eq-kg-s1',
          exerciseEntryId: 'eq-kg',
          setOrder: 1,
          weight: 60,
          reps: 5,
          category: 'working' as const,
          completed: true,
        },
      ],
    };
    const lbsWarmup = {
      id: 'eq-lbs',
      sessionId: 'eq',
      exerciseId: 'flat-barbell-bench-press',
      exerciseName: 'Bench',
      unit: 'lbs' as const,
      entryOrder: order === 'kg-first' ? 1 : 0,
      sets: [
        {
          id: 'eq-lbs-s1',
          exerciseEntryId: 'eq-lbs',
          setOrder: 1,
          weight: 95,
          reps: 5,
          category: 'warmup' as const,
          completed: true,
        },
      ],
    };
    return {
      ...prior50,
      id: 'eq',
      startedAt: '2026-12-02T10:00:00Z',
      completedAt: '2026-12-02T10:00:00Z',
      entries: order === 'kg-first' ? [kgEntry, lbsWarmup] : [lbsWarmup, kgEntry],
    };
  };
  assert.deepEqual(recentPRs([equalWithLbsWarmup('kg-first'), prior50], new Map()), []);
  assert.deepEqual(recentPRs([equalWithLbsWarmup('lbs-first'), prior50], new Map()), []);
});

test('lastWorkoutRecap picks latest completed session, converts mixed units, and scopes PRs to that session', () => {
  const bench = BUILTIN_EXERCISES.find(
    (e) => e.id === 'flat-barbell-bench-press'
  )!;
  const pullUp = BUILTIN_EXERCISES.find((e) => e.id === 'pull-ups')!;
  const catalog = new Map([
    [bench.id, bench],
    [pullUp.id, pullUp],
  ]);

  const makeSession = (
    id: string,
    startedAt: string,
    status: 'completed' | 'in_progress',
    routineName: string | null,
    entries: Session['entries']
  ): Session => ({
    id,
    status,
    startedAt,
    completedAt: status === 'completed' ? startedAt : null,
    durationSeconds: 3000,
    note: '',
    routineName,
    entries,
  });

  assert.equal(lastWorkoutRecap([], catalog, 'kg'), null);

  const activeOnly = makeSession(
    'active',
    '2026-12-31T10:00:00Z',
    'in_progress',
    'Push',
    []
  );
  assert.equal(lastWorkoutRecap([activeOnly], catalog, 'kg'), null);

  const first = makeSession(
    's1',
    '2026-12-28T10:00:00Z',
    'completed',
    'Upper A',
    [
      {
        id: 'e1',
        sessionId: 's1',
        exerciseId: bench.id,
        exerciseName: bench.name,
        unit: 'kg',
        entryOrder: 0,
        sets: [
          {
            id: 's1-1',
            exerciseEntryId: 'e1',
            setOrder: 1,
            weight: 80,
            reps: 8,
            category: 'working',
            completed: true,
          },
        ],
      },
    ]
  );

  const second = makeSession(
    's2',
    '2026-12-30T10:00:00Z',
    'completed',
    'Push PR Day',
    [
      {
        id: 'e2',
        sessionId: 's2',
        exerciseId: bench.id,
        exerciseName: bench.name,
        unit: 'kg',
        entryOrder: 0,
        sets: [
          {
            id: 's2-w',
            exerciseEntryId: 'e2',
            setOrder: 1,
            weight: 60,
            reps: 10,
            category: 'warmup',
            completed: true,
          },
          {
            id: 's2-1',
            exerciseEntryId: 'e2',
            setOrder: 2,
            weight: 90,
            reps: 8,
            category: 'working',
            completed: true,
          },
          {
            id: 's2-u',
            exerciseEntryId: 'e2',
            setOrder: 3,
            weight: 95,
            reps: 5,
            category: 'working',
            completed: false,
          },
        ],
      },
      {
        id: 'e3',
        sessionId: 's2',
        exerciseId: bench.id,
        exerciseName: bench.name,
        unit: 'lbs',
        entryOrder: 1,
        sets: [
          {
            id: 's2-2',
            exerciseEntryId: 'e3',
            setOrder: 1,
            weight: 100,
            reps: 10,
            category: 'failure',
            completed: true,
          },
        ],
      },
    ]
  );

  // Pass unsorted history + an in-progress session; should still select `second`.
  const recap = lastWorkoutRecap([second, activeOnly, first], catalog, 'kg');
  assert.ok(recap);
  assert.equal(recap.session.id, 's2');
  assert.equal(recap.title, 'Push PR Day');
  assert.equal(recap.workingSets, 2);
  assert.equal(recap.exerciseCount, 2);
  assert.equal(recap.volume, 1173.59);
  assert.equal(recap.durationSeconds, 3000);
  assert.deepEqual(recap.prs, [
    {
      setId: 's2-1',
      exerciseName: bench.name,
      kind: 'Est. 1RM PR',
      value: '90 kg × 8',
    },
  ]);

  // A subsequent deload session with no PRs must show 0 PRs (never older PRs).
  const deload = makeSession(
    's3',
    '2026-12-31T08:00:00Z',
    'completed',
    null,
    [
      {
        id: 'e4',
        sessionId: 's3',
        exerciseId: pullUp.id,
        exerciseName: pullUp.name,
        unit: 'kg',
        entryOrder: 0,
        sets: [
          {
            id: 's3-1',
            exerciseEntryId: 'e4',
            setOrder: 1,
            weight: 0,
            reps: 10,
            category: 'working',
            completed: true,
          },
        ],
      },
    ]
  );
  const deloadRecap = lastWorkoutRecap([deload, second, first], catalog, 'kg');
  assert.ok(deloadRecap);
  assert.equal(deloadRecap.session.id, 's3');
  assert.equal(deloadRecap.title, 'Back Session');
  assert.equal(deloadRecap.volume, 0);
  assert.equal(deloadRecap.workingSets, 1);
  assert.deepEqual(deloadRecap.prs, []);
});

test('formatRelativeWorkoutDay formats local day offsets and invalid dates cleanly', () => {
  const now = new Date(2026, 11, 31, 16, 0, 0);
  assert.equal(
    formatRelativeWorkoutDay(new Date(2026, 11, 31, 6, 30).toISOString(), now),
    'Today'
  );
  assert.equal(
    formatRelativeWorkoutDay(new Date(2026, 11, 30, 22, 15).toISOString(), now),
    'Yesterday'
  );
  assert.equal(
    formatRelativeWorkoutDay(new Date(2026, 11, 28, 9, 0).toISOString(), now),
    '3 days ago'
  );
  assert.equal(
    formatRelativeWorkoutDay(new Date(2026, 11, 25, 9, 0).toISOString(), now),
    '6 days ago'
  );
  assert.notEqual(
    formatRelativeWorkoutDay(new Date(2026, 11, 24, 9, 0).toISOString(), now),
    '7 days ago'
  );
  assert.equal(formatRelativeWorkoutDay('not-a-date', now), 'not-a-date');
});

test('sessionDetailSummary computes volume, muscle shares, top sets, bodyweight formatting, and PR map', () => {
  const squat = BUILTIN_EXERCISES.find((e) => e.id === 'barbell-squat')!;
  const rdl = BUILTIN_EXERCISES.find((e) => e.id === 'romanian-deadlift')!;
  const pullUp = BUILTIN_EXERCISES.find((e) => e.id === 'pull-ups')!;
  const catalog = new Map([
    [squat.id, squat],
    [rdl.id, rdl],
    [pullUp.id, pullUp],
  ]);

  const prior: Session = {
    id: 's-prior',
    startedAt: '2026-12-20T10:00:00Z',
    completedAt: '2026-12-20T11:00:00Z',
    durationSeconds: 3600,
    routineName: 'Lower A',
    note: '',
    status: 'completed',
    entries: [
      {
        id: 'p1',
        sessionId: 's-prior',
        exerciseId: squat.id,
        exerciseName: squat.name,
        unit: 'kg',
        entryOrder: 0,
        sets: [
          {
            id: 'p1-1',
            exerciseEntryId: 'p1',
            setOrder: 1,
            weight: 100,
            reps: 5,
            category: 'working',
            completed: true,
          },
        ],
      },
    ],
  };

  const target: Session = {
    id: 's-target',
    startedAt: '2026-12-29T18:05:00Z',
    completedAt: '2026-12-29T19:05:00Z',
    durationSeconds: 3600,
    routineName: 'Lower A',
    note: '',
    status: 'completed',
    entries: [
      {
        id: 'e-squat',
        sessionId: 's-target',
        exerciseId: squat.id,
        exerciseName: squat.name,
        unit: 'kg',
        entryOrder: 0,
        sets: [
          {
            id: 'sq-w',
            exerciseEntryId: 'e-squat',
            setOrder: 1,
            weight: 70,
            reps: 5,
            category: 'warmup',
            completed: true,
          },
          {
            id: 'sq-1',
            exerciseEntryId: 'e-squat',
            setOrder: 2,
            weight: 117.5,
            reps: 6,
            category: 'working',
            completed: true,
          },
          {
            id: 'sq-2',
            exerciseEntryId: 'e-squat',
            setOrder: 3,
            weight: 117.5,
            reps: 5,
            category: 'working',
            completed: true,
          },
        ],
      },
      {
        id: 'e-rdl',
        sessionId: 's-target',
        exerciseId: rdl.id,
        exerciseName: rdl.name,
        unit: 'kg',
        entryOrder: 1,
        sets: [
          {
            id: 'rdl-1',
            exerciseEntryId: 'e-rdl',
            setOrder: 1,
            weight: 100,
            reps: 8,
            category: 'working',
            completed: true,
          },
        ],
      },
      {
        id: 'e-bw',
        sessionId: 's-target',
        exerciseId: pullUp.id,
        exerciseName: pullUp.name,
        unit: 'kg',
        entryOrder: 2,
        sets: [
          {
            id: 'bw-1',
            exerciseEntryId: 'e-bw',
            setOrder: 1,
            weight: 0,
            reps: 12,
            category: 'working',
            completed: true,
          },
        ],
      },
    ],
  };

  const summary = sessionDetailSummary(target, [prior, target], catalog, 'kg');
  assert.equal(summary.workingSets, 4);
  assert.equal(summary.exerciseCount, 3);
  assert.equal(summary.volume, 2092.5);
  assert.equal(summary.muscleShares.length, 3);
  assert.equal(summary.muscleShares[0].group, 'Quads');
  assert.equal(summary.muscleShares[0].directSets, 2);
  assert.equal(summary.muscleShares[0].share, 0.5);
  assert.equal(summary.prs.length, 1);
  assert.equal(summary.prBySetId.has('sq-1'), true);

  const sqSummary = summary.byEntryId.get('e-squat')!;
  assert.equal(sqSummary.workingSets, 2);
  assert.equal(sqSummary.warmupSets, 1);
  assert.equal(sqSummary.topSetLabel, '117.5 kg × 6');
  assert.equal(sqSummary.hasPR, true);

  const bwSummary = summary.byEntryId.get('e-bw')!;
  assert.equal(bwSummary.isBodyweight, true);
  assert.equal(bwSummary.topSetLabel, '12 reps');
  assert.equal(bwSummary.volume, 0);

  assert.equal(
    formatSessionSetValue({ weight: 10, reps: 8 }, 'kg', true),
    'BW +10 kg × 8'
  );
  assert.equal(
    formatSessionSetValue({ weight: null, reps: 8 }, 'kg', false),
    '—'
  );
  assert.equal(
    formatSessionSetValue({ weight: 0, reps: 1 }, 'kg', true),
    '1 rep'
  );
});

test('sessionDetailSummary includes an Unmapped muscle share segment and detects bodyweight PRs without a full catalog', () => {
  const bench = BUILTIN_EXERCISES.find(
    (e) => e.id === 'flat-barbell-bench-press'
  )!;
  const pullUp = BUILTIN_EXERCISES.find((e) => e.id === 'pull-ups')!;

  const priorBw: Session = {
    id: 'bw-prior',
    startedAt: '2026-12-20T10:00:00Z',
    completedAt: '2026-12-20T10:30:00Z',
    durationSeconds: 1800,
    routineName: null,
    note: '',
    status: 'completed',
    entries: [
      {
        id: 'bw-p-e1',
        sessionId: 'bw-prior',
        exerciseId: pullUp.id,
        exerciseName: pullUp.name,
        unit: 'kg',
        entryOrder: 0,
        sets: [
          {
            id: 'bw-p-s1',
            exerciseEntryId: 'bw-p-e1',
            setOrder: 1,
            weight: 0,
            reps: 10,
            category: 'working',
            completed: true,
          },
        ],
      },
    ],
  };

  const nextBw: Session = {
    id: 'bw-next',
    startedAt: '2026-12-22T10:00:00Z',
    completedAt: '2026-12-22T10:30:00Z',
    durationSeconds: 1800,
    routineName: null,
    note: '',
    status: 'completed',
    entries: [
      {
        id: 'bw-n-e1',
        sessionId: 'bw-next',
        exerciseId: pullUp.id,
        exerciseName: pullUp.name,
        unit: 'kg',
        entryOrder: 0,
        sets: [
          {
            id: 'bw-n-s1',
            exerciseEntryId: 'bw-n-e1',
            setOrder: 1,
            weight: 0,
            reps: 12,
            category: 'working',
            completed: true,
          },
        ],
      },
    ],
  };

  const emptyCatalog = new Map();
  const prIndex = sessionPRsByHistory([priorBw, nextBw], emptyCatalog);
  const bwSummary = sessionDetailSummary(
    nextBw,
    [priorBw, nextBw],
    emptyCatalog,
    'kg',
    prIndex
  );
  assert.equal(bwSummary.prs.length, 1);
  assert.equal(bwSummary.prs[0].kind, 'Rep PR');
  assert.equal(bwSummary.prs[0].value, '12 reps');
  assert.equal(bwSummary.byEntryId.get('bw-n-e1')?.isBodyweight, true);
  assert.equal(bwSummary.byEntryId.get('bw-n-e1')?.hasPR, true);
  assert.deepEqual(
    recentPRs([priorBw, nextBw], emptyCatalog, prIndex),
    bwSummary.prs
  );
  assert.deepEqual(
    lastWorkoutRecap([priorBw, nextBw], emptyCatalog, 'kg', prIndex)?.prs,
    bwSummary.prs
  );

  const mixedMapped: Session = {
    id: 'mixed-mapped',
    startedAt: '2026-12-25T10:00:00Z',
    completedAt: '2026-12-25T10:45:00Z',
    durationSeconds: 2700,
    routineName: null,
    note: '',
    status: 'completed',
    entries: [
      {
        id: 'mm-e1',
        sessionId: 'mixed-mapped',
        exerciseId: bench.id,
        exerciseName: bench.name,
        unit: 'kg',
        entryOrder: 0,
        sets: [
          {
            id: 'mm-s1',
            exerciseEntryId: 'mm-e1',
            setOrder: 1,
            weight: 80,
            reps: 5,
            category: 'working',
            completed: true,
          },
        ],
      },
      {
        id: 'mm-e2',
        sessionId: 'mixed-mapped',
        exerciseId: 'removed-custom-exercise',
        exerciseName: 'Mystery Press',
        unit: 'kg',
        entryOrder: 1,
        sets: [
          {
            id: 'mm-s2',
            exerciseEntryId: 'mm-e2',
            setOrder: 1,
            weight: 40,
            reps: 10,
            category: 'working',
            completed: true,
          },
        ],
      },
    ],
  };

  const mixedSummary = sessionDetailSummary(
    mixedMapped,
    [mixedMapped],
    new Map([[bench.id, bench]]),
    'kg'
  );
  assert.equal(mixedSummary.workingSets, 2);
  assert.equal(mixedSummary.volume, 800);
  assert.deepEqual(mixedSummary.muscleShares, [
    { group: 'Chest', directSets: 1, share: 0.5 },
    { group: 'Unmapped', directSets: 1, share: 0.5 },
  ]);
});
