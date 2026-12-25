import type { WeightUnit } from './types.ts';

export type AvailablePlates = Record<WeightUnit, number[]>;

export const BAR_WEIGHT_PRESETS: Record<WeightUnit, readonly number[]> = {
  kg: [20, 15, 10, 0],
  lbs: [45, 35, 25, 0],
};

export const STANDARD_PLATES: Record<WeightUnit, readonly number[]> = {
  kg: [25, 20, 15, 10, 5, 2.5, 1.25],
  lbs: [45, 35, 25, 10, 5, 2.5],
};

export function defaultBarWeight(unit: WeightUnit): number {
  return BAR_WEIGHT_PRESETS[unit][0];
}

export function defaultAvailablePlates(): AvailablePlates {
  return {
    kg: [...STANDARD_PLATES.kg],
    lbs: [...STANDARD_PLATES.lbs],
  };
}

export function cloneAvailablePlates(plates: AvailablePlates): AvailablePlates {
  return {
    kg: [...plates.kg],
    lbs: [...plates.lbs],
  };
}

export function normalizeAvailablePlatesForUnit(
  unit: WeightUnit,
  plates: readonly number[]
): number[] {
  const allowed = STANDARD_PLATES[unit];
  const selected = new Set<number>();
  for (const plate of plates) {
    if (typeof plate !== 'number' || !allowed.includes(plate)) {
      throw new Error(`Invalid ${unit} plate size: ${String(plate)}`);
    }
    selected.add(plate);
  }
  return allowed.filter((plate) => selected.has(plate));
}

export function parseAvailablePlates(raw: string | null): AvailablePlates {
  if (!raw) return defaultAvailablePlates();
  try {
    const parsed = JSON.parse(raw) as Partial<Record<WeightUnit, unknown>>;
    if (!parsed || typeof parsed !== 'object') return defaultAvailablePlates();
    return {
      kg: Array.isArray(parsed.kg)
        ? normalizeAvailablePlatesForUnit('kg', parsed.kg as number[])
        : [...STANDARD_PLATES.kg],
      lbs: Array.isArray(parsed.lbs)
        ? normalizeAvailablePlatesForUnit('lbs', parsed.lbs as number[])
        : [...STANDARD_PLATES.lbs],
    };
  } catch {
    return defaultAvailablePlates();
  }
}

export interface PlateCount {
  plate: number;
  count: number;
}

export interface PlateBreakdown {
  valid: boolean;
  targetWeight: number;
  barWeight: number;
  achievableWeight: number;
  remainder: number;
  belowBar: boolean;
  perSide: PlateCount[];
}

function gcd(a: number, b: number): number {
  let x = a;
  let y = b;
  while (y !== 0) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x;
}

export function calculatePlates(
  targetWeight: number,
  barWeight: number,
  unit: WeightUnit,
  availablePlates?: readonly number[]
): PlateBreakdown {
  // Floor target to hundredths (with tiny epsilon for binary float representation like 25.1 * 100)
  // so partial rounding never exceeds the requested target weight.
  const target = Math.floor(targetWeight * 100 + 1e-9);
  const bar = Math.round(barWeight * 100);
  const valid =
    targetWeight > 0 && barWeight >= 0 &&
    Number.isSafeInteger(target) && Number.isSafeInteger(bar);
  const belowBar = valid && target < bar;
  const perSide: PlateCount[] = [];
  if (!valid || belowBar) {
    return {
      valid, targetWeight, barWeight, belowBar, perSide,
      achievableWeight: valid ? barWeight : 0,
      remainder: 0,
    };
  }

  // Count pairs in exact hundredths; use bounded DP so disabling plates still finds exact matches.
  const remaining = target - bar;
  const sourcePlates = availablePlates ?? STANDARD_PLATES[unit];
  const platePairs = [...new Set(sourcePlates)]
    .filter((plate) => Number.isFinite(plate) && plate > 0)
    .map((plate) => ({ plate, pair: Math.round(plate * 200) }))
    .filter(({ pair }) => pair > 0 && Number.isSafeInteger(pair))
    .sort((a, b) => b.pair - a.pair);

  if (remaining === 0 || platePairs.length === 0) {
    return {
      valid, targetWeight, barWeight, belowBar, perSide,
      achievableWeight: (target - remaining) / 100,
      remainder: remaining / 100,
    };
  }

  const unitPair = platePairs.reduce((g, p) => gcd(g, p.pair), platePairs[0].pair);
  const totalUnits = Math.floor(remaining / unitPair);
  if (totalUnits === 0) {
    return {
      valid, targetWeight, barWeight, belowBar, perSide,
      achievableWeight: (target - remaining) / 100,
      remainder: remaining / 100,
    };
  }

  const maxUnit = platePairs[0].pair / unitPair;
  // Above maxUnit^2 units, an optimal min-plate solution must use the heaviest plate.
  const dpCap = Math.max(500, Math.min(5000, maxUnit * maxUnit));
  const peeled = totalUnits > dpCap ? Math.floor((totalUnits - dpCap) / maxUnit) : 0;
  const dpUnits = totalUnits - peeled * maxUnit;

  const minCount = new Float64Array(dpUnits + 1);
  minCount.fill(Infinity);
  minCount[0] = 0;
  const lastPlate = new Int32Array(dpUnits + 1);
  lastPlate.fill(-1);

  for (let i = platePairs.length - 1; i >= 0; i -= 1) {
    const step = platePairs[i].pair / unitPair;
    for (let u = step; u <= dpUnits; u += 1) {
      const candidate = minCount[u - step] + 1;
      if (candidate <= minCount[u]) {
        minCount[u] = candidate;
        lastPlate[u] = i;
      }
    }
  }

  let best = dpUnits;
  while (best > 0 && !Number.isFinite(minCount[best])) {
    best -= 1;
  }

  const counts = new Array<number>(platePairs.length).fill(0);
  if (peeled > 0) counts[0] += peeled;
  let cur = best;
  while (cur > 0) {
    const idx = lastPlate[cur];
    counts[idx] += 1;
    cur -= platePairs[idx].pair / unitPair;
  }
  for (let i = 0; i < platePairs.length; i += 1) {
    if (counts[i] > 0) perSide.push({ plate: platePairs[i].plate, count: counts[i] });
  }

  const loaded = (peeled * maxUnit + best) * unitPair;
  const leftover = remaining - loaded;
  return {
    valid, targetWeight, barWeight, belowBar, perSide,
    achievableWeight: (target - leftover) / 100,
    remainder: leftover / 100,
  };
}
