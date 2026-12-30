import { test } from 'node:test';
import assert from 'node:assert/strict';
import { csvExport, measurementsCsvExport, validateBackup } from './backup.ts';
import { MEASUREMENT_SITES } from './measurements.ts';
import { csvRows, planCsvImport } from './csv-import.ts';
import { DEFAULT_SETTINGS } from './types.ts';

const empty = { customExercises: [], importKeys: [] };
const date = '2025-03-01T10:00:00.000Z';
test('Muscle Lab CSV retains duration, original exercise ID and distinct repeated logs', () => {
  const header =
    'Date,Workout ID,Duration (Seconds),Exercise ID,Exercise Name,Set Order,Weight,Unit,Reps,Category,Notes';
  const rows = [1, 2, 1, 2].map(
    (n) => `${date},A,180,dragon-flag,Dragon Flag,${n},0,lbs,8,working,Evening`
  );
  const plan = planCsvImport([header, ...rows].join('\r\n'), empty);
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
    planCsvImport(separate, empty).sessions[0].entries.map((e) => e.note),
    ['Evening', 'Tempo']
  );

  const consecutiveOneSet = [
    header,
    `${date},B,120,dragon-flag,Dragon Flag,1,0,kg,8,working,First cue`,
    `${date},B,120,dragon-flag,Dragon Flag,1,0,kg,6,working,Second cue`,
  ].join('\n');
  const oneSetEntries = planCsvImport(consecutiveOneSet, empty).sessions[0].entries;
  assert.equal(oneSetEntries.length, 2);
  assert.deepEqual(
    oneSetEntries.map((e) => e.note),
    ['First cue', 'Second cue']
  );
});

test('CSV dates reject calendar overflow and keep date-only workouts at local midnight', () => {
  const csv = (day: string) => `Date,Exercise Name,Weight,Reps\n${day},Bench Press,80,8`;
  for (const day of ['2026-02-30', '2026-02-29T09:00:00+08:00', '31 Feb 2026 07:00',
    '31 Feb 2026', '2026-2-30', '02/30/2026', '2026-02-28 24:00:00']) {
    assert.throws(() => planCsvImport(csv(day), empty), /Invalid Session date/);
  }
  assert.equal(planCsvImport(csv('2024-02-29'), empty).sessions[0].startedAt, new Date(2024, 1, 29).toISOString());
  assert.equal(planCsvImport(csv('2/29/2024'), empty).sessions[0].startedAt, new Date(2024, 1, 29).toISOString());
  assert.equal(planCsvImport(csv('29 Feb 2024 07:00'), empty).sessions[0].startedAt, new Date(2024, 1, 29, 7).toISOString());
  assert.equal(
    planCsvImport(csv('2026-12-01T08:00Z'), empty).sessions[0].startedAt,
    '2026-12-01T08:00:00.000Z'
  );
  assert.equal(
    planCsvImport(csv('2026-12-01T8:05Z'), empty).sessions[0].startedAt,
    '2026-12-01T08:05:00.000Z'
  );
});

test('only bodyweight exercises allow blank CSV weights', () => {
  const csv = (exercise: string, weight: string) =>
    `Date,Exercise Name,Weight,Reps\n${date},${exercise},${weight},8`;
  for (const weight of ['', '   ']) {
    assert.equal(planCsvImport(csv('Pull Up', weight), empty).sessions[0].entries[0].sets[0].weight, 0);
    for (const name of ['Bench Press', 'Unusual Press']) {
      assert.throws(() => planCsvImport(csv(name, weight), empty), { message: 'Missing Set weight in CSV.' });
    }
  }
  assert.equal(planCsvImport(csv('Bench Press', ' 0 '), empty).sessions[0].entries[0].sets[0].weight, 0);
});

test('CSV deduplicates normalized source names after renames and recognizes old ID keys', () => {
  const text = `Date,Exercise Name,Weight,Reps\n${date},Unusual Press,80,8`;
  const first = planCsvImport(text, empty);
  const contentKeys = first.importKeys.filter(([key]) => key.includes(':content:'));
  assert.equal(planCsvImport(text, { ...first, importKeys: contentKeys }).duplicates, 1);
  first.customExercises[0].name = 'New Name';
  const again = planCsvImport(text.replace('Unusual Press', 'UNUSUAL   press'), first);
  assert.equal(again.duplicates, 1);
  assert.deepEqual(again.sessions, []);
  assert.deepEqual(again.customExercises, []);
});

test('CSV guards formula prefixes in all four text columns without changing backup data', () => {
  const { sessions } = planCsvImport(`Date,Exercise Name,Weight,Reps\n${date},Bench Press,80,8`, empty);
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

test('CSV import rejects JSON files and out-of-range dates or durations', () => {
  for (const json of ['{"version":1,"sessions":[]}', '[]']) {
    assert.throws(() => planCsvImport(json, empty), /Select a CSV workout file/);
  }
  for (const row of [
    `${date},300000000000,Squat,60,8`,
    `9999-12-31T23:59:59Z,1,Squat,60,8`,
    `+010000-01-01T00:00:00Z,60,Squat,60,8`,
  ]) {
    const text = `Date,Duration Seconds,Exercise Name,Weight,Reps\n${row}`;
    assert.throws(() => planCsvImport(text, empty), /Invalid Session date or duration/);
  }
});

test('measurements CSV converts each unit independently and protects multiline notes', () => {
  const entry = {
    id: 'baseline', measuredAt: date, bodyweightKg: 100, bodyFatPercent: 18.5,
    measurementsCm: { chest: 101.6, calfRight: 38.1 }, note: '=A1,"test"\nnext',
  };
  const header = [
    'Date', 'Bodyweight (lbs)', 'Body Fat (%)',
    ...MEASUREMENT_SITES.map(({ label }) => `${label} (in)`), 'Notes',
  ];
  assert.equal(measurementsCsvExport([], 'lbs', 'in'), header.join(','));
  const csv = measurementsCsvExport([entry], 'lbs', 'in');
  assert.ok(csv.startsWith(header.join(',') + '\r\n'));
  assert.ok(csv.endsWith(`"'=A1,""test""\nnext"`));
  const [columns, row] = csvRows(csv);
  assert.deepEqual(columns, header);
  assert.deepEqual(row.slice(0, 3), [date, '220.5', '18.5']);
  assert.equal(row[columns.indexOf('Chest (in)')], '40');
  assert.equal(row[columns.indexOf('Waist (in)')], '');
  assert.equal(row[columns.indexOf('Right calf (relaxed) (in)')], '15');
  assert.equal(row.at(-1), "'" + entry.note);

  const [, metric, sparse] = csvRows(measurementsCsvExport([
    entry, { ...entry, bodyweightKg: null, bodyFatPercent: null },
  ], 'kg', 'cm'));
  assert.equal(metric[1], '100');
  assert.equal(metric[5], '101.6');
  assert.deepEqual(sparse.slice(1, 3), ['', '']);
  assert.equal(csvRows(measurementsCsvExport([entry], 'kg', 'in'))[1][5], '40');
});

test('Native Backup defaults missing fields and validates settings, sessions and body measurements', () => {
  const data = {
    ...empty,
    routines: [],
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
  const { sessions } = planCsvImport(
    `Date,Exercise Name,Weight,Reps\n${date},Bench Press,80,8`,
    empty
  );
  const withSource = (source: string) => ({
    ...data, sessions, importKeys: [[source + ':id:1', sessions[0].id]],
  });
  assert.doesNotThrow(() => validateBackup(withSource('v1-json')));
  assert.throws(() => validateBackup(withSource('unknown')), /Invalid import history/);
  const oldSettings = {
    preferredUnit: 'kg', defaultRestSeconds: 120, soundEnabled: true, hapticsEnabled: true,
  };
  assert.deepEqual(validateBackup({ ...data, settings: oldSettings }).settings, DEFAULT_SETTINGS);
  assert.deepEqual(
    validateBackup({ ...data, settings: { ...oldSettings, preferredUnit: 'lbs' } }).settings,
    { ...DEFAULT_SETTINGS, preferredUnit: 'lbs', measurementUnit: 'in' }
  );
  const settings = {
    ...DEFAULT_SETTINGS,
    preferredUnit: 'lbs',
    showSetDeleteButton: true,
    availablePlates: { kg: [20, 10, 5], lbs: [45, 25, 10] },
  };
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
    { settings: { ...DEFAULT_SETTINGS, keepScreenAwake: 1 } },
    { settings: { ...DEFAULT_SETTINGS, autoStartRestMode: 'working' } },
    { settings: { ...DEFAULT_SETTINGS, measurementUnit: 'mm' } },
    { settings: { ...DEFAULT_SETTINGS, availablePlates: { kg: [33], lbs: [45] } } },
    { settings: { ...DEFAULT_SETTINGS, lastBackupAt: 'yesterday' } },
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
  const a = planCsvImport(hevy, empty);
  const entry = a.sessions[0].entries[0];
  assert.equal(a.sessions[0].routineName, 'Push');
  assert.equal(a.sessions[0].note, 'note, "A"\nB');
  assert.equal(entry.exerciseId, 'flat-barbell-bench-press');
  assert.equal(csvRows(csvExport(a.sessions))[1][10], 'note, "A"\nB');
  const strong =
    'Date,Workout Name,Exercise Name,Set Order,Weight,Reps,Duration\n' +
    date +
    ',Push,Bench Press,1,60,10,1h 5m';
  assert.equal(planCsvImport(strong, a).duplicates, 1);
  const strongPlan = planCsvImport(strong, empty);
  assert.equal(strongPlan.sessions[0].durationSeconds, 3900);
  assert.equal(strongPlan.unitAssumed, true);
  assert.equal(strongPlan.sessions[0].entries[0].unit, 'kg');
  const strongLbs = planCsvImport(strong, empty, 'lbs');
  assert.equal(strongLbs.unitAssumed, true);
  assert.equal(strongLbs.sessions[0].entries[0].unit, 'lbs');
  assert.equal(a.unitAssumed, false);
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
  const units = planCsvImport(csv, empty).sessions[0].entries.map((e) => e.unit);
  assert.deepEqual(units, ['kg', 'lbs']);
  assert.throws(
    () =>
      planCsvImport(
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
  const rounded = planCsvImport(
    [
      hevyHeader,
      'Push,2026-12-01T10:00:00.500Z,2026-12-01T10:30:00.000Z,Bench Press (Barbell),normal,80,8',
    ].join('\n'),
    empty
  );
  assert.equal(rounded.sessions[0].durationSeconds, 1800);
  const clamped = planCsvImport(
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
  const a = planCsvImport(csv, empty);
  const b = planCsvImport(
    csv.replace('Unusual Press', 'UNUSUAL   press').replace('80', '85'),
    a
  );
  assert.equal(b.customExercises.length, 0);
  assert.equal(b.sessions[0].entries[0].exerciseId, a.customExercises[0].id);
});

test('CSV parser handles AM/PM boundaries and rejects malformed rows or missing columns', () => {
  const csv = (day: string) =>
    `Date,Exercise Name,Weight,Reps\n${day},Bench Press,80,8`;
  assert.equal(
    planCsvImport(csv('2026-03-10 12:15 AM'), empty).sessions[0].startedAt,
    new Date(2026, 2, 10, 0, 15).toISOString()
  );
  assert.equal(
    planCsvImport(csv('2026-03-10 12:15 PM'), empty).sessions[0].startedAt,
    new Date(2026, 2, 10, 12, 15).toISOString()
  );
  for (const bad of ['2026-03-10 0:15 AM', '2026-03-10 13:00 PM']) {
    assert.throws(() => planCsvImport(csv(bad), empty), /Invalid Session date/);
  }
  assert.throws(() => csvRows('a,b"c'), /Invalid CSV quoting/);
  assert.throws(() => csvRows('"a"b,c'), /Invalid CSV quoting/);
  assert.throws(
    () => planCsvImport('Date,Exercise Name,Weight,Reps\n', empty),
    /No CSV Sets found/
  );
  assert.throws(
    () =>
      planCsvImport(
        `Date,Exercise Name,Weight,Reps\n${date},Bench Press,80`,
        empty
      ),
    /CSV column count does not match/
  );
  assert.throws(
    () =>
      planCsvImport(`Date,Exercise Name,Reps\n${date},Bench Press,8`, empty),
    /Missing weight column/
  );
});
