import { z } from 'zod';
import { HEVY_ALIASES } from './aliases.ts';
import { BUILTIN_EXERCISES } from './exercises.ts';
import { SET_CATEGORIES, type Session, type Exercise } from './types.ts';
import type { Routine } from './routines.ts';
import type { Backup } from './backup.ts';

const name = z.string().trim().min(1);
const unit = z.enum(['kg', 'lbs']);
const legacySet = z.object({
  weight: z.number().nonnegative(),
  reps: z.int().positive(),
  category: z.enum(SET_CATEGORIES).default('working'),
  unit: unit.optional(),
  setNumber: z.int().optional(),
});
const legacyEntry = z.object({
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
  notes: z.string().nullish(),
  logs: z.array(legacyEntry).min(1),
});
const legacySchema = z.object({
  version: z.literal(1),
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
  const parts = value.match(
    /^(\d{1,2}) ([A-Za-z]+) (\d{4}),? (\d\d?):(\d\d)(?::(\d\d))?$/
  );
  const month = parts
    ? 'jan feb mar apr may jun jul aug sep oct nov dec'
        .split(' ')
        .indexOf(parts[2].slice(0, 3).toLowerCase())
    : -1;
  const d =
    parts && month >= 0
      ? new Date(
          +parts[3],
          month,
          +parts[1],
          +parts[4],
          +parts[5],
          +(parts[6] ?? 0)
        )
      : new Date(value.replace(/^(\d{4}-\d\d-\d\d) /, '$1T'));
  if (!Number.isFinite(+d)) throw Error('Invalid Session date.');
  return d;
}

function fromCsv(text: string) {
  const [head, ...rows] = csvRows(text);
  const header = head?.map((v) => normalize(v).replace(/_/g, ' '));
  if (!rows.length) throw Error('No CSV Sets found.');
  const sessions = new Map<string, SourceSession>();
  for (const line of rows) {
    if (line.length !== header.length)
      throw Error('CSV column count does not match the header.');
    const get = (...keys: string[]) =>
      line[header.findIndex((v) => keys.includes(v))]?.trim() ?? '';
    const date = timestamp(get('date', 'start time')).toISOString();
    const title = get('workout name', 'title', 'workout');
    const key = get('workout id', 'session id') || date + '|' + title;
    const raw = get('duration', 'duration seconds', 'workout duration');
    const end = get('end time');
    const duration = raw.match(/^(?:(\d+)h\s*)?(?:(\d+)m\s*)?(?:(\d+)s)?$/);
    const durationSeconds = end
      ? (+timestamp(end) - Date.parse(date)) / 1000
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
    const loggedUnit = unit.parse(
      get('unit').replace(/^lb$/, 'lbs') ||
        (header[weightCol].includes('lb') ? 'lbs' : 'kg')
    );
    let log = s.logs.at(-1);
    if (!log || log.exerciseName !== exerciseName || log.unit !== loggedUnit) {
      log = {
        exerciseName,
        sets: [],
        unit: loggedUnit,
        notes: get('exercise notes', 'notes'),
      };
      s.logs.push(log);
    }
    log.sets.push({
      weight: Number(line[weightCol]),
      reps: Number(get('reps')),
      category,
      setNumber: /^\d+$/.test(order) ? Number(order) : log.sets.length + 1,
    });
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
  const parsed = legacySchema.safeParse(
    source === 'csv' ? fromCsv(raw) : JSON.parse(raw)
  );
  if (!parsed.success)
    throw Error(
      'Invalid Legacy Import field — ' + parsed.error.issues[0].path.join('.')
    );
  const plan: ImportPlan = {
    sessions: [],
    routines: [],
    customExercises: [],
    importKeys: [],
    duplicates: 0,
  };
  const existing = new Set(current.importKeys.map(([key]) => key));
  const catalog = new Map(BUILTIN_EXERCISES.map((e) => [e.id, e]));
  const lookup = new Map<string, Exercise>();
  for (const ex of [...BUILTIN_EXERCISES, ...current.customExercises])
    for (const label of [ex.name, ex.id, ...(ex.aliases ?? [])])
      lookup.set(normalize(label), ex);
  const base =
    Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);
  const mapped = new Map<string, Exercise>();
  function match(label: string, oldId?: string) {
    const key = normalize(label);
    let ex =
      (oldId && (catalog.get(oldId) || mapped.get(oldId))) ||
      catalog.get(HEVY_ALIASES[key]) ||
      lookup.get(key);
    if (!ex) {
      ex = {
        id: 'custom-' + base + '-' + plan.customExercises.length,
        name: label,
        isCustom: true,
        archivedAt: null,
        isBodyweight: /bodyweight/.test(key),
        primaryMuscle: /squat|leg press/.test(key)
          ? 'Quads'
          : /curl/.test(key)
            ? 'Biceps'
            : /press|fly/.test(key)
              ? 'Chest'
              : /row|pull/.test(key)
                ? 'Back'
                : 'Core',
        secondaryMuscles: [],
        equipment: 'Other',
      };
      plan.customExercises.push(ex);
      lookup.set(key, ex);
    }
    if (oldId) mapped.set(oldId, ex);
    return ex;
  }
  for (const item of parsed.data.sessions) {
    const startedAt = timestamp(item.date).toISOString();
    const id = 'session-' + base + '-' + plan.sessions.length;
    const session: Session = {
      id,
      startedAt,
      status: 'completed',
      completedAt: new Date(
        Date.parse(startedAt) + (item.durationSeconds ?? 0) * 1000
      ).toISOString(),
      durationSeconds: item.durationSeconds ?? null,
      routineName: null,
      note: [item.notes, ...item.logs.map((l) => l.notes)]
        .filter(Boolean)
        .join('\n'),
      entries: [],
    };
    for (const log of item.logs) {
      const ex = match(log.exerciseName, log.exerciseId);
      let entry: Session['entries'][number] | undefined;
      for (const set of log.sets.sort(
        (a, b) => (a.setNumber ?? 0) - (b.setNumber ?? 0)
      )) {
        const u = set.unit ?? log.unit;
        if (!entry || entry.unit !== u) {
          const i = session.entries.length;
          entry = {
            id: id + '-' + i,
            sessionId: id,
            entryOrder: i,
            exerciseId: ex.id,
            exerciseName: ex.name,
            unit: u,
            sets: [],
          };
          session.entries.push(entry);
        }
        const n = entry.sets.length + 1;
        entry.sets.push({
          id: entry.id + '-' + n,
          exerciseEntryId: entry.id,
          setOrder: n,
          completed: true,
          weight: set.weight,
          reps: set.reps,
          category: set.category,
        });
      }
    }
    const signature = JSON.stringify([
      startedAt,
      session.entries.map((e) => [
        e.exerciseId,
        e.unit,
        e.sets.map((s) => [s.weight, s.reps, s.category]),
      ]),
    ]);
    const keys = [source + ':content:' + signature];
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
  for (const r of parsed.data.routines) {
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
