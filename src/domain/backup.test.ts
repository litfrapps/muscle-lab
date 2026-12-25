import { test } from 'node:test';
import assert from 'node:assert/strict';
import { csvExport, validateBackup } from './backup.ts';
import { csvRows, planLegacy } from './legacy.ts';
import { DEFAULT_SETTINGS } from './types.ts';

const empty = { customExercises: [], importKeys: [], routines: [] };
const date = '2025-03-01T10:00:00.000Z';
test('Hypertrophy Lab CSV retains duration, original exercise ID and distinct repeated logs', () => {
  const header =
    'Date,Workout ID,Duration (Seconds),Exercise ID,Exercise Name,Set Order,Weight,Unit,Reps,Category,Notes';
  const rows = [1, 2, 1, 2].map(
    (n) => `${date},A,180,dragon-flag,Dragon Flag,${n},0,lbs,8,working,Evening`
  );
  const plan = planLegacy([header, ...rows].join('\r\n'), empty);
  const [session] = plan.sessions;
  assert.equal(session.durationSeconds, 180);
  assert.equal(session.note, 'Evening');
  assert.deepEqual(
    session.entries.map((e) => e.sets.length),
    [2, 2]
  );
  assert.equal(plan.customExercises.length, 1);
  assert.equal(plan.customExercises[0].id, 'dragon-flag');
  assert.equal(plan.customExercises[0].primaryMuscle, 'Core');
  const separate = [
    header,
    rows[0],
    rows[1],
    rows[2].replace('Evening', 'Tempo'),
  ].join('\n');
  assert.deepEqual(
    planLegacy(separate, empty).sessions[0].entries.map((e) => e.note),
    ['Evening', 'Tempo']
  );
});

test('legacy dates reject calendar overflow and keep date-only workouts at local midnight', () => {
  const csv = (day: string) => `Date,Exercise Name,Weight,Reps\n${day},Bench Press,80,8`;
  for (const day of ['2026-02-30', '2026-02-29T09:00:00+08:00', '31 Feb 2026 07:00',
    '31 Feb 2026', '2026-2-30', '02/30/2026', '2026-02-28 24:00:00']) {
    assert.throws(() => planLegacy(csv(day), empty), /Invalid Session date/);
  }
  assert.equal(planLegacy(csv('2024-02-29'), empty).sessions[0].startedAt, new Date(2024, 1, 29).toISOString());
  assert.equal(planLegacy(csv('2/29/2024'), empty).sessions[0].startedAt, new Date(2024, 1, 29).toISOString());
  assert.equal(planLegacy(csv('29 Feb 2024 07:00'), empty).sessions[0].startedAt, new Date(2024, 1, 29, 7).toISOString());
});

test('only bodyweight exercises allow blank CSV weights', () => {
  const csv = (exercise: string, weight: string) =>
    `Date,Exercise Name,Weight,Reps\n${date},${exercise},${weight},8`;
  for (const weight of ['', '   ']) {
    assert.equal(planLegacy(csv('Pull Up', weight), empty).sessions[0].entries[0].sets[0].weight, 0);
    for (const name of ['Bench Press', 'Unusual Press']) {
      assert.throws(() => planLegacy(csv(name, weight), empty), { message: 'Missing Set weight in CSV.' });
    }
  }
  assert.equal(planLegacy(csv('Bench Press', ' 0 '), empty).sessions[0].entries[0].sets[0].weight, 0);
});

test('CSV and v1 deduplicate normalized source names after renames and recognize old ID keys', () => {
  const logs = [{ exerciseName: 'Unusual Press', sets: [{ weight: 80, reps: 8 }] }];
  for (const text of [
    `Date,Exercise Name,Weight,Reps\n${date},Unusual Press,80,8`,
    JSON.stringify({ version: 1, sessions: [{ date, logs }] }),
  ]) {
    const first = planLegacy(text, empty);
    const legacyKeys = first.importKeys.filter(([key]) => key.includes(':content:'));
    assert.equal(planLegacy(text, { ...first, importKeys: legacyKeys }).duplicates, 1);
    first.customExercises[0].name = 'New Name';
    const again = planLegacy(text.replace('Unusual Press', 'UNUSUAL   press'), first);
    assert.equal(again.duplicates, 1);
    assert.deepEqual(again.sessions, []);
    assert.deepEqual(again.customExercises, []);
  }
});

test('CSV guards formula prefixes in all four text columns without changing backup data', () => {
  const { sessions } = planLegacy(`Date,Exercise Name,Weight,Reps\n${date},Bench Press,80,8`, empty);
  const [session] = sessions;
  const [entry] = session.entries;
  for (const prefix of ['=', '+', '-', '@', '\t', '\r', 'plain']) {
    const value = prefix + 'a,"b"';
    session.id = entry.exerciseId = entry.exerciseName = session.note = value;
    const before = JSON.stringify(sessions);
    const row = csvRows(csvExport(sessions))[1];
    for (const i of [1, 3, 4, 10]) assert.equal(row[i], prefix === 'plain' ? value : "'" + value);
    assert.equal(row[6], '80');
    assert.equal(JSON.stringify(sessions), before);
  }
});

test('v1 rejects incomplete totals and logs linked to another session', () => {
  const session = {
    id: 'A',
    date,
    logs: [
      {
        sessionId: 'B',
        exerciseName: 'Squat',
        sets: [{ weight: 60, reps: 8 }],
      },
    ],
  };
  for (const invalid of [
    { totalSessions: 1 },
    { totalRoutines: 1 },
    { sessions: [session] },
  ])
    assert.throws(() =>
      planLegacy(
        JSON.stringify({ version: 1, sessions: [], ...invalid }),
        empty
      )
    );
});
test('v1 rejects dates and durations outside the backup timestamp range', () => {
  const logs = [{ exerciseName: 'Squat', sets: [{ weight: 60, reps: 8 }] }];
  for (const session of [
    { date, durationSeconds: 300000000000 },
    { date, durationSeconds: Number.MAX_SAFE_INTEGER },
    { date: '9999-12-31T23:59:59Z', durationSeconds: 1 },
    { date: '+010000-01-01T00:00:00Z' },
  ]) {
    const text = JSON.stringify({ version: 1, sessions: [{ ...session, logs }] });
    assert.throws(() => planLegacy(text, empty), /Invalid Session date or duration/);
  }
});

test('V2 defaults missing fields and validates settings, sessions and body measurements', () => {
  const data = {
    ...empty,
    app: 'Muscle Lab',
    version: 2,
    exportedAt: date,
    settings: DEFAULT_SETTINGS,
    sessions: [],
    favoriteExerciseIds: [],
    deletedBuiltinExerciseIds: [],
    restDurations: {},
    exerciseNotes: {},
    bodyMeasurements: [],
  };
  assert.deepEqual(validateBackup(JSON.parse(JSON.stringify(data))), data);
  const { showSetDeleteButton: _button, ...oldSettings } = DEFAULT_SETTINGS;
  assert.equal(validateBackup({ ...data, settings: oldSettings }).settings.showSetDeleteButton, false);
  const settings = { ...oldSettings, showSetDeleteButton: true };
  assert.deepEqual(validateBackup({ ...data, settings }).settings, settings);
  const {
    deletedBuiltinExerciseIds: _,
    exerciseNotes: _notes,
    bodyMeasurements: _measurements,
    ...withoutOptional
  } = data;
  assert.deepEqual(
    validateBackup(JSON.parse(JSON.stringify(withoutOptional))),
    data
  );
  const measurement = {
    id: 'baseline',
    measuredAt: date,
    bodyweightKg: 80,
    bodyFatPercent: 18,
    measurementsCm: { chest: 105 },
    note: '',
  };
  const withMeasurement = { ...data, bodyMeasurements: [measurement] };
  assert.deepEqual(validateBackup(withMeasurement), withMeasurement);
  assert.throws(
    () => validateBackup({ ...data, bodyMeasurements: [measurement, measurement] }),
    /Duplicate IDs/
  );
  for (const patch of [
    { bodyweightKg: 401 },
    { bodyFatPercent: 1 },
    { measurementsCm: { waist: 9 } },
    { measurementsCm: { unknown: 30 } },
    { bodyweightKg: null, bodyFatPercent: null, measurementsCm: {} },
    { extra: true },
  ]) {
    assert.throws(() =>
      validateBackup({ ...data, bodyMeasurements: [{ ...measurement, ...patch }] })
    );
  }
  for (const bad of [
    { version: 1 },
    { settings: { ...DEFAULT_SETTINGS, hapticsEnabled: 1 } },
    { settings: { ...DEFAULT_SETTINGS, showSetDeleteButton: 1 } },
    { settings: { ...DEFAULT_SETTINGS, defaultRestSeconds: 3601 } },
    {
      deletedBuiltinExerciseIds: [
        'flat-barbell-bench-press',
        'flat-barbell-bench-press',
      ],
    },
    { restDurations: { x: -1 } },
    { exerciseNotes: { x: '' } },
    { sessions: [{}] },
  ])
    assert.throws(() => validateBackup({ ...data, ...bad }));
});

test('Hevy and Strong headers, alias matching, RFC 4180 quoting and scoped duplicates', () => {
  const hevy =
    'title,start_time,exercise_title,set_type,weight_kg,reps,description\r\nPush,' +
    date +
    ',Bench Press (Barbell),normal,60,10,"note, ""A""\nB"';
  const a = planLegacy(hevy, empty);
  const entry = a.sessions[0].entries[0];
  assert.equal(entry.exerciseId, 'flat-barbell-bench-press');
  assert.equal(csvRows(csvExport(a.sessions))[1][10], 'note, "A"\nB');
  const strong =
    'Date,Workout Name,Exercise Name,Set Order,Weight,Reps,Duration\n' +
    date +
    ',Push,Bench Press,1,60,10,1h 5m';
  assert.equal(planLegacy(strong, a).duplicates, 1);
  assert.equal(planLegacy(strong, empty).sessions[0].durationSeconds, 3900);
  const json = JSON.stringify({
    version: 1,
    sessions: [
      {
        id: 'A',
        date,
        logs: [
          { exerciseName: 'Bench Press', sets: [{ weight: 60, reps: 10 }] },
        ],
      },
    ],
    routines: [{ name: 'Push', exerciseIds: [entry.exerciseId] }],
  });
  const b = planLegacy(json, a);
  assert.equal(b.sessions.length, 1);
  assert.equal(b.routines[0].items[0].target, 3);
  assert.equal(planLegacy(json.replace('"A"', '"B"'), b).duplicates, 1);
  assert.equal(planLegacy(json.replace('60', '90'), b).duplicates, 1);
  assert.throws(() => csvRows('"bad'));
});
test('CSV normalizes uppercase units, rejects unknown units cleanly, and rounds/clamps end-time durations', () => {
  const header = 'Date,Workout ID,Exercise Name,Set Order,Weight,Unit,Reps';
  const csv = [
    header,
    `${date},U,Bench Press,1,80,KG,8`,
    `${date},U,Bench Press,2,175,LBS,8`,
    `${date},U,Bench Press,3,180,LB,6`,
  ].join('\n');
  const units = planLegacy(csv, empty).sessions[0].entries.map((e) => e.unit);
  assert.deepEqual(units, ['kg', 'lbs']);
  assert.throws(
    () =>
      planLegacy(
        [header, `${date},U,Bench Press,1,10,stone,5`].join('\n'),
        empty
      ),
    (err: unknown) =>
      err instanceof Error &&
      err.name === 'Error' &&
      err.message === 'Invalid CSV weight unit.'
  );
  const hevyHeader =
    'title,start_time,end_time,exercise_title,set_type,weight_kg,reps';
  const rounded = planLegacy(
    [
      hevyHeader,
      'Push,2026-12-01T10:00:00.500Z,2026-12-01T10:30:00.000Z,Bench Press (Barbell),normal,80,8',
    ].join('\n'),
    empty
  );
  assert.equal(rounded.sessions[0].durationSeconds, 1800);
  const clamped = planLegacy(
    [
      hevyHeader,
      'Push,2026-12-01T10:30:00.000Z,2026-12-01T10:29:00.000Z,Bench Press (Barbell),normal,80,8',
    ].join('\n'),
    empty
  );
  assert.equal(clamped.sessions[0].durationSeconds, 0);
});

test('Unmapped names reuse normalized Custom Exercises', () => {
  const csv =
    'Date,Exercise Name,Weight,Reps\n' + date + ',Unusual Press,80,10';
  const a = planLegacy(csv, empty);
  const b = planLegacy(
    csv.replace('Unusual Press', 'UNUSUAL   press').replace('80', '85'),
    a
  );
  assert.equal(b.customExercises.length, 0);
  assert.equal(b.sessions[0].entries[0].exerciseId, a.customExercises[0].id);
});
