import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  formatCompactDuration,
  formatElapsedDuration,
  getElapsedSeconds,
  normalizeSessionName,
  parseRepsInput,
  parseWeightInput,
  sessionAutoTitle,
  sessionDisplayTitle,
  summarizeCompletedSession,
  validateSetState,
  validateSettingsUpdate,
} from './sessions.ts';
import {
  AUTO_START_REST_MODES,
  DEFAULT_SETTINGS,
  type AppSettings,
  type MuscleGroup,
  type Session,
  type SetCategory,
} from './types.ts';

test('settings preserve independent units, rest modes and a nullable backup time', () => {
  const patch = {
    keepScreenAwake: true,
    measurementUnit: 'in',
    lastBackupAt: '2026-12-25T08:00:00+08:00',
    availablePlates: { kg: [20, 10, 5, 2.5], lbs: [45, 25, 10, 5] },
  } as const;
  for (const autoStartRestMode of AUTO_START_REST_MODES) {
    const next = validateSettingsUpdate(DEFAULT_SETTINGS, {
      ...patch,
      availablePlates: { kg: [5, 20, 2.5, 10, 20], lbs: [5, 45, 10, 25] },
      autoStartRestMode,
    });
    assert.deepEqual(next, { ...DEFAULT_SETTINGS, ...patch, autoStartRestMode });
    assert.deepEqual(validateSettingsUpdate(next, {}), next);
    assert.equal(validateSettingsUpdate(next, { lastBackupAt: null }).lastBackupAt, null);
  }
});

test('settings reject invalid awake flags, modes, measurement units, available plates and backup timestamps', () => {
  for (const patch of [
    { keepScreenAwake: 1 }, { keepScreenAwake: null },
    { autoStartRestMode: 'working' }, { autoStartRestMode: null },
    { measurementUnit: 'mm' }, { measurementUnit: null },
    { availablePlates: null }, { availablePlates: { kg: [20] } },
    { availablePlates: { kg: [33], lbs: [45] } },
    { availablePlates: { kg: [20], lbs: [1.25] } },
    { lastBackupAt: 0 }, { lastBackupAt: 'invalid' }, { lastBackupAt: '12/25/2026' },
    { lastBackupAt: '2026-02-30T08:00:00Z' },
  ]) {
    assert.throws(() => validateSettingsUpdate(DEFAULT_SETTINGS, patch as Partial<AppSettings>));
  }
});

test('parseWeightInput accepts nonnegative weights and rejects unfinished or invalid input', () => {
  for (const raw of ['', ' \t\n']) {
    assert.deepEqual(parseWeightInput(raw), { kind: 'empty' }, JSON.stringify(raw));
  }
  for (const [raw, value] of [
    ['0', 0],
    ['62', 62],
    [' 62.5 ', 62.5],
    ['.5', 0.5],
    ['62,5', 62.5],
    [',5', 0.5],
  ] as const) {
    assert.deepEqual(parseWeightInput(raw), { kind: 'valid', value }, raw);
  }
  for (const raw of ['62.', '62,', '.', ',', '-1', '-62.5', 'heavy', '62kg', '1e2']) {
    assert.deepEqual(parseWeightInput(raw), { kind: 'invalid' }, raw);
  }
});

test('parseRepsInput accepts positive safe integers only', () => {
  for (const raw of ['', ' \t\n']) {
    assert.deepEqual(parseRepsInput(raw), { kind: 'empty' }, JSON.stringify(raw));
  }
  for (const [raw, value] of [['1', 1], ['12', 12], [' 8 ', 8]] as const) {
    assert.deepEqual(parseRepsInput(raw), { kind: 'valid', value }, raw);
  }
  for (const raw of ['0', '8.5', '8.0', '-1', 'eight', '12reps', '9007199254740992']) {
    assert.deepEqual(parseRepsInput(raw), { kind: 'invalid' }, raw);
  }
});

const validSet = { weight: 62.5, reps: 8, category: 'working', completed: true } as const;

test('validateSetState allows placeholders and explicit zero load but requires both values on completion', () => {
  validateSetState(validSet);
  validateSetState({ ...validSet, weight: 0 });
  validateSetState({ ...validSet, weight: null, reps: null, completed: false });

  for (const missing of [{ weight: null }, { reps: null }]) {
    validateSetState({ ...validSet, ...missing, completed: false });
    assert.throws(() => validateSetState({ ...validSet, ...missing }), /valid weight and reps/i);
  }
});

test('validateSetState rejects invalid categories and invalid values even on incomplete Sets', () => {
  const incomplete = { ...validSet, completed: false };
  for (const weight of [-1, Infinity, NaN]) {
    assert.throws(() => validateSetState({ ...incomplete, weight }), /set weight/i);
  }
  for (const reps of [0, -1, 8.5, Number.MAX_SAFE_INTEGER + 1]) {
    assert.throws(() => validateSetState({ ...incomplete, reps }), /set reps/i);
  }
  assert.throws(
    () => validateSetState({ ...incomplete, category: 'other' as SetCategory }),
    /invalid set category/i,
  );
});

test('formatElapsedDuration pads minutes and seconds, adds hours, and clamps negatives', () => {
  for (const [seconds, elapsed] of [
    [0, '00:00'], [65, '01:05'], [65.9, '01:05'], [3599, '59:59'],
    [3600, '1:00:00'], [3661, '1:01:01'], [-1, '00:00'],
  ] as const) {
    assert.equal(formatElapsedDuration(seconds), elapsed, String(seconds));
  }
});

test('formatCompactDuration formats hours and rounded minutes and clamps negatives', () => {
  for (const [seconds, label] of [
    [-5, '0m'], [0, '0m'], [29, '< 1m'], [30, '1m'],
    [3252, '54m'], [3600, '1h'], [13320, '3h 42m'],
  ] as const) {
    assert.equal(formatCompactDuration(seconds), label, String(seconds));
  }
});

test('getElapsedSeconds floors partial seconds and handles future and invalid starts', (context) => {
  const startedAt = '2026-12-01T08:00:00.000Z';
  const start = Date.parse(startedAt);
  assert.equal(getElapsedSeconds(startedAt, start), 0);
  assert.equal(getElapsedSeconds(startedAt, start + 65_999), 65);
  assert.equal(getElapsedSeconds(startedAt, start - 1), 0);
  assert.equal(getElapsedSeconds('invalid date', start), 0);
  context.mock.timers.enable({ apis: ['Date'], now: start + 3_661_000 });
  assert.equal(getElapsedSeconds(startedAt), 3661);
});

test('summarizeCompletedSession counts only completed Sets across Exercise Entries', () => {
  const setsByEntry: readonly (readonly (readonly [SetCategory, boolean])[])[] = [
    [['warmup', true], ['working', true], ['working', false]],
    [['failure', true], ['dropset', true], ['warmup', false]],
  ];
  const session: Session = {
    id: 'session-1',
    status: 'completed',
    startedAt: '2026-12-01T08:00:00.000Z',
    completedAt: '2026-12-01T08:01:05.000Z',
    durationSeconds: 65,
    note: '',
    routineName: null,
    entries: setsByEntry.map((sets, entryOrder) => {
      const entryId = `entry-${entryOrder}`;
      return {
        id: entryId,
        sessionId: 'session-1',
        exerciseId: `exercise-${entryOrder}`,
        exerciseName: `Exercise ${entryOrder}`,
        unit: 'kg',
        entryOrder,
        sets: sets.map(([category, completed], index) => ({
          ...validSet,
          id: `${entryId}-set-${index}`,
          exerciseEntryId: entryId,
          setOrder: index + 1,
          category,
          completed,
        })),
      };
    }),
  };

  assert.deepEqual(summarizeCompletedSession(session), {
    exerciseCount: 2,
    completedSets: 4,
    qualifyingSets: 3,
    warmupSets: 1,
    durationSeconds: 65,
  });
  assert.deepEqual(summarizeCompletedSession({ ...session, entries: [], durationSeconds: null }), {
    exerciseCount: 0,
    completedSets: 0,
    qualifyingSets: 0,
    warmupSets: 0,
    durationSeconds: 0,
  });
});

test('sessionAutoTitle and sessionDisplayTitle rank primary muscles and honor custom names', () => {
  const catalog = new Map<string, { primaryMuscle: MuscleGroup }>([
    ['bench', { primaryMuscle: 'Chest' }],
    ['db-bench', { primaryMuscle: 'Chest' }],
    ['hip-thrust', { primaryMuscle: 'Glutes' }],
    ['ohp', { primaryMuscle: 'Shoulders' }],
    ['triceps', { primaryMuscle: 'Triceps' }],
    ['squat', { primaryMuscle: 'Quads' }],
  ]);

  const makeEntry = (
    exerciseId: string,
    sets: readonly (readonly [SetCategory, boolean])[]
  ) => ({
    id: `entry-${exerciseId}`,
    sessionId: 's1',
    exerciseId,
    exerciseName: exerciseId,
    unit: 'kg' as const,
    entryOrder: 0,
    sets: sets.map(([category, completed], i) => ({
      ...validSet,
      id: `${exerciseId}-${i}`,
      exerciseEntryId: `entry-${exerciseId}`,
      setOrder: i + 1,
      category,
      completed,
    })),
  });

  // Explicit routine/custom name wins and trims; blank falls back to auto-title.
  assert.equal(normalizeSessionName('  Arm Pump  '), 'Arm Pump');
  assert.equal(normalizeSessionName('   '), null);
  assert.equal(
    sessionDisplayTitle(
      { routineName: '  Upper B  ', entries: [makeEntry('bench', [['working', true]])] },
      catalog
    ),
    'Upper B'
  );
  assert.equal(
    sessionDisplayTitle(
      { routineName: '   ', entries: [makeEntry('bench', [['working', true]])] },
      catalog
    ),
    'Chest Session'
  );

  // Ranks by qualifying completed sets (Chest: 2, Glutes: 1) -> Chest & Glutes.
  assert.equal(
    sessionAutoTitle(
      {
        entries: [
          makeEntry('hip-thrust', [['working', true]]),
          makeEntry('bench', [['working', true]]),
          makeEntry('db-bench', [['working', true]]),
        ],
      },
      catalog
    ),
    'Chest & Glutes'
  );

  // Ties preserve entry order.
  assert.equal(
    sessionAutoTitle(
      {
        entries: [
          makeEntry('ohp', [['working', true]]),
          makeEntry('bench', [['working', true]]),
          makeEntry('triceps', [['working', true]]),
        ],
      },
      catalog
    ),
    'Shoulders, Chest & Triceps'
  );

  // 4+ distinct primary muscles collapse to Full Body.
  assert.equal(
    sessionAutoTitle(
      {
        entries: [
          makeEntry('bench', [['working', true]]),
          makeEntry('hip-thrust', [['working', true]]),
          makeEntry('ohp', [['working', true]]),
          makeEntry('squat', [['working', true]]),
        ],
      },
      catalog
    ),
    'Full Body'
  );

  // Warmup-only falls back to completed sets; uncompleted active session falls back to entries.
  assert.equal(
    sessionAutoTitle(
      { entries: [makeEntry('bench', [['warmup', true]])] },
      catalog
    ),
    'Chest Session'
  );
  assert.equal(
    sessionAutoTitle(
      {
        entries: [
          makeEntry('bench', [['working', false]]),
          makeEntry('hip-thrust', [['working', false]]),
        ],
      },
      catalog
    ),
    'Chest & Glutes'
  );

  // Empty or unmapped catalog entries fall back to Quick Session.
  assert.equal(sessionAutoTitle({ entries: [] }, catalog), 'Quick Session');
  assert.equal(
    sessionAutoTitle(
      { entries: [makeEntry('unknown', [['working', true]])] },
      catalog
    ),
    'Quick Session'
  );
});
