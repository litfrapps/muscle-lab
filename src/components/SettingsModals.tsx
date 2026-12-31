import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { CheckCircle2, Download } from 'lucide-react-native';
import { Action, SegmentedBar, Sheet, ui } from '@/components/Controls';
import {
  AnimatedDialogCard,
  AnimatedScrim,
  PressScale,
} from '@/components/Motion';
import type { UpdateManifest } from '@/domain/appUpdate';
import type { Backup } from '@/domain/backup';
import type { ImportPlan } from '@/domain/csv-import';
import { formatElapsedDuration } from '@/domain/sessions';
import type { Exercise, WeightUnit } from '@/domain/types';
import {
  colors,
  radii,
  spacing,
  touchTargets,
  typography,
} from '@/theme/tokens';

export function formatShortDate(iso: string, includeTime = false): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const datePart = d.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  if (!includeTime) return datePart;
  const timePart = d.toLocaleTimeString(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  });
  return `${datePart} · ${timePart}`;
}

export function UpdateAvailableModal({
  manifest,
  installedVersion,
  downloading,
  progress,
  error,
  onClose,
  onInstall,
}: {
  manifest: UpdateManifest | null;
  installedVersion: string;
  downloading: boolean;
  progress: number | null;
  error: string | null;
  onClose: () => void;
  onInstall: () => void;
}) {
  if (!manifest) return null;
  return (
    <Modal
      visible
      transparent
      statusBarTranslucent
      animationType="none"
      onRequestClose={() => {
        if (!downloading) onClose();
      }}
    >
      <View style={ui.dialogOverlayAnimated}>
        <AnimatedScrim
          accessibilityLabel="Dismiss update dialog"
          disabled={downloading}
          onPress={onClose}
        />
        <AnimatedDialogCard style={ui.dialog}>
          <ScrollView
            style={ui.dialogBody}
            contentContainerStyle={ui.dialogBodyContent}
            bounces={false}
          >
            <Text style={ui.title}>Update available</Text>
            <Text style={styles.updateVersionLine}>
              v{installedVersion} → v{manifest.version} (build{' '}
              {manifest.versionCode})
            </Text>
            {manifest.notes ? (
              <Text style={ui.confirmationCopy}>{manifest.notes}</Text>
            ) : (
              <Text style={ui.confirmationCopy}>
                A newer Muscle Lab APK is ready to download and install from
                GitHub Releases.
              </Text>
            )}
            {downloading ? (
              <View style={styles.updateProgressWrap}>
                <View style={styles.updateProgressTrack}>
                  <View
                    style={[
                      styles.updateProgressFill,
                      { width: `${Math.round((progress ?? 0) * 100)}%` },
                    ]}
                  />
                </View>
                <Text style={styles.rowSub}>
                  {progress !== null
                    ? `Downloading APK… ${Math.round(progress * 100)}%`
                    : 'Downloading APK…'}
                </Text>
              </View>
            ) : null}
            {error ? (
              <Text accessibilityRole="alert" style={ui.error}>
                {error}
              </Text>
            ) : null}
          </ScrollView>
          <View style={ui.confirmationActions}>
            <PressScale
              accessibilityRole="button"
              accessibilityLabel="Later"
              disabled={downloading}
              onPress={onClose}
              style={({ pressed }) => [
                ui.confirmationButton,
                ui.cancel,
                pressed && !downloading && ui.cancelPressed,
                downloading && ui.disabled,
              ]}
            >
              <Text style={ui.label}>Later</Text>
            </PressScale>
            <PressScale
              accessibilityRole="button"
              accessibilityLabel="Download and install update"
              disabled={downloading}
              onPress={onInstall}
              style={({ pressed }) => [
                ui.confirmationButton,
                styles.updateCta,
                pressed && !downloading && styles.updateCtaPressed,
                downloading && ui.disabled,
              ]}
            >
              <Text style={styles.updateCtaLabel}>
                {downloading ? 'Downloading…' : 'Download & Install'}
              </Text>
            </PressScale>
          </View>
        </AnimatedDialogCard>
      </View>
    </Modal>
  );
}

export function RestoreBackupModal({
  backup,
  busy,
  preRestoreExportState,
  currentTotalSessions,
  routineCount,
  measurementCount,
  onClose,
  onExportCurrent,
  onConfirmReplace,
}: {
  backup: Backup | null;
  busy: boolean;
  preRestoreExportState: 'none' | 'confirmed' | 'unconfirmed';
  currentTotalSessions: number;
  routineCount: number | null;
  measurementCount: number;
  onClose: () => void;
  onExportCurrent: () => void;
  onConfirmReplace: () => void;
}) {
  if (!backup) return null;
  return (
    <Modal
      visible
      transparent
      statusBarTranslucent
      animationType="none"
      onRequestClose={() => {
        if (!busy) onClose();
      }}
    >
      <View style={ui.dialogOverlayAnimated}>
        <AnimatedScrim
          accessibilityLabel="Dismiss restore confirmation"
          disabled={busy}
          onPress={onClose}
        />
        <AnimatedDialogCard style={ui.dialog}>
          <ScrollView
            style={ui.dialogBody}
            contentContainerStyle={ui.dialogBodyContent}
            bounces={false}
          >
            <Text style={ui.title}>Replace all data?</Text>
            <Text style={ui.confirmationCopy}>
              This permanently replaces all device data, including any Active
              Session, and cancels your Rest Timer.
            </Text>
            <Text style={styles.backupDateMeta}>
              Backup exported {formatShortDate(backup.exportedAt, true)}
            </Text>
            <View style={styles.compareTable}>
              <View style={styles.compareRow}>
                <Text style={styles.compareHeader}>DATA</Text>
                <Text style={styles.compareHeaderNum}>CURRENT</Text>
                <Text style={styles.compareHeaderNum}>BACKUP</Text>
              </View>
              <View style={[styles.compareRow, styles.hairlineTop]}>
                <Text style={styles.compareMetric}>Sessions</Text>
                <Text style={styles.compareNum}>{currentTotalSessions}</Text>
                <Text style={styles.compareNum}>{backup.sessions.length}</Text>
              </View>
              <View style={[styles.compareRow, styles.hairlineTop]}>
                <Text style={styles.compareMetric}>Routines</Text>
                <Text style={styles.compareNum}>
                  {routineCount === null ? '—' : routineCount}
                </Text>
                <Text style={styles.compareNum}>{backup.routines.length}</Text>
              </View>
              <View style={[styles.compareRow, styles.hairlineTop]}>
                <Text style={styles.compareMetric}>Check-ins</Text>
                <Text style={styles.compareNum}>{measurementCount}</Text>
                <Text style={styles.compareNum}>
                  {backup.bodyMeasurements.length}
                </Text>
              </View>
            </View>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                preRestoreExportState === 'confirmed'
                  ? 'Current backup saved. Tap to export again.'
                  : preRestoreExportState === 'unconfirmed'
                    ? 'Export started. Verify file before replacing data. Tap to export again.'
                    : 'Export current device backup before replacing'
              }
              disabled={busy}
              onPress={onExportCurrent}
              style={({ pressed }) => [
                styles.backupFirstButton,
                pressed && !busy && ui.cancelPressed,
                busy && ui.disabled,
              ]}
            >
              <Download color={colors.inkPrimary} size={15} strokeWidth={2} />
              <Text style={styles.backupFirstLabel}>
                {preRestoreExportState === 'confirmed'
                  ? 'Current backup saved'
                  : preRestoreExportState === 'unconfirmed'
                    ? 'Export started · Verify file before replacing'
                    : 'Export current data first'}
              </Text>
            </Pressable>
          </ScrollView>
          <View style={ui.confirmationActions}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Cancel restore"
              disabled={busy}
              onPress={onClose}
              style={({ pressed }) => [
                ui.confirmationButton,
                ui.cancel,
                pressed && !busy && ui.cancelPressed,
                busy && ui.disabled,
              ]}
            >
              <Text style={ui.label}>Cancel</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Confirm replace all data"
              disabled={busy}
              onPress={onConfirmReplace}
              style={({ pressed }) => [
                ui.confirmationButton,
                ui.cancel,
                pressed && !busy && ui.cancelPressed,
                busy && ui.disabled,
              ]}
            >
              <Text style={styles.dangerActionLabel}>
                {busy ? 'Replacing…' : 'Replace all data'}
              </Text>
            </Pressable>
          </View>
        </AnimatedDialogCard>
      </View>
    </Modal>
  );
}

export function RestOverridesSheet({
  visible,
  busy,
  defaultSeconds,
  overrides,
  onClose,
  onClearOne,
  onClearAll,
}: {
  visible: boolean;
  busy: boolean;
  defaultSeconds: number;
  overrides: readonly { exerciseId: string; name: string; seconds: number }[];
  onClose: () => void;
  onClearOne: (exerciseId: string) => void;
  onClearAll: () => void;
}) {
  if (!visible) return null;
  return (
    <Sheet title="Exercise Rest Times" close={onClose}>
      <Text style={ui.meta}>
        Remembered timers override your global{' '}
        {formatElapsedDuration(defaultSeconds)} default for these exercises.
      </Text>
      {overrides.length === 0 ? (
        <Text style={styles.rowSub}>
          All exercises currently use the global default.
        </Text>
      ) : (
        <>
          <View style={styles.sheetList}>
            {overrides.map((item, i) => (
              <View
                key={item.exerciseId}
                style={[styles.sheetItemRow, i > 0 && styles.hairlineTop]}
              >
                <View style={styles.sheetItemInfo}>
                  <Text style={styles.rowTitle} numberOfLines={1}>
                    {item.name}
                  </Text>
                  <Text style={styles.rowSub}>
                    {formatElapsedDuration(item.seconds)}
                  </Text>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Reset rest timer for ${item.name} to default`}
                  disabled={busy}
                  hitSlop={{ top: 6, bottom: 6 }}
                  onPress={() => onClearOne(item.exerciseId)}
                  style={({ pressed }) => [
                    styles.smallButton,
                    pressed && !busy && styles.smallButtonPressed,
                    busy && styles.disabled,
                  ]}
                >
                  <Text style={styles.smallButtonLabel}>Reset</Text>
                </Pressable>
              </View>
            ))}
          </View>
          <Action
            label={`Reset all to ${formatElapsedDuration(defaultSeconds)}`}
            disabled={busy}
            onPress={onClearAll}
          />
        </>
      )}
    </Sheet>
  );
}

export function DeletedExercisesSheet({
  visible,
  busy,
  metaError,
  deletedBuiltins,
  archivedCustoms,
  onClose,
  onRetry,
  onRestoreBuiltin,
  onRestoreCustom,
}: {
  visible: boolean;
  busy: boolean;
  metaError: string | null;
  deletedBuiltins: readonly Exercise[];
  archivedCustoms: readonly Exercise[];
  onClose: () => void;
  onRetry: () => void;
  onRestoreBuiltin: (id: string) => void;
  onRestoreCustom: (id: string) => void;
}) {
  if (!visible) return null;
  const count = deletedBuiltins.length + archivedCustoms.length;
  return (
    <Sheet title="Deleted Exercises" close={onClose}>
      {metaError ? (
        <>
          <Text accessibilityRole="alert" style={ui.error}>
            {metaError}
          </Text>
          <Action label="Retry" disabled={busy} onPress={onRetry} />
        </>
      ) : count === 0 ? (
        <Text style={ui.meta}>
          No hidden built-in exercises or archived custom exercises.
        </Text>
      ) : (
        <View style={styles.sheetList}>
          {deletedBuiltins.map((ex, i) => (
            <View
              key={ex.id}
              style={[styles.sheetItemRow, i > 0 && styles.hairlineTop]}
            >
              <View style={styles.sheetItemInfo}>
                <Text style={styles.rowTitle} numberOfLines={1}>
                  {ex.name}
                </Text>
                <Text style={styles.rowSub}>{ex.primaryMuscle} · Built-in</Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Restore ${ex.name}`}
                disabled={busy}
                hitSlop={{ top: 6, bottom: 6 }}
                onPress={() => onRestoreBuiltin(ex.id)}
                style={({ pressed }) => [
                  styles.smallButton,
                  pressed && !busy && styles.smallButtonPressed,
                  busy && styles.disabled,
                ]}
              >
                <Text style={styles.smallButtonLabel}>Restore</Text>
              </Pressable>
            </View>
          ))}
          {archivedCustoms.map((ex, i) => (
            <View
              key={ex.id}
              style={[
                styles.sheetItemRow,
                (i > 0 || deletedBuiltins.length > 0) && styles.hairlineTop,
              ]}
            >
              <View style={styles.sheetItemInfo}>
                <Text style={styles.rowTitle} numberOfLines={1}>
                  {ex.name}
                </Text>
                <Text style={styles.rowSub}>{ex.primaryMuscle} · Custom</Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Restore ${ex.name}`}
                disabled={busy}
                hitSlop={{ top: 6, bottom: 6 }}
                onPress={() => onRestoreCustom(ex.id)}
                style={({ pressed }) => [
                  styles.smallButton,
                  pressed && !busy && styles.smallButtonPressed,
                  busy && styles.disabled,
                ]}
              >
                <Text style={styles.smallButtonLabel}>Restore</Text>
              </Pressable>
            </View>
          ))}
        </View>
      )}
    </Sheet>
  );
}

const CSV_UNIT_OPTIONS: readonly { value: WeightUnit; label: string }[] = [
  { value: 'kg', label: 'KG' },
  { value: 'lbs', label: 'LBS' },
];

export function CsvImportSheets({
  preview,
  added,
  message,
  busy,
  onChangeUnit,
  onClosePreview,
  onCommitImport,
  onCloseAdded,
}: {
  preview: { text: string; plan: ImportPlan; defaultUnit: WeightUnit } | null;
  added: readonly Exercise[];
  message: string;
  busy: boolean;
  onChangeUnit: (unit: WeightUnit) => void;
  onClosePreview: () => void;
  onCommitImport: () => void;
  onCloseAdded: () => void;
}) {
  const plan = preview?.plan;
  const planSetCount = plan
    ? plan.sessions.reduce(
        (total, s) => total + s.entries.reduce((n, e) => n + e.sets.length, 0),
        0
      )
    : 0;

  return (
    <>
      {preview && plan ? (
        <Sheet title="Review CSV Import" close={onClosePreview}>
          <View style={styles.importGrid}>
            <View style={styles.importStatTile}>
              <Text style={styles.importStatValue}>{plan.sessions.length}</Text>
              <Text style={styles.importStatLabel}>New sessions</Text>
            </View>
            <View style={styles.importStatTile}>
              <Text style={styles.importStatValue}>{planSetCount}</Text>
              <Text style={styles.importStatLabel}>Total sets</Text>
            </View>
            <View style={styles.importStatTile}>
              <Text style={styles.importStatValue}>
                {plan.customExercises.length}
              </Text>
              <Text style={styles.importStatLabel}>Custom exercises</Text>
            </View>
            <View style={styles.importStatTile}>
              <Text style={styles.importStatValue}>{plan.duplicates}</Text>
              <Text style={styles.importStatLabel}>Duplicates skipped</Text>
            </View>
          </View>

          {plan.unitAssumed ? (
            <View style={styles.unitAssumedBox}>
              <Text style={styles.rowTitle}>CSV weight unit not specified</Text>
              <Text style={ui.meta}>
                This file has a plain Weight column with no unit label. Confirm
                the unit used when these workouts were logged:
              </Text>
              <SegmentedBar
                compact
                disabled={busy}
                value={preview.defaultUnit}
                onChange={onChangeUnit}
                options={CSV_UNIT_OPTIONS}
              />
            </View>
          ) : null}

          {plan.duplicates > 0 ? (
            <Text style={ui.meta}>
              {plan.duplicates}{' '}
              {plan.duplicates === 1 ? 'duplicate' : 'duplicates'} will be
              skipped automatically.
            </Text>
          ) : null}

          {plan.customExercises.length > 0 ? (
            <View style={styles.importList}>
              <Text style={styles.importLabel}>NEW CUSTOM EXERCISES</Text>
              {plan.customExercises.map((e, i) => (
                <View
                  key={e.id}
                  style={[styles.importListRow, i > 0 && styles.hairlineTop]}
                >
                  <Text style={styles.rowTitle}>{e.name}</Text>
                  <Text style={styles.rowSub}>{e.primaryMuscle}</Text>
                </View>
              ))}
            </View>
          ) : null}

          <Action
            label="Import history"
            disabled={busy}
            primary
            onPress={onCommitImport}
          />
        </Sheet>
      ) : null}

      {added.length > 0 ? (
        <Sheet title="Import complete" close={onCloseAdded}>
          <View style={styles.importCompleteBanner}>
            <CheckCircle2
              color={colors.completeGreen}
              size={16}
              strokeWidth={2}
            />
            <Text style={ui.body}>{message}</Text>
          </View>
          <View style={styles.importList}>
            <Text style={styles.importLabel}>
              NEW CUSTOM EXERCISES · {added.length}
            </Text>
            <Text style={ui.meta}>
              Review muscle groups or rename anytime with the pencil in
              Exercises.
            </Text>
            {added.map((e, i) => (
              <View
                key={e.id}
                style={[styles.importListRow, i > 0 && styles.hairlineTop]}
              >
                <Text style={styles.rowTitle}>{e.name}</Text>
                <Text style={styles.rowSub}>
                  {e.primaryMuscle}
                  {e.archivedAt ? ' · Archived' : ''}
                </Text>
              </View>
            ))}
          </View>
        </Sheet>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  hairlineTop: {
    borderTopWidth: 1,
    borderTopColor: colors.borderSubtle,
  },
  rowTitle: {
    ...typography.bodyStrong,
    fontSize: 14,
    lineHeight: 19,
    color: colors.inkPrimary,
  },
  rowSub: {
    ...typography.meta,
    color: colors.inkMuted,
    fontVariant: ['tabular-nums'],
  },
  dangerActionLabel: {
    ...typography.bodyStrong,
    color: colors.danger,
    textAlign: 'center',
  },
  smallButton: {
    minHeight: 32,
    paddingHorizontal: spacing.sm + 2,
    borderRadius: radii.badge + 2,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  smallButtonPressed: {
    backgroundColor: colors.surfaceInteractive,
  },
  smallButtonLabel: {
    ...typography.micro,
    color: colors.inkPrimary,
  },
  updateVersionLine: {
    ...typography.bodyStrong,
    color: colors.inkPrimary,
    fontVariant: ['tabular-nums'],
  },
  updateProgressWrap: {
    gap: spacing.xs,
    marginTop: spacing.xs,
  },
  updateProgressTrack: {
    height: 6,
    borderRadius: radii.bar,
    backgroundColor: colors.surfaceRecessed,
    overflow: 'hidden',
  },
  updateProgressFill: {
    height: '100%',
    backgroundColor: colors.crimsonPrimary,
  },
  updateCta: {
    backgroundColor: colors.crimsonPrimary,
  },
  updateCtaPressed: {
    backgroundColor: colors.crimsonPressed,
  },
  updateCtaLabel: {
    ...typography.bodyStrong,
    color: colors.obsidianGround,
    textAlign: 'center',
  },
  backupDateMeta: {
    ...typography.meta,
    color: colors.inkSecondary,
    fontVariant: ['tabular-nums'],
  },
  compareTable: {
    backgroundColor: colors.surfaceRecessed,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    borderRadius: radii.control,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  compareRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 7,
  },
  compareHeader: {
    ...typography.micro,
    fontSize: 10,
    color: colors.inkMuted,
    flex: 1,
  },
  compareHeaderNum: {
    ...typography.micro,
    fontSize: 10,
    color: colors.inkMuted,
    width: 66,
    textAlign: 'right',
  },
  compareMetric: {
    ...typography.body,
    fontSize: 13,
    color: colors.inkPrimary,
    flex: 1,
  },
  compareNum: {
    ...typography.bodyStrong,
    fontSize: 13,
    color: colors.inkPrimary,
    fontVariant: ['tabular-nums'],
    width: 66,
    textAlign: 'right',
  },
  backupFirstButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    minHeight: touchTargets.minimum,
    borderRadius: radii.control,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    paddingHorizontal: spacing.md,
  },
  backupFirstLabel: {
    ...typography.bodyStrong,
    fontSize: 13,
    color: colors.inkPrimary,
  },
  sheetList: {
    backgroundColor: colors.surfaceCard,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    borderRadius: radii.control,
    paddingHorizontal: spacing.md,
  },
  sheetItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    minHeight: 52,
    paddingVertical: spacing.sm,
  },
  sheetItemInfo: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  importGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  unitAssumedBox: {
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radii.control,
    padding: spacing.md,
    gap: spacing.sm,
  },
  importStatTile: {
    flexGrow: 1,
    flexBasis: 120,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    borderRadius: radii.control,
    padding: spacing.md,
    gap: 2,
  },
  importStatValue: {
    ...typography.metricLarge,
    color: colors.inkPrimary,
  },
  importStatLabel: {
    ...typography.meta,
    color: colors.inkSecondary,
  },
  importCompleteBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  importList: {
    gap: spacing.sm,
  },
  importListRow: {
    paddingTop: spacing.sm,
    gap: 2,
  },
  importLabel: {
    ...typography.micro,
    fontSize: 10,
    lineHeight: 13,
    color: colors.inkSecondary,
    fontVariant: ['tabular-nums'],
  },
  disabled: {
    opacity: 0.45,
  },
});
