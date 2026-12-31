import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo';
import { Directory, File as NativeFile, Paths } from 'expo-file-system';
import { shareAsync } from 'expo-sharing';
import { getDocumentAsync } from 'expo-document-picker';
import type { MuscleLabRepository } from '@/data/types';
import type { Backup } from '@/domain/backup';
import type { AppSettings } from '@/domain/types';
import { isAppleTouchBrowser } from '@/domain/web-safeguards';

type DownloadSaverNativeModule = {
  saveToDownloads(
    filename: string,
    content: string,
    mimeType: string
  ): Promise<string | null>;
};

const downloadSaver =
  Platform.OS === 'android'
    ? requireOptionalNativeModule<DownloadSaverNativeModule>(
        'MuscleLabDownloadSaver'
      )
    : null;

export type SaveTextResult =
  | { saved: false }
  | {
      saved: true;
      filename: string;
      destination: 'downloads' | 'folder' | 'download' | 'share' | 'share-sheet';
    };

export function formatSaveSuccessMessage(
  result: Extract<SaveTextResult, { saved: true }>
): string {
  switch (result.destination) {
    case 'downloads':
      return `Saved ${result.filename} to Downloads.`;
    case 'folder':
      return `Saved ${result.filename}.`;
    case 'download':
      return `Download started for ${result.filename}.`;
    case 'share':
      return `Exported ${result.filename}.`;
    case 'share-sheet':
      return `Share sheet opened for ${result.filename}.`;
  }
}

function isPickerCancelledError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const code = 'code' in err ? String((err as { code?: unknown }).code) : '';
  const message =
    'message' in err ? String((err as { message?: unknown }).message) : '';
  return /cancel/i.test(code) || /cancel(l)?ed/i.test(message);
}

export async function pickText() {
  const result = await getDocumentAsync({
    copyToCacheDirectory: true,
    base64: false,
  });
  if (result.canceled) return;
  const asset = result.assets[0];
  if (asset.file) {
    try {
      return await asset.file.text();
    } finally {
      URL.revokeObjectURL(asset.uri);
    }
  }
  return new NativeFile(asset.uri).text();
}

export async function saveText(
  content: string,
  format: 'csv' | 'json',
  prefix = 'muscle-lab'
): Promise<SaveTextResult> {
  const mimeType = format === 'json' ? 'application/json' : 'text/csv';
  const name =
    prefix + '-' + new Date().toISOString().slice(0, 10) + '.' + format;

  if (Platform.OS === 'web') {
    // Only use Web Share API on iOS/iPadOS where <a download> is unreliable in Home Screen PWAs.
    // Android and desktop browsers trigger a direct file download instead of opening a share sheet.
    if (
      typeof navigator !== 'undefined' &&
      isAppleTouchBrowser({
        userAgent: navigator.userAgent || '',
        maxTouchPoints: navigator.maxTouchPoints || 0,
      }) &&
      typeof navigator.share === 'function' &&
      typeof navigator.canShare === 'function' &&
      typeof globalThis.File === 'function'
    ) {
      const shareFile = new globalThis.File([content], name, {
        type: mimeType,
      });
      if (navigator.canShare({ files: [shareFile] })) {
        try {
          await navigator.share({ files: [shareFile], title: name });
          return { saved: true, filename: name, destination: 'share' };
        } catch (err) {
          if (err instanceof Error && err.name === 'AbortError') {
            return { saved: false };
          }
          // Fall through to standard browser download if share fails for non-cancel reasons.
        }
      }
    }

    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([content], { type: mimeType }));
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    return { saved: true, filename: name, destination: 'download' };
  }

  if (Platform.OS === 'android') {
    if (downloadSaver) {
      const savedName = await downloadSaver.saveToDownloads(
        name,
        content,
        mimeType
      );
      if (savedName) {
        return {
          saved: true,
          filename: savedName,
          destination: 'downloads',
        };
      }
    }

    // Fallback for Android 9 (API < 29) or Expo Go without the local native module:
    // save directly to a user-selected folder via Storage Access Framework.
    let directory: Directory;
    try {
      directory = await Directory.pickDirectoryAsync();
    } catch (err) {
      if (isPickerCancelledError(err)) {
        return { saved: false };
      }
      throw err;
    }

    const target = directory.createFile(name, mimeType);
    try {
      await target.write(content);
    } catch (err) {
      try {
        target.delete();
      } catch {
        // Ignore cleanup failure and rethrow the original write error.
      }
      throw err;
    }
    return {
      saved: true,
      filename: target.name || name,
      destination: 'folder',
    };
  }

  const file = new NativeFile(Paths.cache, name);
  file.create({ overwrite: true });
  await file.write(content);
  await shareAsync(file.uri, { mimeType });
  return { saved: true, filename: name, destination: 'share-sheet' };
}

export async function exportNativeBackup(
  repository: MuscleLabRepository
): Promise<{
  settings: AppSettings;
  result: Extract<SaveTextResult, { saved: true }>;
} | null> {
  const rawSnapshot = await repository.exportBackup();
  const exportedAt = new Date().toISOString();
  const snapshot: Backup = {
    ...rawSnapshot,
    exportedAt,
    settings: {
      ...rawSnapshot.settings,
      lastBackupAt: exportedAt,
    },
  };
  const result = await saveText(JSON.stringify(snapshot), 'json');
  if (!result.saved) return null;
  const settings = await repository.updateSettings({
    lastBackupAt: exportedAt,
  });
  return { settings, result };
}
