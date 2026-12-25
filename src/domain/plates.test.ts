import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  BAR_WEIGHT_PRESETS,
  MAX_INTERACTIVE_PLATES_PER_SIDE,
  STANDARD_PLATES,
  addPlateToStack,
  calculatePlates,
  countPlatesPerSide,
  defaultAvailablePlates,
  defaultBarWeight,
  expandPlateBreakdown,
  normalizeAvailablePlatesForUnit,
  parseAvailablePlates,
  perSideWeightFromStack,
  removePlateFromStack,
  summarizePlateStack,
  totalWeightFromStack,
} from './plates.ts';

test('bar presets and standard plate sizes are ordered heaviest first', () => {
  assert.equal(defaultBarWeight('kg'), 20);
  assert.equal(defaultBarWeight('lbs'), 45);
  assert.deepEqual(BAR_WEIGHT_PRESETS.kg, [20, 15, 10, 0]);
  assert.deepEqual(BAR_WEIGHT_PRESETS.lbs, [45, 35, 25, 0]);
  for (const unit of ['kg', 'lbs'] as const) {
    for (const plate of STANDARD_PLATES[unit]) {
      assert.deepEqual(calculatePlates(plate * 2, 0, unit).perSide, [{ plate, count: 1 }]);
    }
  }
});

test('greedy loading counts identical plates per side and uses fractional pairs', () => {
  assert.deepEqual(calculatePlates(162.5, 20, 'kg'), {
    valid: true, targetWeight: 162.5, barWeight: 20,
    achievableWeight: 162.5, remainder: 0, belowBar: false,
    perSide: [{ plate: 25, count: 2 }, { plate: 20, count: 1 }, { plate: 1.25, count: 1 }],
  });
  assert.deepEqual(calculatePlates(228, 45, 'lbs'), {
    valid: true, targetWeight: 228, barWeight: 45,
    achievableWeight: 225, remainder: 3, belowBar: false,
    perSide: [{ plate: 45, count: 2 }],
  });
});

test('custom available plates recalculate around missing sizes and avoid greedy dead ends', () => {
  // Gym without 25 kg plates and with all 15s taken
  assert.deepEqual(calculatePlates(100, 20, 'kg', [20, 15, 10, 5, 2.5, 1.25]), {
    valid: true, targetWeight: 100, barWeight: 20,
    achievableWeight: 100, remainder: 0, belowBar: false,
    perSide: [{ plate: 20, count: 2 }],
  });
  assert.deepEqual(calculatePlates(90, 20, 'kg', [20, 10, 5, 2.5, 1.25]), {
    valid: true, targetWeight: 90, barWeight: 20,
    achievableWeight: 90, remainder: 0, belowBar: false,
    perSide: [{ plate: 20, count: 1 }, { plate: 10, count: 1 }, { plate: 5, count: 1 }],
  });

  // Non-canonical subsets where greedy would leave an unnecessary remainder
  assert.deepEqual(calculatePlates(60, 20, 'kg', [15, 10]), {
    valid: true, targetWeight: 60, barWeight: 20,
    achievableWeight: 60, remainder: 0, belowBar: false,
    perSide: [{ plate: 10, count: 2 }],
  });
  assert.deepEqual(calculatePlates(80, 20, 'kg', [20, 15]), {
    valid: true, targetWeight: 80, barWeight: 20,
    achievableWeight: 80, remainder: 0, belowBar: false,
    perSide: [{ plate: 15, count: 2 }],
  });
  assert.deepEqual(calculatePlates(145, 45, 'lbs', [45, 35, 25, 10]), {
    valid: true, targetWeight: 145, barWeight: 45,
    achievableWeight: 145, remainder: 0, belowBar: false,
    perSide: [{ plate: 25, count: 2 }],
  });

  // Large weights still peel cleanly and hit exact targets
  assert.deepEqual(calculatePlates(5020, 20, 'kg', [20, 10, 5]), {
    valid: true, targetWeight: 5020, barWeight: 20,
    achievableWeight: 5020, remainder: 0, belowBar: false,
    perSide: [{ plate: 20, count: 125 }],
  });
});

test('impossible plate combinations report exact remainder and closest achievable weight', () => {
  // No plates enabled
  assert.deepEqual(calculatePlates(100, 20, 'kg', []), {
    valid: true, targetWeight: 100, barWeight: 20,
    achievableWeight: 20, remainder: 80, belowBar: false,
    perSide: [],
  });
  assert.deepEqual(calculatePlates(20, 20, 'kg', []), {
    valid: true, targetWeight: 20, barWeight: 20,
    achievableWeight: 20, remainder: 0, belowBar: false,
    perSide: [],
  });

  // Smallest enabled pair exceeds remaining weight
  assert.deepEqual(calculatePlates(30, 20, 'kg', [20]), {
    valid: true, targetWeight: 30, barWeight: 20,
    achievableWeight: 20, remainder: 10, belowBar: false,
    perSide: [],
  });

  // Partial closest load when fractional plates are disabled
  assert.deepEqual(calculatePlates(85, 20, 'kg', [20, 10, 5]), {
    valid: true, targetWeight: 85, barWeight: 20,
    achievableWeight: 80, remainder: 5, belowBar: false,
    perSide: [{ plate: 20, count: 1 }, { plate: 10, count: 1 }],
  });
});

test('available plate normalization and parsing enforce standard sizes and canonical order', () => {
  assert.deepEqual(normalizeAvailablePlatesForUnit('kg', [5, 20, 5, 10]), [20, 10, 5]);
  assert.deepEqual(normalizeAvailablePlatesForUnit('lbs', []), []);
  assert.throws(() => normalizeAvailablePlatesForUnit('kg', [45]), /invalid kg plate/i);
  assert.throws(() => normalizeAvailablePlatesForUnit('lbs', [1.25]), /invalid lbs plate/i);

  assert.deepEqual(parseAvailablePlates(null), defaultAvailablePlates());
  assert.deepEqual(parseAvailablePlates('not-json'), defaultAvailablePlates());
  assert.deepEqual(
    parseAvailablePlates(JSON.stringify({ kg: [10, 20], lbs: [45, 10] })),
    { kg: [20, 10], lbs: [45, 10] }
  );
});

test('hundredths stay exact even just below the next plate pair', () => {
  const result = calculatePlates(25.09, 20.1, 'kg');
  assert.deepEqual(result.perSide, [{ plate: 1.25, count: 1 }]);
  assert.equal(result.achievableWeight, 22.6);
  assert.equal(result.remainder, 2.49);
  assert.equal(calculatePlates(25.1, 20.1, 'kg').remainder, 0);
  assert.equal(calculatePlates(49.99, 45, 'lbs').remainder, 4.99);
});

test('targets at or below the bar need no plates', () => {
  for (const targetWeight of [15, 20]) {
    assert.deepEqual(calculatePlates(targetWeight, 20, 'kg'), {
      valid: true, targetWeight, barWeight: 20, achievableWeight: 20,
      remainder: 0, belowBar: targetWeight < 20, perSide: [],
    });
  }
});

test('invalid weights never suggest plates', () => {
  for (const weight of [-1, NaN, Infinity, -Infinity, 0]) {
    const invalid = calculatePlates(weight, 20, 'kg');
    assert.equal(invalid.valid, false);
    assert.equal(invalid.belowBar, false);
    assert.deepEqual(invalid.perSide, []);
    if (weight !== 0) assert.equal(calculatePlates(100, weight, 'kg').valid, false);
  }
});

test('interactive plate stack helpers maintain heaviest-inside order and exact weight totals', () => {
  const fromBreakdown = expandPlateBreakdown([
    { plate: 5, count: 1 },
    { plate: 25, count: 2 },
    { plate: 1.25, count: 1 },
  ]);
  assert.deepEqual(fromBreakdown, [25, 25, 5, 1.25]);
  assert.equal(perSideWeightFromStack(fromBreakdown), 56.25);
  assert.equal(totalWeightFromStack(fromBreakdown, 20), 132.5);
  assert.deepEqual(summarizePlateStack(fromBreakdown), [
    { plate: 25, count: 2 },
    { plate: 5, count: 1 },
    { plate: 1.25, count: 1 },
  ]);

  let stack: number[] = [];
  stack = addPlateToStack(stack, 10);
  stack = addPlateToStack(stack, 25);
  stack = addPlateToStack(stack, 15);
  assert.deepEqual(stack, [25, 15, 10]);
  assert.equal(totalWeightFromStack(stack, 20), 120);

  // Removing by index drops only that plate and preserves sorted order
  stack = removePlateFromStack(stack, 1);
  assert.deepEqual(stack, [25, 10]);
  assert.deepEqual(removePlateFromStack(stack, 99), [25, 10]);
  assert.deepEqual(removePlateFromStack(stack, -1), [25, 10]);

  // Enforces interactive plate cap per side
  let full: number[] = [];
  for (let i = 0; i < MAX_INTERACTIVE_PLATES_PER_SIDE + 3; i += 1) {
    full = addPlateToStack(full, 25);
  }
  assert.equal(full.length, MAX_INTERACTIVE_PLATES_PER_SIDE);
  assert.equal(totalWeightFromStack(full, 20), 20 + MAX_INTERACTIVE_PLATES_PER_SIDE * 50);

  // Bounded expansion safely caps huge plate counts without unbounded allocation
  const hugeBreakdown = [{ plate: 25, count: 200_000_000 }];
  assert.equal(countPlatesPerSide(hugeBreakdown), 200_000_000);
  assert.equal(expandPlateBreakdown(hugeBreakdown, 10).length, 10);

  // Sub-hundredth targets never round upward past the requested load
  const belowExact = calculatePlates(49.999, 20, 'kg');
  assert.equal(belowExact.achievableWeight, 47.5);
  assert.ok(belowExact.achievableWeight <= 49.999);
});
