import { z } from 'zod';
import { HEVY_ALIASES } from './aliases.ts';
import { RETIRED_EXERCISES } from './builtin-exercises.ts';
import { BUILTIN_EXERCISES, importedExercise } from './exercises.ts';
import { SET_CATEGORIES, type Session, type Exercise } from './types.ts';
import type { Routine } from './routines.ts';
import type { Backup } from './backup.ts';

const name = z.string().trim().min(1);
const backupDate = z.iso.datetime({ offset: true });
const importDate = z.iso.datetime({ local: true, offset: true });
const unit = z.enum(['kg', 'lbs']);
const legacySet = z.object({
  weight: z.number().nonnegative(),
  reps: z.int().positive(),
  category: z.enum(SET_CATEGORIES).default('working'),
  unit: unit.optional(),
  setNumber: z.int().optional(),
});
const legacyEntry = z.object({
  id: name.optional(),
  sessionId: name.nullish(),
  exerciseId: name.optional(),
  exerciseName: name,
  unit: unit.default('kg'),
  sets: z.array(legacySet).min(1),
  notes: z.string().nullish(),
});
const legacySession = z.object({
  id: name.optional(),
  date: name,
  durationSeconds: z.int().nonnegative().nullish(),
  routineName: z.string().nullish(),
  notes: z.string().nullish(),
  logs: z.array(legacyEntry).min(1),
});
const legacySchema = z.object({
  version: z.literal(1),
  totalSessions: z.int().nonnegative().optional(),
  totalRoutines: z.int().nonnegative().optional(),
  sessions: z.array(legacySession),
  routines: z
    .array(
      z.object({
        name,
        exerciseIds: z.array(name).min(1),
        targetSets: z.array(z.int().positive().max(1000)).optional(),
      })
    )
    .default([]),
});
type SourceSession = z.infer<typeof legacySession>;
const normalize = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');

export function csvRows(text: string) {
  const rows: string[][] = [];
  let row: string[] = [],
    field = '',
    quoted = false,
    closed = false;
  for (let i = 0; i <= text.length; i++) {
    const c = text[i] ?? '\n';
    if (quoted) {
      if (c !== '"') field += c;
      else if (text[i + 1] === '"') {
        field += '"';
        i++;
      } else {
        quoted = false;
        closed = true;
      }
    } else if (c === ',' || c === '\r' || c === '\n') {
      row.push(field);
      field = '';
      closed = false;
      if (c !== ',') {
        if (row.some((v) => v.trim())) rows.push(row);
        row = [];
        if (c === '\r' && text[i + 1] === '\n') i++;
      }
    } else if (c === '"' && !field && !closed) quoted = true;
    else if (closed || c === '"') throw Error('Invalid CSV quoting.');
    else field += c;
  }
  if (quoted) throw Error('Incomplete CSV field.');
  return rows;
}

function timestamp(value: string) {
  let text = value.trim();
  const named = text.match(/^(\d\d?) ([A-Za-z]+) (\d{4}),?(.*)$/);
  if (named) {
    const [, day, label, year, time] = named;
    const month = 'jan feb mar apr may jun jul aug sep oct nov dec'
      .split(' ').indexOf(label.slice(0, 3).toLowerCase()) + 1;
    text = `${year}-${month}-${day}${time}`;
  }
  const parts = text.replace(/^(\d\d?)\/(\d\d?)\/(\d{4})/, '$3-$1-$2')
    .match(/^(\d{4})[-/](\d\d?)[-/](\d\d?)(.*)$/);
  if (!parts) throw Error('Invalid Session date or duration.');
  const [, year, month, day, rawTime] = parts;
  const date = `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
  let timePart = rawTime.trim();
  const ampm = timePart.match(/^(\d\d?):(\d\d)(?::(\d\d))?\s*([AP]M)$/i);
  if (ampm) {
    let hour = Number(ampm[1]);
    if (hour < 1 || hour > 12) throw Error('Invalid Session date.');
    const isPm = ampm[4].toUpperCase() === 'PM';
    hour = (hour % 12) + (isPm ? 12 : 0);
    timePart = `T${String(hour).padStart(2, '0')}:${ampm[2]}:${ampm[3] ?? '00'}`;
  } else if (!timePart) {
    // A time without an offset keeps date-only imports at local midnight.
    timePart = 'T00:00:00';
  } else {
    timePart = timePart
      .replace(/^(\d):/, '0$1:')
      .replace(/^(\d\d:\d\d)(?=$|[Zz+-])/, '$1:00')
      .replace(/([+-]\d\d)(\d\d)$/, '$1:$2');
    if (!timePart.startsWith('T')) timePart = 'T' + timePart;
  }
  const iso = date + timePart;
  if (!importDate.safeParse(iso).success) throw Error('Invalid Session date.');
  const d = new Date(iso);
  if (!Number.isFinite(+d)) throw Error('Invalid Session date.');
  return d;
}

function fromCsv(
  text: string,
  isBodyweight: (label: string, id?: string) => boolean
) {
  const [head, ...rows] = csvRows(text);
  const header = head?.map((v) => normalize(v).replace(/_/g, ' '));
  if (!rows.length) throw Error('No CSV Sets found.');
  const labCsv =
    header.includes('exercise id') && header.includes('duration (seconds)');
  const sessions = new Map<string, SourceSession>();
  for (const line of rows) {
    if (line.length !== header.length)
      throw Error('CSV column count does not match the header.');
    const get = (...keys: string[]) =>
      line[header.findIndex((v) => keys.includes(v))]?.trim() ?? '';
    const date = timestamp(get('date', 'start time')).toISOString();
    const title = get('workout name', 'title', 'workout');
    const key = get('workout id', 'session id') || date + '|' + title;
    const raw = get(
      'duration',
      'duration seconds',
      'duration (seconds)',
      'workout duration'
    );
    const end = get('end time');
    const duration = raw.match(/^(?:(\d+)h\s*)?(?:(\d+)m\s*)?(?:(\d+)s)?$/);
    const durationSeconds = end
      ? Math.max(0, Math.round((+timestamp(end) - Date.parse(date)) / 1000))
      : !raw
        ? null
        : duration
          ? Number(duration[1] || 0) * 3600 +
            Number(duration[2] || 0) * 60 +
            Number(duration[3] || 0)
          : Number(raw);
    if (!sessions.has(key))
      sessions.set(key, {
        date,
        id: get('workout id', 'session id') || undefined,
        notes: get('description', 'workout notes') || title,
        durationSeconds,
        logs: [],
      });
    const s = sessions.get(key)!;
    const exerciseName = get('exercise title', 'exercise name', 'exercise');
    const exerciseId = get('exercise id') || undefined;
    const order = get('set index', 'set order', 'set');
    const kind = normalize(get('set type', 'category') || order);
    const category = ['w', 'warmup', 'warm up'].includes(kind)
      ? 'warmup'
      : ['d', 'dropset', 'drop'].includes(kind)
        ? 'dropset'
        : ['f', 'failure'].includes(kind)
          ? 'failure'
          : 'working';
    const weightCol = header.findIndex((v) => /^weight( |$)/.test(v));
    if (weightCol < 0) throw Error('Missing weight column.');
    const parsedUnit = unit.safeParse(
      get('unit').toLowerCase().replace(/^lb$/, 'lbs') ||
        (header[weightCol].includes('lb') ? 'lbs' : 'kg')
    );
    if (!parsedUnit.success) throw Error('Invalid CSV weight unit.');
    const loggedUnit = parsedUnit.data;
    let log = s.logs.at(-1);
    // shortcut: CSV has no log IDs, use JSON to distinguish consecutive one-set logs.
    if (
      !log ||
      log.exerciseName !== exerciseName ||
      log.exerciseId !== exerciseId ||
      log.unit !== loggedUnit ||
      (labCsv && order === '1' && (log.sets.at(-1)?.setNumber ?? 0) > 1)
    ) {
      log = {
        exerciseId,
        exerciseName,
        sets: [],
        unit: loggedUnit,
        notes: get('exercise notes', 'notes'),
      };
      s.logs.push(log);
    }
    const weight = line[weightCol].trim();
    if (!weight && !isBodyweight(exerciseName, exerciseId))
      throw Error('Missing Set weight in CSV.');
    log.sets.push({
      weight: Number(weight),
      reps: Number(get('reps')),
      category,
      setNumber: /^\d+$/.test(order) ? Number(order) : log.sets.length + 1,
    });
  }
  // Lab CSV has just one Notes column. Keep differing notes with their exercises.
  if (labCsv) {
    for (const s of sessions.values()) {
      const notes = s.logs[0].notes;
      if (notes && s.logs.every((l) => l.notes === notes)) {
        s.notes = notes;
        for (const l of s.logs) delete l.notes;
      }
    }
  }
  return { version: 1, sessions: [...sessions.values()] };
}

export type ImportContext = Pick<Backup, 'importKeys' | 'routines'> & {
  customExercises: Exercise[];
};
export interface ImportPlan {
  sessions: Session[];
  routines: Routine[];
  customExercises: Exercise[];
  importKeys: [string, string][];
  duplicates: number;
}
export function planLegacy(text: string, current: ImportContext): ImportPlan {
  const raw = text.trim();
  const source = raw.startsWith('{') ? 'v1-json' : 'csv';
  const plan: ImportPlan = {
    sessions: [],
    routines: [],
    customExercises: [],
    importKeys: [],
    duplicates: 0,
  };
  const existing = new Set(current.importKeys.map(([key]) => key));
  const catalog = new Map(
    [...BUILTIN_EXERCISES, ...current.customExercises].map((e) => [e.id, e])
  );
  const lookup = new Map<string, Exercise>();
  for (const ex of catalog.values())
    for (const label of [ex.name, ex.id, ...(ex.aliases ?? [])])
      lookup.set(normalize(label), ex);
  const retiredNames = new Map(
    [...RETIRED_EXERCISES.values()].map((e) => [normalize(e.name), e.id])
  );
  const base =
    Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);
  function isBodyweight(label: string, oldId?: string) {
    const key = normalize(label);
    const retiredId =
      oldId && RETIRED_EXERCISES.has(oldId) ? oldId : retiredNames.get(key);
    const ex =
      (oldId ? catalog.get(oldId) : undefined) ??
      (retiredId ? catalog.get(retiredId) : undefined) ??
      (!oldId || oldId !== retiredId
        ? (catalog.get(HEVY_ALIASES[key]) ?? lookup.get(key))
        : undefined);
    if (ex) return ex.isBodyweight;
    const retired = retiredId ? RETIRED_EXERCISES.get(retiredId) : undefined;
    return retired ? retired.isBodyweight : /bodyweight/.test(key);
  }
  function match(label: string, oldId?: string) {
    const key = normalize(label);
    const retiredId =
      oldId && RETIRED_EXERCISES.has(oldId) ? oldId : retiredNames.get(key);
    let ex = oldId ? catalog.get(oldId) : undefined;
    if (!ex && retiredId) ex = catalog.get(retiredId);
    if (!ex && (!oldId || oldId !== retiredId))
      ex = catalog.get(HEVY_ALIASES[key]) ?? lookup.get(key);
    if (!ex) {
      ex = importedExercise(
        retiredId ?? 'custom-' + base + '-' + plan.customExercises.length,
        label
      );
      plan.customExercises.push(ex);
      catalog.set(ex.id, ex);
      lookup.set(key, ex);
    }
    if (oldId) catalog.set(oldId, ex);
    return ex;
  }
  const parsed = legacySchema.safeParse(
    source === 'csv' ? fromCsv(raw, isBodyweight) : JSON.parse(raw)
  );
  if (!parsed.success)
    throw Error(
      'Invalid Legacy Import field — ' + parsed.error.issues[0].path.join('.')
    );
  const { sessions, routines, totalSessions, totalRoutines } = parsed.data;
  if (
    (totalSessions != null && totalSessions !== sessions.length) ||
    (totalRoutines != null && totalRoutines !== routines.length)
  )
    throw Error('Backup totals do not match its Sessions or Routines.');
  for (const item of sessions) {
    const start = timestamp(item.date);
    const startedAt = start.toISOString();
    const completedAt = new Date(+start + (item.durationSeconds ?? 0) * 1000).toJSON();
    if (!backupDate.safeParse(startedAt).success || !backupDate.safeParse(completedAt).success)
      throw Error('Invalid Session date or duration. Years must be between 0000 and 9999.');
    const id = 'session-' + base + '-' + plan.sessions.length;
    const session: Session = {
      id,
      startedAt,
      status: 'completed',
      completedAt,
      durationSeconds: item.durationSeconds ?? null,
      routineName: item.routineName?.trim() || null,
      note: item.notes ?? '',
      entries: [],
    };
    const sourceExerciseKeys: string[] = [];
    for (const log of item.logs) {
      if (item.id && log.sessionId && log.sessionId !== item.id)
        throw Error('Exercise log belongs to another Session.');
      const ex = match(log.exerciseName, log.exerciseId);
      const sourceExerciseKey = log.exerciseId
        ? 'id:' + log.exerciseId
        : 'name:' + normalize(log.exerciseName);
      let entry: Session['entries'][number] | undefined;
      for (const set of log.sets) {
        const u = set.unit ?? log.unit;
        if (!entry || entry.unit !== u) {
          const i = session.entries.length;
          entry = {
            id: id + '-' + i,
            sessionId: id,
            entryOrder: i,
            exerciseId: ex.id,
            exerciseName: log.exerciseName,
            ...(log.id && { sourceLogId: log.id }),
            ...(log.notes && { note: log.notes }),
            unit: u,
            sets: [],
          };
          session.entries.push(entry);
          sourceExerciseKeys.push(sourceExerciseKey);
        }
        const n = entry.sets.length + 1;
        entry.sets.push({
          id: entry.id + '-' + n,
          exerciseEntryId: entry.id,
          setOrder: n,
          ...(set.setNumber != null && { sourceSetNumber: set.setNumber }),
          completed: true,
          weight: set.weight,
          reps: set.reps,
          category: set.category,
        });
      }
    }
    const signature = (exerciseKeys: string[]) =>
      JSON.stringify([
        startedAt,
        session.entries.map((e, i) => [
          exerciseKeys[i],
          e.unit,
          e.sets.map((s) => [s.weight, s.reps, s.category]),
        ]),
      ]);
    // Keep ID keys for previous imports and aliases that resolve to the same exercise.
    const keys = [
      source + ':name:' + signature(sourceExerciseKeys),
      source + ':content:' + signature(session.entries.map((e) => e.exerciseId)),
    ];
    if (item.id) keys.push(source + ':id:' + item.id);
    if (keys.some((k) => existing.has(k))) {
      plan.duplicates++;
      continue;
    }
    for (const key of keys) {
      existing.add(key);
      plan.importKeys.push([key, id]);
    }
    plan.sessions.push(session);
  }
  const routineKey = (r: Routine) =>
    JSON.stringify([
      normalize(r.name),
      r.items.map((i) => [i.exerciseId, i.target]),
    ]);
  const known = new Set(current.routines.map(routineKey));
  for (const r of routines) {
    const routine = {
      id: 'routine-' + base + '-' + plan.routines.length,
      name: r.name,
      items: r.exerciseIds.map((old, i) => {
        const ex = match(old, old);
        return {
          exerciseId: ex.id,
          exerciseName: ex.name,
          target: r.targetSets?.[i] ?? 3,
        };
      }),
    };
    const key = routineKey(routine);
    if (known.has(key)) continue;
    known.add(key);
    plan.routines.push(routine);
  }
  const used = new Set([
    ...plan.sessions.flatMap((s) => s.entries.map((e) => e.exerciseId)),
    ...plan.routines.flatMap((r) => r.items.map((i) => i.exerciseId)),
  ]);
  plan.customExercises = plan.customExercises.filter((e) => used.has(e.id));
  return plan;
}
