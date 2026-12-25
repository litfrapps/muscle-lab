import { z } from 'zod';
import { convertWeight } from './progression.ts';
import type { MeasurementUnit, WeightUnit } from './types.ts';

export type LengthUnit = MeasurementUnit;
export const MEASUREMENT_SITE_KEYS = [
  'neck', 'shoulders', 'chest', 'waist', 'hips',
  'bicepLeft', 'bicepRight', 'forearmLeft', 'forearmRight',
  'thighLeft', 'thighRight', 'calfLeft', 'calfRight',
] as const;
export type MeasurementSiteKey = (typeof MEASUREMENT_SITE_KEYS)[number];
export type MeasurementMetricKey = 'bodyweight' | 'bodyFat' | MeasurementSiteKey;

export interface MeasurementSiteSpec {
  key: MeasurementSiteKey;
  label: string;
  shortLabel: string;
  region: 'Upper' | 'Torso' | 'Arms' | 'Legs';
  bilateralPair?: { side: 'L' | 'R'; counterpart: MeasurementSiteKey; pairLabel: string };
  guide: {
    view: 'front' | 'back';
    line: { x1: number; y1: number; x2: number; y2: number };
    landmark: string;
    posture: string;
    tapeCue: string;
  };
}

function guide(
  y: number, x1: number, x2: number, landmark: string, posture: string, tapeCue: string
): MeasurementSiteSpec['guide'] {
  return { view: 'front', line: { x1, y1: y, x2, y2: y }, landmark, posture, tapeCue };
}

function pair(
  left: MeasurementSiteKey, right: MeasurementSiteKey, pairLabel: string,
  region: 'Arms' | 'Legs', rightGuide: MeasurementSiteSpec['guide']
): MeasurementSiteSpec[] {
  // The subject's left appears on the viewer's right in the 724-wide front view.
  const { line } = rightGuide;
  return [
    {
      key: left, label: `Left ${pairLabel.toLowerCase()}`, shortLabel: `L ${pairLabel}`, region,
      bilateralPair: { side: 'L', counterpart: right, pairLabel },
      guide: { ...rightGuide, line: { ...line, x1: 724 - line.x2, x2: 724 - line.x1 } },
    },
    {
      key: right, label: `Right ${pairLabel.toLowerCase()}`, shortLabel: `R ${pairLabel}`, region,
      bilateralPair: { side: 'R', counterpart: left, pairLabel }, guide: rightGuide,
    },
  ];
}

export const MEASUREMENT_SITES: readonly MeasurementSiteSpec[] = [
  {
    key: 'neck', label: 'Neck', shortLabel: 'Neck', region: 'Upper',
    guide: guide(268, 322, 402, 'Just below the Adam’s apple.', 'Look straight ahead with shoulders relaxed.',
      'Keep the tape level and snug without pressing into the skin.'),
  },
  {
    key: 'shoulders', label: 'Shoulders', shortLabel: 'Shoulders', region: 'Upper',
    guide: guide(342, 196, 528, 'Widest point of both deltoids.', 'Stand tall with arms resting at your sides.',
      'Wrap the tape around both shoulders, level across the back.'),
  },
  {
    key: 'chest', label: 'Chest', shortLabel: 'Chest', region: 'Torso',
    guide: guide(390, 258, 466, 'Nipple line across the chest.', 'Lower your arms and exhale normally.',
      'Keep the tape horizontal across the chest and back.'),
  },
  {
    key: 'waist', label: 'Waist', shortLabel: 'Waist', region: 'Torso',
    guide: guide(542, 268, 456, 'Narrowest waist, or the navel if unclear.', 'Relax your abdomen and exhale normally.',
      'Use the same landmark each time and keep the tape level.'),
  },
  {
    key: 'hips', label: 'Hips', shortLabel: 'Hips', region: 'Torso',
    guide: guide(658, 260, 464, 'Fullest part of the buttocks.', 'Stand with feet together and glutes relaxed.',
      'Keep the tape parallel to the floor around both hips.'),
  },
  ...pair('bicepLeft', 'bicepRight', 'Bicep', 'Arms',
    guide(448, 172, 224, 'Peak of the flexed bicep.', 'Raise the upper arm to shoulder height and flex at 90°.',
      'Wrap perpendicular to the upper arm without compressing it.')),
  ...pair('forearmLeft', 'forearmRight', 'Forearm', 'Arms',
    guide(575, 134, 182, 'Widest part of the forearm below the elbow.', 'Extend the arm with palm up and hand relaxed.',
      'Keep the tape perpendicular to the forearm.')),
  ...pair('thighLeft', 'thighRight', 'Thigh', 'Legs',
    guide(775, 240, 326, 'Mid-thigh, halfway from the groin crease to the top of the kneecap.',
      'Stand with weight evenly distributed and thighs relaxed.', 'Wrap horizontally at the midpoint.')),
  ...pair('calfLeft', 'calfRight', 'Calf', 'Legs',
    guide(1085, 246, 320, 'Widest part of the calf.', 'Stand with heels down and weight evenly distributed.',
      'Move the level tape up and down to find the largest circumference.')),
];

export type BodyMeasurementEntry = {
  id: string;
  measuredAt: string;
  bodyweightKg: number | null;
  bodyFatPercent: number | null;
  measurementsCm: Partial<Record<MeasurementSiteKey, number>>;
  note: string;
};

export type BodyMeasurementInput = Omit<BodyMeasurementEntry, 'id'> & { id?: string };

const round = (n: number) => Math.round(n * 10) / 10;

export function convertLength(cm: number, unit: LengthUnit): number {
  return unit === 'cm' ? cm : round(cm / 2.54);
}

export function toCm(value: number, unit: LengthUnit): number {
  return unit === 'cm' ? value : value * 2.54;
}

export function toKg(value: number, unit: WeightUnit): number {
  return unit === 'kg' ? value : Math.round(value * 0.45359237 * 1000) / 1000;
}

export function defaultLengthUnit(weightUnit: WeightUnit): LengthUnit {
  return weightUnit === 'kg' ? 'cm' : 'in';
}

const measurement = z.strictObject({
  id: z.string().refine((id) => !!id.trim()),
  measuredAt: z.iso.datetime({ offset: true }),
  bodyweightKg: z.number().min(20).max(400).nullable(),
  bodyFatPercent: z.number().min(2).max(70).nullable(),
  measurementsCm: z.partialRecord(z.enum(MEASUREMENT_SITE_KEYS), z.number().min(10).max(300)),
  note: z.string(),
});

export function validateBodyMeasurement(entry: BodyMeasurementEntry): BodyMeasurementEntry {
  const parsed = measurement.safeParse(entry);
  if (!parsed.success) {
    const [field, key] = parsed.error.issues[0].path;
    if (field === 'bodyweightKg') throw Error('Bodyweight must be between 20 and 400 kg.');
    if (field === 'bodyFatPercent') throw Error('Body fat must be between 2% and 70%.');
    if (field === 'measuredAt') throw Error('Enter a valid measurement date with timezone.');
    if (field === 'measurementsCm') {
      const site = MEASUREMENT_SITES.find((item) => item.key === key);
      if (!site) throw Error('Unknown measurement site.');
      throw Error(`${site.label} must be between 10 and 300 cm.`);
    }
    if (field === 'id') throw Error('Enter a valid measurement ID.');
    if (field === 'note') throw Error('Measurement notes must be text.');
    throw Error('Invalid body measurement.');
  }
  const { bodyweightKg, bodyFatPercent, measurementsCm } = parsed.data;
  if (bodyweightKg === null && bodyFatPercent === null && !Object.keys(measurementsCm).length) {
    throw Error('Enter at least one body measurement.');
  }
  return parsed.data;
}

function metricValue(
  entry: BodyMeasurementEntry, metric: MeasurementMetricKey, lengthUnit: LengthUnit, weightUnit: WeightUnit
) {
  if (metric === 'bodyFat') return entry.bodyFatPercent;
  if (metric === 'bodyweight') {
    return entry.bodyweightKg === null ? null : convertWeight(entry.bodyweightKg, 'kg', weightUnit);
  }
  const cm = entry.measurementsCm[metric];
  return cm === undefined ? null : convertLength(cm, lengthUnit);
}

const shortDate = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' });

export function measurementSeries(
  entries: BodyMeasurementEntry[], metric: MeasurementMetricKey, lengthUnit: LengthUnit, weightUnit: WeightUnit
) {
  return entries.flatMap(entry => {
    const value = metricValue(entry, metric, lengthUnit, weightUnit);
    if (value === null) return [];
    return [{ entry, dateLabel: shortDate.format(new Date(entry.measuredAt)), value }];
  }).sort((a, b) => {
    const diff = Date.parse(a.entry.measuredAt) - Date.parse(b.entry.measuredAt);
    return diff !== 0 ? diff : a.entry.id.localeCompare(b.entry.id);
  });
}

export function compareBodyMeasurements(
  older: BodyMeasurementEntry, newer: BodyMeasurementEntry, lengthUnit: LengthUnit, weightUnit: WeightUnit
) {
  const metrics: { key: MeasurementMetricKey; label: string; unit: string }[] = [
    { key: 'bodyweight', label: 'Bodyweight', unit: weightUnit },
    { key: 'bodyFat', label: 'Body fat', unit: '%' },
    ...MEASUREMENT_SITES.map(({ key, label }) => ({ key, label, unit: lengthUnit })),
  ];
  return metrics.map(metric => {
    const olderValue = metricValue(older, metric.key, lengthUnit, weightUnit);
    const newerValue = metricValue(newer, metric.key, lengthUnit, weightUnit);
    const delta = olderValue === null || newerValue === null ? null : round(newerValue - olderValue);
    const before = metricValue(older, metric.key, 'cm', 'kg');
    const after = metricValue(newer, metric.key, 'cm', 'kg');
    return {
      ...metric, olderValue, newerValue, delta,
      deltaPercent: before && after !== null ? round((after - before) * 100 / before) : null,
    };
  });
}

export function bilateralSymmetry(entry: BodyMeasurementEntry, lengthUnit: LengthUnit) {
  return MEASUREMENT_SITES.flatMap(({ key, bilateralPair }) => {
    if (bilateralPair?.side !== 'L') return [];
    const left = entry.measurementsCm[key];
    const right = entry.measurementsCm[bilateralPair.counterpart];
    let diff = null, diffPercent = null;
    let dominant: 'L' | 'R' | 'Even' | null = null;
    if (left !== undefined && right !== undefined) {
      const difference = Math.abs(left - right);
      diff = round(convertLength(difference, lengthUnit));
      diffPercent = round(difference * 200 / (left + right));
      dominant = left === right ? 'Even' : left > right ? 'L' : 'R';
    }
    return [{
      pairLabel: bilateralPair.pairLabel,
      left: left === undefined ? null : convertLength(left, lengthUnit),
      right: right === undefined ? null : convertLength(right, lengthUnit),
      diff, diffPercent, dominant,
    }];
  });
}

export function toLocalDateInput(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return toLocalDateInput(new Date().toISOString());
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function parseDateInput(dateText: string, preserveIso?: string): string {
  const trimmed = dateText.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (!match) {
    throw new Error('Use YYYY-MM-DD for the check-in date.');
  }
  if (preserveIso && toLocalDateInput(preserveIso) === trimmed) {
    return preserveIso;
  }
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const now = new Date();
  const d = new Date(
    year,
    month,
    day,
    now.getHours(),
    now.getMinutes(),
    now.getSeconds(),
    now.getMilliseconds()
  );
  if (
    d.getFullYear() !== year ||
    d.getMonth() !== month ||
    d.getDate() !== day
  ) {
    throw new Error('Enter a valid calendar date (YYYY-MM-DD).');
  }
  return d.toISOString();
}

export function parseOptionalNumber(raw: string, label: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const val = Number(trimmed.replace(',', '.'));
  if (!Number.isFinite(val) || val <= 0) {
    throw new Error(`Enter a valid positive number for ${label}.`);
  }
  return val;
}
