import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STARTER_TEMPLATES, validateRoutine } from './routines.ts';
import { BUILTIN_EXERCISES } from './exercises.ts';
test('12 distinct Starter Templates use built-in IDs and explicit Working Set targets', () => {
  assert.equal(new Set(STARTER_TEMPLATES.map((t) => t.id)).size, 12);
  for (const template of STARTER_TEMPLATES) {
    validateRoutine(template);
    for (const item of template.items)
      assert.ok(BUILTIN_EXERCISES.some((e) => e.id === item.exerciseId));
  }
});
