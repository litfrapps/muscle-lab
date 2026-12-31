import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, test } from 'node:test';
import type { Session } from './types.ts';
import {
  getIosInstallPromptKind,
  getWebBackupNudge,
  isAppleTouchBrowser,
  isIosNonStandaloneBrowser,
  isPointWithinHoldBounds,
  readWebLastDataChange,
  recordWebDataChange,
} from './web-safeguards.ts';

function makeSession(id: string, completedAt: string): Session {
  return {
    id,
    status: 'completed',
    startedAt: completedAt,
    completedAt,
    durationSeconds: 1800,
    note: '',
    routineName: null,
    entries: [],
  };
}

describe('isAppleTouchBrowser', () => {
  test('matches iPhone/iPad browsers regardless of standalone mode and excludes Android/desktop', () => {
    assert.equal(
      isAppleTouchBrowser({
        userAgent:
          'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15',
        maxTouchPoints: 5,
      }),
      true
    );
    assert.equal(
      isAppleTouchBrowser({
        userAgent:
          'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15',
        maxTouchPoints: 5,
      }),
      true
    );
    assert.equal(
      isAppleTouchBrowser({
        userAgent:
          'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
        maxTouchPoints: 5,
      }),
      false
    );
    assert.equal(
      isAppleTouchBrowser({
        userAgent:
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        maxTouchPoints: 0,
      }),
      false
    );
  });
});

describe('isIosNonStandaloneBrowser', () => {
  test('detects iPhone and iPadOS Safari when not standalone', () => {
    assert.equal(
      isIosNonStandaloneBrowser({
        userAgent:
          'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15',
        maxTouchPoints: 5,
        isStandalone: false,
      }),
      true
    );
    assert.equal(
      isIosNonStandaloneBrowser({
        userAgent:
          'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15',
        maxTouchPoints: 5,
        isStandalone: false,
      }),
      true
    );
  });

  test('returns false when installed standalone or on non-iOS devices', () => {
    assert.equal(
      isIosNonStandaloneBrowser({
        userAgent:
          'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15',
        maxTouchPoints: 5,
        isStandalone: true,
      }),
      false
    );
    assert.equal(
      isIosNonStandaloneBrowser({
        userAgent:
          'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36',
        maxTouchPoints: 0,
        isStandalone: false,
      }),
      false
    );
    assert.equal(
      isIosNonStandaloneBrowser({
        userAgent:
          'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36',
        maxTouchPoints: 5,
        isStandalone: false,
      }),
      false
    );
  });
});

describe('getIosInstallPromptKind', () => {
  test('returns safari for iOS Safari / Brave and iPadOS Safari', () => {
    assert.equal(
      getIosInstallPromptKind({
        userAgent:
          'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
        maxTouchPoints: 5,
        isStandalone: false,
      }),
      'safari'
    );
    assert.equal(
      getIosInstallPromptKind({
        userAgent:
          'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15',
        maxTouchPoints: 5,
        isStandalone: false,
      }),
      'safari'
    );
  });

  test('returns open_in_safari for third-party and in-app iOS browsers', () => {
    const cases = [
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.0.0 Mobile/15E148 Safari/604.1',
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) FxiOS/133.0 Mobile/15E148 Safari/605.1.15',
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) EdgiOS/131.0 Mobile/15E148 Safari/605.1.15',
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 350.0',
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/MessengerForiOS;FBAV/480.0]',
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148',
    ];
    for (const userAgent of cases) {
      assert.equal(
        getIosInstallPromptKind({
          userAgent,
          maxTouchPoints: 5,
          isStandalone: false,
        }),
        'open_in_safari',
        userAgent
      );
    }
  });

  test('returns null for standalone iOS PWAs and non-iOS browsers', () => {
    assert.equal(
      getIosInstallPromptKind({
        userAgent:
          'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148',
        maxTouchPoints: 5,
        isStandalone: true,
      }),
      null
    );
    assert.equal(
      getIosInstallPromptKind({
        userAgent:
          'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
        maxTouchPoints: 5,
        isStandalone: false,
      }),
      null
    );
  });
});

describe('getWebBackupNudge', () => {
  const nowMs = Date.parse('2026-12-30T12:00:00.000Z');

  test('flags a historical import or measurement edit even with no newer workouts', () => {
    const lastBackupAt = '2026-12-30T09:00:00.000Z';
    for (const completedSessions of [[], [makeSession('old', '2025-12-01T08:00:00Z')]]) {
      const input = { completedSessions, lastBackupAt, nowMs };
      assert.deepEqual(
        getWebBackupNudge({ ...input, lastChangeAt: '2026-12-30T10:00:00Z' }),
        { reason: 'stale_backup', unsavedCount: 0, daysSinceBackup: 0, hasUnsavedChanges: true }
      );
      for (const lastChangeAt of [lastBackupAt, '2026-12-29T07:00:00Z', 'bad', null]) {
        assert.equal(getWebBackupNudge({ ...input, lastChangeAt }), null);
      }
    }
  });

  test('ignores unavailable and restricted browser storage', (t) => {
    recordWebDataChange();
    assert.equal(readWebLastDataChange(), null);
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: { get localStorage() { throw new Error('Storage blocked'); } },
    });
    t.after(() => { Reflect.deleteProperty(globalThis, 'window'); });
    recordWebDataChange();
    assert.equal(readWebLastDataChange(), null);
  });

  test('returns null with zero sessions or fewer than 3 recent sessions', () => {
    assert.equal(
      getWebBackupNudge({
        completedSessions: [],
        lastBackupAt: null,
        nowMs,
      }),
      null
    );
    assert.equal(
      getWebBackupNudge({
        completedSessions: [
          makeSession('s1', '2026-12-28T10:00:00.000Z'),
          makeSession('s2', '2026-12-29T10:00:00.000Z'),
        ],
        lastBackupAt: null,
        nowMs,
      }),
      null
    );
  });

  test('nudges on first backup after 3 sessions or after 7 days with 1+ session', () => {
    assert.deepEqual(
      getWebBackupNudge({
        completedSessions: [
          makeSession('s1', '2026-12-28T10:00:00.000Z'),
          makeSession('s2', '2026-12-29T10:00:00.000Z'),
          makeSession('s3', '2026-12-30T10:00:00.000Z'),
        ],
        lastBackupAt: null,
        nowMs,
      }),
      { reason: 'no_backup', unsavedCount: 3, daysSinceBackup: null }
    );

    assert.deepEqual(
      getWebBackupNudge({
        completedSessions: [makeSession('s1', '2026-12-20T10:00:00.000Z')],
        lastBackupAt: null,
        nowMs,
      }),
      { reason: 'no_backup', unsavedCount: 1, daysSinceBackup: null }
    );
  });

  test('never nudges when no new sessions were logged after lastBackupAt', () => {
    assert.equal(
      getWebBackupNudge({
        completedSessions: [makeSession('s1', '2026-12-10T10:00:00.000Z')],
        lastBackupAt: '2026-12-15T10:00:00.000Z',
        nowMs,
      }),
      null
    );
  });

  test('nudges when backup is 7+ days stale with new sessions or 5+ new sessions logged', () => {
    assert.deepEqual(
      getWebBackupNudge({
        completedSessions: [
          makeSession('s1', '2026-12-10T10:00:00.000Z'),
          makeSession('s2', '2026-12-29T10:00:00.000Z'),
        ],
        lastBackupAt: '2026-12-20T10:00:00.000Z',
        nowMs,
      }),
      { reason: 'stale_backup', unsavedCount: 1, daysSinceBackup: 10 }
    );

    assert.deepEqual(
      getWebBackupNudge({
        completedSessions: [
          makeSession('s1', '2026-12-26T10:00:00.000Z'),
          makeSession('s2', '2026-12-27T10:00:00.000Z'),
          makeSession('s3', '2026-12-28T10:00:00.000Z'),
          makeSession('s4', '2026-12-29T10:00:00.000Z'),
          makeSession('s5', '2026-12-30T10:00:00.000Z'),
        ],
        lastBackupAt: '2026-12-25T10:00:00.000Z',
        nowMs,
      }),
      { reason: 'stale_backup', unsavedCount: 5, daysSinceBackup: 5 }
    );
  });
});

describe('isPointWithinHoldBounds', () => {
  const bounds = { left: 100, right: 220, top: 300, bottom: 344 };

  test('allows stationary points and slight finger drift up to retention offset', () => {
    assert.equal(isPointWithinHoldBounds({ x: 160, y: 320 }, bounds, 16), true);
    assert.equal(isPointWithinHoldBounds({ x: 84, y: 284 }, bounds, 16), true);
    assert.equal(isPointWithinHoldBounds({ x: 236, y: 360 }, bounds, 16), true);
  });

  test('rejects points dragged beyond the retention boundary', () => {
    assert.equal(isPointWithinHoldBounds({ x: 83, y: 320 }, bounds, 16), false);
    assert.equal(isPointWithinHoldBounds({ x: 237, y: 320 }, bounds, 16), false);
    assert.equal(isPointWithinHoldBounds({ x: 160, y: 283 }, bounds, 16), false);
    assert.equal(isPointWithinHoldBounds({ x: 160, y: 594 }, bounds, 16), false);
  });
});

function stripHtmlAndCssComments(source: string): string {
  return source
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '');
}

describe('PWA shell touch selection and iOS full-screen viewport', () => {
  test('disables iOS text selection and callouts globally while keeping inputs editable', () => {
    const html = stripHtmlAndCssComments(
      readFileSync(new URL('../../public/index.html', import.meta.url), 'utf8')
    );
    assert.match(html, /html,\s*body\s*\{[^}]*-webkit-user-select:\s*none/s);
    assert.match(html, /html,\s*body\s*\{[^}]*-webkit-touch-callout:\s*none/s);
    assert.match(html, /input,\s*textarea,[^}]*-webkit-user-select:\s*text/s);
  });

  test('fills Safari dynamic viewport and overrides standalone iOS PWAs to 100vh', () => {
    const html = stripHtmlAndCssComments(
      readFileSync(new URL('../../public/index.html', import.meta.url), 'utf8')
    );
    const viewportMeta = html.match(/<meta\b[^>]*name=["']viewport["'][^>]*>/i);
    assert.ok(viewportMeta, 'Expected a <meta name="viewport"> tag');
    assert.match(viewportMeta[0], /content=["'][^"']*viewport-fit=cover[^"']*["']/i);
    assert.match(html, /html,\s*body\s*\{[^}]*height:\s*100dvh/s);
    assert.match(
      html,
      /@media\s*\(display-mode:\s*standalone\)[^}]*html,\s*body\s*\{[^}]*height:\s*100vh/s
    );
  });
});
