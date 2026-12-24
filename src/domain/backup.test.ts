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
test('V2 requires the version, valid settings and a single Active Session', () => {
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
  };
  assert.deepEqual(validateBackup(JSON.parse(JSON.stringify(data))), data);
  const {
    deletedBuiltinExerciseIds: _,
    exerciseNotes: _notes,
    ...withoutOptional
  } = data;
  assert.deepEqual(
    validateBackup(JSON.parse(JSON.stringify(withoutOptional))),
    data
  );
  for (const bad of [
    { version: 1 },
    { settings: { ...DEFAULT_SETTINGS, hapticsEnabled: 1 } },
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
