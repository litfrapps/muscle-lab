import Constants from 'expo-constants';
import { File, Paths } from 'expo-file-system';
import * as IntentLauncher from 'expo-intent-launcher';
import { Linking, Platform } from 'react-native';
import {
  isUpdateAvailable,
  parseUpdateManifest,
  resolveInstalledVersionCode,
  UPDATE_MANIFEST_URL,
  type UpdateManifest,
} from '@/domain/appUpdate';

const FLAG_GRANT_READ_URI_PERMISSION = 1;
const FLAG_ACTIVITY_NEW_TASK = 268435456;
const APK_MIME_TYPE = 'application/vnd.android.package-archive';

export type InstalledVersion = {
  version: string;
  versionCode: number;
};

export type UpdateCheckResult =
  | { status: 'available'; manifest: UpdateManifest }
  | { status: 'up-to-date'; manifest: UpdateManifest }
  | { status: 'error'; message: string };

export function getInstalledVersion(): InstalledVersion {
  const version = Constants.expoConfig?.version ?? '1.0.0';
  // CI sets expo.android.versionCode via app.config.js before prebuild.
  const versionCode = resolveInstalledVersionCode(
    Constants.expoConfig?.android?.versionCode
  );
  return { version, versionCode };
}

const UPDATE_CHECK_TIMEOUT_MS = 15_000;

export async function checkForUpdate(): Promise<UpdateCheckResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), UPDATE_CHECK_TIMEOUT_MS);
  try {
    const response = await fetch(`${UPDATE_MANIFEST_URL}?t=${Date.now()}`, {
      cache: 'no-store',
      signal: controller.signal,
    });

    if (response.status === 404) {
      return { status: 'error', message: 'Updates are not public yet.' };
    }
    if (!response.ok) {
      return {
        status: 'error',
        message: `Update check failed (${response.status}).`,
      };
    }

    const manifest = parseUpdateManifest(await response.json());
    if (!manifest) {
      return { status: 'error', message: 'Invalid update metadata.' };
    }

    const installed = getInstalledVersion();
    if (isUpdateAvailable(installed.versionCode, manifest)) {
      return { status: 'available', manifest };
    }

    return { status: 'up-to-date', manifest };
  } catch {
    return {
      status: 'error',
      message: 'Could not reach GitHub. Check your connection.',
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function downloadAndInstallUpdate(
  manifest: UpdateManifest,
  onProgress?: (ratio: number | null) => void
): Promise<'installer-opened' | 'browser-opened'> {
  if (Platform.OS !== 'android') {
    await Linking.openURL(manifest.apkUrl);
    return 'browser-opened';
  }

  const targetFile = new File(Paths.cache, 'muscle-lab-update.apk');
  if (targetFile.exists) {
    targetFile.delete();
  }

  onProgress?.(0);
  let downloaded: File;
  try {
    downloaded = await File.downloadFileAsync(manifest.apkUrl, targetFile, {
      idempotent: true,
      onProgress: ({ bytesWritten, totalBytes }) => {
        if (totalBytes > 0) {
          onProgress?.(Math.min(1, Math.max(0, bytesWritten / totalBytes)));
        } else {
          onProgress?.(null);
        }
      },
    });
  } catch (err) {
    if (targetFile.exists) {
      targetFile.delete();
    }
    throw err;
  }

  onProgress?.(1);

  await IntentLauncher.startActivityAsync('android.intent.action.VIEW', {
    data: downloaded.contentUri,
    type: APK_MIME_TYPE,
    flags: FLAG_GRANT_READ_URI_PERMISSION | FLAG_ACTIVITY_NEW_TASK,
  });

  return 'installer-opened';
}
