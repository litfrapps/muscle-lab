export const UPDATE_MANIFEST_URL =
  'https://github.com/litfrapps/muscle-lab/releases/latest/download/version.json';

export type UpdateManifest = {
  version: string;
  versionCode: number;
  apkUrl: string;
  builtAt?: string;
  notes?: string;
};

const ALLOWED_APK_HOST = 'github.com';
const ALLOWED_APK_PATH_PREFIX = '/litfrapps/muscle-lab/releases/download/';

function isAllowedApkUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return (
      url.protocol === 'https:' &&
      url.hostname === ALLOWED_APK_HOST &&
      url.pathname.startsWith(ALLOWED_APK_PATH_PREFIX) &&
      url.pathname.endsWith('.apk')
    );
  } catch {
    return false;
  }
}

export function parseUpdateManifest(raw: unknown): UpdateManifest | null {
  if (typeof raw !== 'object' || raw === null) {
    return null;
  }

  const record = raw as Record<string, unknown>;
  const version = typeof record.version === 'string' ? record.version.trim() : '';
  const versionCode =
    typeof record.versionCode === 'number' && Number.isSafeInteger(record.versionCode)
      ? record.versionCode
      : 0;
  const apkUrl = typeof record.apkUrl === 'string' ? record.apkUrl.trim() : '';

  if (!version || versionCode <= 0 || !isAllowedApkUrl(apkUrl)) {
    return null;
  }

  return {
    version,
    versionCode,
    apkUrl,
    builtAt: typeof record.builtAt === 'string' ? record.builtAt : undefined,
    notes:
      typeof record.notes === 'string' && record.notes.trim()
        ? record.notes.trim()
        : undefined,
  };
}

export function resolveInstalledVersionCode(value: unknown): number {
  if (
    typeof value === 'boolean' ||
    value === null ||
    value === undefined ||
    value === ''
  ) {
    return 0;
  }
  const numeric = typeof value === 'number' ? value : Number(value);
  return Number.isSafeInteger(numeric) && numeric > 0 ? numeric : 0;
}

export function isUpdateAvailable(
  currentVersionCode: number,
  manifest: UpdateManifest
): boolean {
  if (!Number.isSafeInteger(currentVersionCode) || currentVersionCode < 0) {
    return false;
  }
  return manifest.versionCode > currentVersionCode;
}
