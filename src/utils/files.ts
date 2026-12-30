import { Platform } from 'react-native';
import { File as NativeFile, Paths } from 'expo-file-system';
import { shareAsync } from 'expo-sharing';
import { getDocumentAsync } from 'expo-document-picker';
import type { MuscleLabRepository } from '@/data/types';
import type { Backup } from '@/domain/backup';
import type { AppSettings } from '@/domain/types';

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
): Promise<boolean> {
  const mimeType = format === 'json' ? 'application/json' : 'text/csv';
  const name =
    prefix + '-' + new Date().toISOString().slice(0, 10) + '.' + format;
  if (Platform.OS === 'web') {
    // Prefer Web Share API with files so iOS Home Screen PWAs open the native Share Sheet (Save to Files / iCloud).
    if (
      typeof navigator !== 'undefined' &&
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
          return true;
        } catch (err) {
          if (err instanceof Error && err.name === 'AbortError') {
            return false;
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
    return true;
  }

  const file = new NativeFile(Paths.cache, name);
  file.create({ overwrite: true });
  file.write(content);
  await shareAsync(file.uri, { mimeType });
  return true;
}

export async function exportNativeBackup(
  repository: MuscleLabRepository
): Promise<AppSettings | null> {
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
  const saved = await saveText(JSON.stringify(snapshot), 'json');
  if (!saved) return null;
  return repository.updateSettings({ lastBackupAt: exportedAt });
}
