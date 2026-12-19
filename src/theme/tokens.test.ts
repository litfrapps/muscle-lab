import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { colors, fonts, touchTargets, typography } from './tokens.ts';

describe('design tokens', () => {
  it('locks obsidian ground and crimson primary accent', () => {
    assert.equal(colors.obsidianGround, '#08080A');
    assert.equal(colors.crimsonPrimary, '#FF1E27');
  });

  it('enforces minimum one-handed gym touch targets', () => {
    assert.ok(touchTargets.minimum >= 44);
    assert.ok(touchTargets.setCheck >= 44);
    assert.ok(touchTargets.primaryCta >= 52);
  });

  it('applies tabular numerals to all numeric typography scales', () => {
    assert.deepEqual(typography.displayHero.fontVariant, ['tabular-nums']);
    assert.deepEqual(typography.metricLarge.fontVariant, ['tabular-nums']);
    assert.deepEqual(typography.numericInput.fontVariant, ['tabular-nums']);
  });

  it('centralizes Barlow Condensed and Plus Jakarta Sans font families', () => {
    assert.equal(fonts.displayBold, 'BarlowCondensed-Bold');
    assert.equal(fonts.bodyMedium, 'PlusJakartaSans-Medium');
  });
});
