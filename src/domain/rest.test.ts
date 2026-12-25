import { test } from 'node:test';
import assert from 'node:assert/strict';
import { remaining, shouldAutoStartRest, transition } from './rest.ts';
import { SET_CATEGORIES } from './types.ts';

test('automatic rest includes failure and dropsets but can exclude warmups or all sets', () => {
  for (const category of SET_CATEGORIES) {
    assert.equal(shouldAutoStartRest('all', category), true);
    assert.equal(shouldAutoStartRest('working_only', category), category !== 'warmup');
    assert.equal(shouldAutoStartRest('manual', category), false);
  }
});

test('Rest Timer uses a deadline, replaces alerts and cancels on every exit', () => {
  const start = transition(
    null,
    { type: 'start', entryId: 'e', seconds: 120 },
    500
  );
  assert.equal(start.intent, 'schedule');
  assert.equal(remaining(start.next, 120499), 1);
  assert.equal(remaining(start.next, 120501), 0);
  const extended = transition(start.next, { type: 'extend' }, 5000);
  assert.equal(extended.intent, 'replace');
  assert.equal(extended.next?.endTime, 135500);
  assert.equal(
    transition(
      extended.next,
      { type: 'reset', entryId: 'e', seconds: 30 },
      5000
    ).next?.endTime,
    35000
  );
  for (const type of ['skip', 'finish', 'discard', 'expire'] as const)
    assert.deepEqual(transition(start.next, { type }, 120500), {
      next: null,
      intent: 'cancel',
    });
});
