import type { MuscleLabRepository } from '../data/types.ts';
import type { Backup } from './backup.ts';
import type { AppSettings } from './types.ts';

export type SaveDestination =
  | 'downloads'
  | 'folder'
  | 'share'
  | 'download'
  | 'share-sheet';

export type ConfirmedSaveTextResult = {
  saved: true;
  confirmed: true;
  filename: string | null;
  destination: SaveDestination;
};

export type UnconfirmedSaveTextResult = {
  saved: true;
  confirmed: false;
  filename: string | null;
  destination: SaveDestination;
};

export type SavedTextResult =
  | ConfirmedSaveTextResult
  | UnconfirmedSaveTextResult;

export type SaveTextResult = { saved: false } | SavedTextResult;

export type NativeBackupExportOutcome =
  | {
      status: 'confirmed';
      exportedAt: string;
      settings: AppSettings;
      result: ConfirmedSaveTextResult;
    }
  | {
      status: 'unconfirmed';
      exportedAt: string;
      result: UnconfirmedSaveTextResult;
    };

export function formatSaveSuccessMessage(result: SavedTextResult): string {
  switch (result.destination) {
    case 'downloads':
      return result.filename
        ? `Saved ${result.filename} to Downloads.`
        : 'Saved export to Downloads.';
    case 'folder':
      return result.filename
        ? `Saved ${result.filename}.`
        : 'Saved export to selected folder.';
    case 'download':
      return result.filename
        ? `Download started for ${result.filename}.`
        : 'Download started.';
    case 'share':
      return result.filename
        ? `Exported ${result.filename}.`
        : 'Exported file.';
    case 'share-sheet':
      return result.filename
        ? `Share sheet opened for ${result.filename}.`
        : 'Share sheet opened.';
  }
}

export async function exportNativeBackupWithSaver(
  repository: Pick<MuscleLabRepository, 'exportBackup' | 'updateSettings'>,
  saveFile: (
    content: string,
    format: 'csv' | 'json',
    prefix?: string
  ) => Promise<SaveTextResult>,
  exportedAt = new Date().toISOString()
): Promise<NativeBackupExportOutcome | null> {
  const rawSnapshot = await repository.exportBackup();
  const snapshot: Backup = {
    ...rawSnapshot,
    exportedAt,
    settings: {
      ...rawSnapshot.settings,
      lastBackupAt: exportedAt,
    },
  };
  const result = await saveFile(JSON.stringify(snapshot), 'json');
  if (!result.saved) return null;
  if (!result.confirmed) {
    return {
      status: 'unconfirmed',
      exportedAt,
      result,
    };
  }
  const settings = await repository.updateSettings({
    lastBackupAt: exportedAt,
  });
  return {
    status: 'confirmed',
    exportedAt,
    settings,
    result,
  };
}

export async function confirmNativeBackupExport(
  repository: Pick<MuscleLabRepository, 'updateSettings'>,
  exportedAt: string
): Promise<AppSettings> {
  return repository.updateSettings({ lastBackupAt: exportedAt });
}
