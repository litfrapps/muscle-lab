import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  bilateralSymmetry, compareBodyMeasurements, convertLength, defaultLengthUnit,
  MEASUREMENT_LOCATIONS, MEASUREMENT_SITE_KEYS, MEASUREMENT_SITES, measurementSeries, parseDateInput,
  parseOptionalNumber, toCm, toKg, toLocalDateInput, validateBodyMeasurement,
  type BodyMeasurementEntry, type MeasurementSiteKey,
} from './measurements.ts';
import { convertWeight } from './progression.ts';

const empty: BodyMeasurementEntry = {
  id: 'empty', measuredAt: '2024-02-29T12:00:00Z',
  bodyweightKg: null, bodyFatPercent: null, measurementsCm: {}, note: '',
};

test('bodyweight preserves metric precision and round-trips tenths of a pound', () => {
  assert.equal(toKg(71.25, 'kg'), 71.25);
  assert.equal(toKg(160, 'lbs'), 72.575);
  for (const lbs of [160, 160.1, 160.2]) {
    assert.equal(convertWeight(toKg(lbs, 'lbs'), 'kg', 'lbs'), lbs);
  }
});

test('length defaults track the weight unit and round only the inch display', () => {
  assert.equal(defaultLengthUnit('kg'), 'cm');
  assert.equal(defaultLengthUnit('lbs'), 'in');
  assert.equal(toCm(1, 'in'), 2.54);
  assert.equal(convertLength(2.54, 'in'), 1);
  assert.equal(convertLength(100, 'in'), 39.4);
  assert.equal(convertLength(toCm(32.5, 'in'), 'in'), 32.5);
  assert.equal(convertLength(37.25, 'cm'), 37.25);
  assert.equal(toCm(37.25, 'cm'), 37.25);
});

test('validation requires a metric and a real ISO timestamp with time zone', () => {
  assert.throws(() => validateBodyMeasurement({ ...empty, note: 'No values' }), /at least one/i);
  const valid = { ...empty, bodyweightKg: 80 };
  validateBodyMeasurement(valid);
  validateBodyMeasurement({ ...valid, measuredAt: '2026-01-01T00:00:00+08:00' });
  for (const measuredAt of ['yesterday', '2026-01-01', '2026-02-29T00:00:00Z', '2026-01-01T25:00:00Z']) {
    assert.throws(() => validateBodyMeasurement({ ...valid, measuredAt }), {
      message: 'Enter a valid measurement date with timezone.',
    });
  }
  const measurementsCm = { neck: 35, unknown: 20 };
  assert.throws(() => validateBodyMeasurement({ ...valid, measurementsCm }), {
    message: 'Unknown measurement site.',
  });
});

test('each metric is sufficient alone, finite and within inclusive bounds', () => {
  for (const [metric, min, max] of [['bodyweightKg', 20, 400], ['bodyFatPercent', 2, 70]] as const) {
    for (const value of [min, max]) validateBodyMeasurement({ ...empty, [metric]: value });
    for (const value of [min - 0.1, max + 0.1, NaN, Infinity]) {
      assert.throws(() => validateBodyMeasurement({ ...empty, [metric]: value }), {
        message: metric === 'bodyweightKg'
          ? 'Bodyweight must be between 20 and 400 kg.'
          : 'Body fat must be between 2% and 70%.',
      });
    }
  }
  for (const { key, label } of MEASUREMENT_SITES) {
    for (const value of [10, 300]) validateBodyMeasurement({ ...empty, measurementsCm: { [key]: value } });
    for (const value of [9.99, 300.01, NaN, Infinity]) {
      assert.throws(() => validateBodyMeasurement({
        ...empty, bodyweightKg: 80, measurementsCm: { [key]: value },
      }), { message: `${label} must be between 10 and 300 cm.` });
    }
  }
});

const older = {
  ...empty, id: 'a', measuredAt: '2026-02-01T01:00:00+08:00',
  bodyweightKg: 80, bodyFatPercent: 20, measurementsCm: { waist: 90, chest: 100 },
};
const newer = {
  ...empty, id: 'b', measuredAt: '2026-01-31T18:00:00Z',
  bodyweightKg: 84, bodyFatPercent: 18, measurementsCm: { waist: 81, neck: 38 },
};

test('series sorts instants without mutating entries and omits missing metrics', () => {
  const entries = [newer, empty, older];
  const weights = measurementSeries(entries, 'bodyweight', 'cm', 'lbs');
  assert.deepEqual(weights.map(p => [p.entry.id, p.value]), [['a', 176.4], ['b', 185.2]]);
  assert.ok(weights.every(p => p.dateLabel.length));
  assert.deepEqual(measurementSeries(entries, 'waist', 'in', 'kg').map(p => p.value), [35.4, 31.9]);
  assert.deepEqual(measurementSeries(entries, 'bodyFat', 'in', 'lbs').map(p => p.value), [20, 18]);
  assert.deepEqual(measurementSeries(entries, 'chest', 'cm', 'kg').map(p => p.entry), [older]);
  assert.deepEqual(measurementSeries(entries, 'hips', 'cm', 'kg'), []);
  assert.deepEqual(entries, [newer, empty, older]);
});

test('comparisons include all metrics, signed changes, and no deltas across gaps', () => {
  const rows = compareBodyMeasurements(older, newer, 'in', 'lbs');
  assert.deepEqual(rows.map(r => r.key), ['bodyweight', 'bodyFat', ...MEASUREMENT_SITE_KEYS]);
  const row = (key: string) => rows.find(r => r.key === key)!;
  assert.deepEqual(row('bodyweight'), {
    key: 'bodyweight', label: 'Bodyweight', unit: 'lbs', olderValue: 176.4, newerValue: 185.2,
    delta: 8.8, deltaPercent: 5,
  });
  assert.equal(row('bodyFat').unit, '%');
  assert.equal(row('bodyFat').delta, -2);
  assert.equal(row('bodyFat').deltaPercent, -10);
  assert.equal(row('waist').unit, 'in');
  assert.equal(row('waist').delta, -3.5);
  assert.equal(row('waist').deltaPercent, -10);
  assert.equal(row('neck').olderValue, null);
  assert.equal(row('chest').newerValue, null);
  for (const key of ['neck', 'chest', 'hips']) {
    assert.equal(row(key).delta, null);
    assert.equal(row(key).deltaPercent, null);
  }
  const metric = compareBodyMeasurements(newer, older, 'cm', 'kg');
  assert.equal(metric[0].delta, -4);
  assert.equal(metric.find(r => r.key === 'waist')?.delta, 9);
});

test('bilateral differences separate relaxed and flexed pairs, preserve side and distinguish missing from equal', () => {
  const entry = { ...empty, measurementsCm: {
    bicepLeftRelaxed: 34,
    bicepLeft: 42, bicepRight: 38, forearmRight: 30,
    thighLeft: 55, thighRight: 55, thighLeftFlexed: 58, thighRightFlexed: 57,
    calfLeft: 35, calfRight: 36,
  } };
  const pairs = bilateralSymmetry(entry, 'cm');
  assert.deepEqual(
    pairs.map(p => p.pairLabel),
    [
      'Bicep (relaxed)', 'Bicep (flexed)',
      'Forearm (relaxed)', 'Forearm (flexed)',
      'Thigh (relaxed)', 'Thigh (flexed)',
      'Calf (relaxed)', 'Calf (flexed)',
    ]
  );
  assert.deepEqual(pairs.map(p => p.dominant), [null, 'L', null, null, 'Even', 'L', 'R', null]);
  assert.deepEqual(pairs.map(p => p.diff), [null, 4, null, null, 0, 1, 1, null]);
  assert.deepEqual(pairs.map(p => p.diffPercent), [null, 10, null, null, 0, 1.7, 2.8, null]);
  // Relaxed left bicep never cross-compares against flexed right bicep.
  assert.equal(pairs[0].left, 34);
  assert.equal(pairs[0].right, null);
  assert.equal(pairs[2].left, null);
  assert.equal(pairs[2].right, 30);
  const inches = bilateralSymmetry(entry, 'in');
  assert.deepEqual(inches[1], {
    pairLabel: 'Bicep (flexed)', left: 16.5, right: 15, dominant: 'L', diff: 1.6, diffPercent: 10,
  });
  assert.ok(bilateralSymmetry(empty, 'cm').every(p => p.dominant === null && p.diff === null));
});

test('all 21 front guides align with the anatomy, bilateral links are reciprocal, and 13 locations partition every site', () => {
  const lines: Record<MeasurementSiteKey, number[]> = {
    neck: [322, 402, 268], shoulders: [196, 528, 342], chest: [258, 466, 390],
    waist: [268, 456, 542], hips: [260, 464, 658],
    bicepLeftRelaxed: [500, 552, 448], bicepRightRelaxed: [172, 224, 448],
    bicepLeft: [500, 552, 448], bicepRight: [172, 224, 448],
    forearmLeft: [542, 590, 575], forearmRight: [134, 182, 575],
    forearmLeftFlexed: [542, 590, 575], forearmRightFlexed: [134, 182, 575],
    thighLeft: [398, 484, 775], thighRight: [240, 326, 775],
    thighLeftFlexed: [398, 484, 775], thighRightFlexed: [240, 326, 775],
    calfLeft: [404, 478, 1085], calfRight: [246, 320, 1085],
    calfLeftFlexed: [404, 478, 1085], calfRightFlexed: [246, 320, 1085],
  };
  assert.deepEqual(MEASUREMENT_SITE_KEYS, Object.keys(lines));
  assert.deepEqual(MEASUREMENT_SITES.map(site => site.key), MEASUREMENT_SITE_KEYS);
  for (const { key, label, shortLabel, state, guide, bilateralPair } of MEASUREMENT_SITES) {
    const [x1, x2, y] = lines[key];
    assert.equal(guide.view, 'front');
    assert.deepEqual(guide.line, { x1, x2, y1: y, y2: y });
    assert.ok([label, shortLabel, guide.landmark, guide.posture, guide.tapeCue].every(s => s.trim()));
    if (!/Left|Right/.test(key)) {
      assert.equal(bilateralPair, undefined);
      assert.equal(state, undefined);
      continue;
    }
    assert.ok(state === 'relaxed' || state === 'flexed');
    assert.ok(bilateralPair);
    assert.equal(bilateralPair.side, key.includes('Left') ? 'L' : 'R');
    const other = MEASUREMENT_SITES.find(s => s.key === bilateralPair.counterpart)!;
    assert.equal(other.bilateralPair?.counterpart, key);
    assert.equal(other.bilateralPair?.pairLabel, bilateralPair.pairLabel);
    assert.equal(other.state, state);
    assert.notEqual(other.bilateralPair?.side, bilateralPair.side);
  }
  assert.equal(MEASUREMENT_LOCATIONS.length, 13);
  const coveredKeys = MEASUREMENT_LOCATIONS.flatMap((loc) =>
    loc.kind === 'single' ? [loc.siteKey] : [loc.relaxedKey, loc.flexedKey]
  );
  assert.equal(coveredKeys.length, MEASUREMENT_SITE_KEYS.length);
  assert.equal(new Set(coveredKeys).size, MEASUREMENT_SITE_KEYS.length);
  for (const loc of MEASUREMENT_LOCATIONS) {
    if (loc.kind === 'dual') {
      const relaxed = MEASUREMENT_SITES.find(s => s.key === loc.relaxedKey)!;
      const flexed = MEASUREMENT_SITES.find(s => s.key === loc.flexedKey)!;
      assert.equal(relaxed.state, 'relaxed');
      assert.equal(flexed.state, 'flexed');
      assert.deepEqual(relaxed.guide.line, flexed.guide.line);
    }
  }
});

test('measurement form parsers validate calendar dates, preserve timestamps, and parse optional numbers', () => {
  const existing = '2026-05-10T06:30:00.000Z';
  const localDay = toLocalDateInput(existing);
  assert.equal(parseDateInput(localDay, existing), existing);
  assert.throws(() => parseDateInput('2026/05/10'), /YYYY-MM-DD/);
  assert.throws(() => parseDateInput('2026-02-31'), /valid calendar date/);
  assert.equal(parseOptionalNumber('   ', 'Waist'), null);
  assert.equal(parseOptionalNumber('82,5', 'Waist'), 82.5);
  assert.throws(() => parseOptionalNumber('0', 'Waist'), /positive number/);
  assert.throws(() => parseOptionalNumber('abc', 'Waist'), /positive number/);
});
