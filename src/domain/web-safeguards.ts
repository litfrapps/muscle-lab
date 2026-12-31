import type { Session } from './types.ts';

const MS_PER_DAY = 86_400_000;
const FIRST_BACKUP_MIN_SESSIONS = 3;
const STALE_BACKUP_DAYS = 7;
const STALE_BACKUP_NEW_SESSIONS = 5;
const LAST_CHANGE_KEY = 'muscle-lab:last-data-change';

export function recordWebDataChange(iso: string | null = new Date().toISOString()): void {
  if (typeof window === 'undefined') return;
  try {
    if (iso === null) window.localStorage.removeItem(LAST_CHANGE_KEY);
    else window.localStorage.setItem(LAST_CHANGE_KEY, iso);
  } catch {
    // Backup reminders are best effort when site storage is restricted.
  }
}

export function readWebLastDataChange(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(LAST_CHANGE_KEY);
  } catch {
    return null;
  }
}

export interface BrowserEnvironment {
  userAgent: string;
  maxTouchPoints: number;
  isStandalone: boolean;
}

export type IosInstallPromptKind = 'safari' | 'open_in_safari';

export interface WebBackupNudge {
  reason: 'no_backup' | 'stale_backup';
  unsavedCount: number;
  daysSinceBackup: number | null;
  hasUnsavedChanges?: boolean;
}

const IOS_OPEN_IN_SAFARI_UA =
  /FBAN|FBAV|FB_IAB|Instagram|WhatsApp|Line\/|Twitter|Snapchat|Discord|Telegram|LinkedInApp|MicroMessenger|TikTok|BytedanceWebview|CriOS|FxiOS|EdgiOS|OPiOS|DuckDuckGo|YaBrowser|GSA\//i;

export function isAppleTouchBrowser(
  env: Pick<BrowserEnvironment, 'userAgent' | 'maxTouchPoints'>
): boolean {
  const ua = env.userAgent || '';
  const isClassicIos = /iPhone|iPad|iPod/i.test(ua);
  const isIpadDesktopUa = /Macintosh/i.test(ua) && env.maxTouchPoints > 1;
  return isClassicIos || isIpadDesktopUa;
}

export function isIosNonStandaloneBrowser(env: BrowserEnvironment): boolean {
  if (env.isStandalone) return false;
  return isAppleTouchBrowser(env);
}

export function getIosInstallPromptKind(
  env: BrowserEnvironment
): IosInstallPromptKind | null {
  if (!isIosNonStandaloneBrowser(env)) return null;
  const ua = env.userAgent || '';
  // Generic iOS WKWebView in-app browsers omit the Safari/ token; third-party iOS browsers include their own token.
  const isGenericWebView = !/Safari\//i.test(ua);
  if (isGenericWebView || IOS_OPEN_IN_SAFARI_UA.test(ua)) {
    return 'open_in_safari';
  }
  return 'safari';
}

function sessionTimestampMs(session: Session): number {
  const parsed = Date.parse(session.completedAt ?? session.startedAt);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function getWebBackupNudge(input: {
  completedSessions: readonly Session[];
  lastBackupAt: string | null;
  lastChangeAt?: string | null;
  nowMs?: number;
}): WebBackupNudge | null {
  const {
    completedSessions,
    lastBackupAt,
    lastChangeAt = readWebLastDataChange(),
    nowMs = Date.now(),
  } = input;

  const timestamps = completedSessions.map(sessionTimestampMs);
  const parsedLastBackup =
    lastBackupAt !== null ? Date.parse(lastBackupAt) : Number.NaN;

  if (!Number.isFinite(parsedLastBackup)) {
    if (timestamps.length === 0) return null;
    const oldest = Math.min(...timestamps);
    const oldestAgeDays = Math.floor((nowMs - oldest) / MS_PER_DAY);
    if (
      completedSessions.length >= FIRST_BACKUP_MIN_SESSIONS ||
      oldestAgeDays >= STALE_BACKUP_DAYS
    ) {
      return {
        reason: 'no_backup',
        unsavedCount: completedSessions.length,
        daysSinceBackup: null,
      };
    }
    return null;
  }

  const unsavedCount = timestamps.filter((t) => t > parsedLastBackup).length;
  const hasUnsavedChanges = Date.parse(lastChangeAt ?? '') > parsedLastBackup;
  if (unsavedCount === 0 && !hasUnsavedChanges) return null;

  const daysSinceBackup = Math.max(
    0,
    Math.floor((nowMs - parsedLastBackup) / MS_PER_DAY)
  );
  if (
    hasUnsavedChanges ||
    daysSinceBackup >= STALE_BACKUP_DAYS ||
    unsavedCount >= STALE_BACKUP_NEW_SESSIONS
  ) {
    return {
      reason: 'stale_backup',
      unsavedCount,
      daysSinceBackup,
      ...(hasUnsavedChanges && { hasUnsavedChanges }),
    };
  }
  return null;
}

export interface HoldBounds {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export function isPointWithinHoldBounds(
  point: { x: number; y: number },
  bounds: HoldBounds,
  retentionPx = 16
): boolean {
  return (
    point.x >= bounds.left - retentionPx &&
    point.x <= bounds.right + retentionPx &&
    point.y >= bounds.top - retentionPx &&
    point.y <= bounds.bottom + retentionPx
  );
}
