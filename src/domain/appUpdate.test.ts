import assert from 'node:assert/strict';
import test from 'node:test';
import {
  isUpdateAvailable,
  parseUpdateManifest,
  resolveInstalledVersionCode,
} from './appUpdate.ts';

test('parseUpdateManifest accepts valid release metadata', () => {
  const parsed = parseUpdateManifest({
    version: '1.0.1',
    versionCode: 220123456,
    apkUrl:
      'https://github.com/litfrapps/muscle-lab/releases/download/v1.0.1/muscle-lab.apk',
    builtAt: '2026-12-25T12:00:00Z',
    notes: 'Add in-app update checker',
  });

  assert.deepEqual(parsed, {
    version: '1.0.1',
    versionCode: 220123456,
    apkUrl:
      'https://github.com/litfrapps/muscle-lab/releases/download/v1.0.1/muscle-lab.apk',
    builtAt: '2026-12-25T12:00:00Z',
    notes: 'Add in-app update checker',
  });
});

test('parseUpdateManifest rejects missing fields, non-https URLs, or invalid versionCode', () => {
  assert.equal(parseUpdateManifest(null), null);
  assert.equal(
    parseUpdateManifest({ version: '', versionCode: 2, apkUrl: 'https://x/a.apk' }),
    null
  );
  assert.equal(
    parseUpdateManifest({
      version: '1.0.0',
      versionCode: 0,
      apkUrl: 'https://x/a.apk',
    }),
    null
  );
  assert.equal(
    parseUpdateManifest({
      version: '1.0.0',
      versionCode: 1.5,
      apkUrl: 'https://x/a.apk',
    }),
    null
  );
  assert.equal(
    parseUpdateManifest({
      version: '1.0.0',
      versionCode: 2,
      apkUrl: 'http://x/a.apk',
    }),
    null
  );
  assert.equal(
    parseUpdateManifest({
      version: '1.0.0',
      versionCode: 2,
      apkUrl: 'https://',
    }),
    null
  );
  assert.equal(
    parseUpdateManifest({
      version: '1.0.1',
      versionCode: 220123456,
      apkUrl: 'https://evil.example/muscle-lab.apk',
    }),
    null
  );
  assert.equal(
    parseUpdateManifest({
      version: '1.0.1',
      versionCode: 220123456,
      apkUrl:
        'https://github.com/other-org/muscle-lab/releases/download/v1.0.1/muscle-lab.apk',
    }),
    null
  );
  assert.equal(
    parseUpdateManifest({
      version: '1.0.1',
      versionCode: 220123456,
      apkUrl:
        'https://github.com/litfrapps/muscle-lab/releases/download/v1.0.1/not-an-apk.zip',
    }),
    null
  );
});

test('isUpdateAvailable compares integer build numbers', () => {
  const manifest = {
    version: '1.0.1',
    versionCode: 10,
    apkUrl:
      'https://github.com/litfrapps/muscle-lab/releases/download/v1.0.1/muscle-lab.apk',
  };

  assert.equal(isUpdateAvailable(0, manifest), true);
  assert.equal(isUpdateAvailable(9, manifest), true);
  assert.equal(isUpdateAvailable(10, manifest), false);
  assert.equal(isUpdateAvailable(11, manifest), false);
  assert.equal(isUpdateAvailable(-1, manifest), false);
  assert.equal(isUpdateAvailable(Number.NaN, manifest), false);
});

test('resolveInstalledVersionCode parses positive integers and rejects invalid values', () => {
  assert.equal(resolveInstalledVersionCode(12), 12);
  assert.equal(resolveInstalledVersionCode('42'), 42);
  assert.equal(resolveInstalledVersionCode(0), 0);
  assert.equal(resolveInstalledVersionCode(1.5), 0);
  assert.equal(resolveInstalledVersionCode(true), 0);
  assert.equal(resolveInstalledVersionCode(''), 0);
  assert.equal(resolveInstalledVersionCode(undefined), 0);
  assert.equal(resolveInstalledVersionCode(null), 0);
});
