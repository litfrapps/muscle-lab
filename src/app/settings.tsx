import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  ActivityIndicator,
  AppState,
  Keyboard,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  ToastAndroid,
  View,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import {
  ArchiveRestore,
  Bell,
  BellOff,
  CheckCircle2,
  ChevronRight,
  Download,
  FileSpreadsheet,
  FileUp,
  FlaskConical,
  LogOut,
  Minus,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Ruler,
  Scale,
  ShieldCheck,
  Smartphone,
  Timer,
  Trash2,
  Vibrate,
  Volume2,
  X,
} from 'lucide-react-native';
import {
  AlertDialog,
  ConfirmDialog,
  SegmentedBar,
  ui,
} from '@/components/Controls';
import { ScreenShell, SectionRail } from '@/components/ScreenShell';
import {
  CsvImportSheets,
  DeletedExercisesSheet,
  RestOverridesSheet,
  RestoreBackupModal,
  UpdateAvailableModal,
  formatShortDate,
} from '@/components/SettingsModals';
import { useActiveSession } from '@/data/ActiveSessionProvider';
import { useRepository } from '@/data/RepositoryProvider';
import type { UpdateManifest } from '@/domain/appUpdate';
import {
  csvExport,
  measurementsCsvExport,
  validateBackup,
  type Backup,
} from '@/domain/backup';
import type { ImportPlan } from '@/domain/csv-import';
import { BUILTIN_EXERCISES } from '@/domain/exercises';
import { formatElapsedDuration } from '@/domain/sessions';
import type {
  AppSettings,
  AutoStartRestMode,
  Exercise,
  MeasurementUnit,
  WeightUnit,
} from '@/domain/types';
import { MOTION_EASING } from '@/theme/motion';
import {
  colors,
  radii,
  spacing,
  touchTargets,
  typography,
} from '@/theme/tokens';
import {
  checkForUpdate,
  downloadAndInstallUpdate,
  getInstalledVersion,
} from '@/utils/appUpdate';
import {
  confirmNativeBackupExport,
  exportNativeBackup,
  formatSaveSuccessMessage,
  pickText,
  saveText,
  type NativeBackupExportOutcome,
  type SaveTextResult,
} from '@/utils/files';
import {
  triggerLightHaptic,
  triggerWarningHaptic,
} from '@/utils/haptics';
import {
  getRestNotificationStatus,
  openNotificationSettings,
  sendTestRestAlert,
  type RestNotificationStatus,
} from '@/utils/restAlert';

const REST_PRESETS = [60, 90, 120, 180] as const;
const MIN_REST_SECONDS = 15;
const MAX_REST_SECONDS = 3600;

const UNIT_OPTIONS: readonly { value: WeightUnit; label: string }[] = [
  { value: 'kg', label: 'KG' },
  { value: 'lbs', label: 'LBS' },
];

const MEASUREMENT_UNIT_OPTIONS: readonly {
  value: MeasurementUnit;
  label: string;
}[] = [
    { value: 'cm', label: 'CM' },
    { value: 'in', label: 'IN' },
  ];

const AUTO_REST_OPTIONS: readonly {
  value: AutoStartRestMode;
  label: string;
}[] = [
    { value: 'all', label: 'All sets' },
    { value: 'working_only', label: 'Skip warmups' },
    { value: 'manual', label: 'Manual' },
  ];

type SetDeleteMode = 'swipe' | 'button';

const SET_DELETE_OPTIONS: readonly { value: SetDeleteMode; label: string }[] = [
  { value: 'swipe', label: 'Swipe' },
  { value: 'button', label: 'Button' },
];

const BUILTIN_BY_ID = new Map(BUILTIN_EXERCISES.map((e) => [e.id, e]));
const INSTALLED_VERSION = getInstalledVersion();
const IS_ANDROID = Platform.OS === 'android';

function SettingSwitch({
  value,
  disabled,
  accessibilityLabel,
  onToggle,
}: {
  value: boolean;
  disabled?: boolean;
  accessibilityLabel: string;
  onToggle: () => void;
}) {
  const reduced = useReducedMotion();
  const progress = useSharedValue(value ? 1 : 0);

  useEffect(() => {
    const target = value ? 1 : 0;
    if (reduced) {
      progress.set(target);
      return;
    }
    progress.set(
      withTiming(target, {
        duration: 160,
        easing: MOTION_EASING.easeOut,
      })
    );
  }, [value, reduced, progress]);

  const thumbStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: 2 + progress.get() * 18 }],
  }));

  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ checked: value, disabled: Boolean(disabled) }}
      disabled={disabled}
      hitSlop={{ top: 4, bottom: 4 }}
      onPress={onToggle}
      style={({ pressed }) => [
        styles.switchTouch,
        pressed && !disabled && styles.pressedOpacity,
        disabled && styles.disabled,
      ]}
    >
      <View
        style={[
          styles.switchTrack,
          value ? styles.switchTrackOn : styles.switchTrackOff,
        ]}
      >
        <Animated.View
          style={[
            styles.switchThumb,
            value ? styles.switchThumbOn : styles.switchThumbOff,
            thumbStyle,
          ]}
        />
      </View>
    </Pressable>
  );
}

function PreferenceRow({
  icon,
  title,
  control,
  divided = true,
}: {
  icon: ReactNode;
  title: string;
  control: ReactNode;
  divided?: boolean;
}) {
  return (
    <View style={[styles.prefRow, divided && styles.hairlineTop]}>
      <View style={styles.prefLabelGroup}>
        {icon}
        <Text style={styles.rowTitle} numberOfLines={1}>
          {title}
        </Text>
      </View>
      <View style={styles.prefControl}>{control}</View>
    </View>
  );
}

function ActionRow({
  icon,
  title,
  description,
  danger = false,
  disabled = false,
  divided = true,
  onPress,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  danger?: boolean;
  disabled?: boolean;
  divided?: boolean;
  onPress: () => void;
}) {
  return (
    <View style={divided && styles.hairlineTop}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${title}. ${description}`}
        disabled={disabled}
        onPress={onPress}
        style={({ pressed }) => [
          styles.actionRow,
          pressed && !disabled && styles.actionRowPressed,
          disabled && styles.disabled,
        ]}
      >
        <View style={styles.actionIcon}>{icon}</View>
        <View style={styles.actionText}>
          <Text style={[styles.rowTitle, danger && styles.dangerText]}>
            {title}
          </Text>
          <Text style={styles.rowSub} numberOfLines={1}>
            {description}
          </Text>
        </View>
        <ChevronRight
          color={danger ? colors.danger : colors.inkMuted}
          size={16}
          strokeWidth={2}
        />
      </Pressable>
    </View>
  );
}

export default function SettingsScreen() {
  const router = useRouter();
  const { repository, ready } = useRepository();
  const {
    activeSession,
    settings,
    rest,
    isSimulated,
    loadSimulatedData,
    exitSimulatedData,
    invalidateAfterRestore,
    updateLocalSettings,
    refreshActiveSession,
    completedSessions,
    bodyMeasurements,
  } = useActiveSession();
  const [message, report] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmExitSim, setConfirmExitSim] = useState(false);
  const [backup, restore] = useState<Backup | null>(null);
  const [preRestoreExportState, setPreRestoreExportState] = useState<
    'none' | 'confirmed' | 'unconfirmed'
  >('none');
  const [pendingBackupConfirm, setPendingBackupConfirm] = useState<Extract<
    NativeBackupExportOutcome,
    { status: 'unconfirmed' }
  > | null>(null);
  const [added, setAdded] = useState<Exercise[]>([]);
  const [preview, show] = useState<{
    text: string;
    plan: ImportPlan;
    defaultUnit: WeightUnit;
  } | null>(null);
  const [restSheetOpen, setRestSheetOpen] = useState(false);
  const [deletedSheetOpen, setDeletedSheetOpen] = useState(false);
  const [customExercises, setCustomExercises] = useState<Exercise[]>([]);
  const [deletedBuiltinIds, setDeletedBuiltinIds] = useState<string[]>([]);
  const [routineCount, setRoutineCount] = useState<number | null>(null);
  const [metaError, setMetaError] = useState<string | null>(null);
  const [notifStatus, setNotifStatus] =
    useState<RestNotificationStatus>('unavailable');
  const [testingAlert, setTestingAlert] = useState(false);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [upToDateVersion, setUpToDateVersion] = useState<string | null>(null);
  const [updateManifest, setUpdateManifest] = useState<UpdateManifest | null>(
    null
  );
  const [downloadingUpdate, setDownloadingUpdate] = useState(false);
  const [downloadProgress, setDownloadProgress] = useState<number | null>(null);
  const [updateError, setUpdateError] = useState<string | null>(null);
  const settingsRef = useRef(settings);
  useLayoutEffect(() => {
    settingsRef.current = settings;
  }, [settings]);
  const settingsWriteQueueRef = useRef(Promise.resolve());
  const settingsWriteIdRef = useRef(0);
  const unitWriteIdRef = useRef(0);

  const loadAuxiliaryMeta = useCallback(async () => {
    if (!ready) return;
    try {
      const [custom, deletedIds, routines] = await Promise.all([
        repository.listCustomExercises({ includeArchived: true }),
        repository.listDeletedBuiltinExerciseIds(),
        repository.listRoutines(),
      ]);
      setCustomExercises(custom);
      setDeletedBuiltinIds(deletedIds);
      setRoutineCount(routines.length);
      setMetaError(null);
    } catch (e) {
      setMetaError(
        e instanceof Error ? e.message : 'Unable to load exercise & routine info.'
      );
    }
  }, [ready, repository]);

  useFocusEffect(
    useCallback(() => {
      void loadAuxiliaryMeta();
    }, [loadAuxiliaryMeta])
  );

  const { soundEnabled, hapticsEnabled } = settings;
  useFocusEffect(
    useCallback(() => {
      if (!IS_ANDROID) return;
      let active = true;
      void getRestNotificationStatus({
        ...settingsRef.current,
        soundEnabled,
        hapticsEnabled,
      }).then((status) => {
        if (active) setNotifStatus(status);
      });
      return () => {
        active = false;
      };
    }, [hapticsEnabled, soundEnabled])
  );

  useEffect(() => {
    if (!IS_ANDROID) return;
    let active = true;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void getRestNotificationStatus({
          ...settingsRef.current,
          soundEnabled,
          hapticsEnabled,
        }).then((status) => {
          if (active) setNotifStatus(status);
        });
      }
    });
    return () => {
      active = false;
      sub.remove();
    };
  }, [hapticsEnabled, soundEnabled]);

  async function handleCheckForUpdate() {
    if (checkingUpdate || downloadingUpdate) return;
    setCheckingUpdate(true);
    setUpToDateVersion(null);
    setUpdateError(null);
    try {
      const result = await checkForUpdate();
      if (result.status === 'available') {
        setUpdateManifest(result.manifest);
      } else if (result.status === 'up-to-date') {
        setUpToDateVersion(result.manifest.version);
      } else {
        triggerWarningHaptic(settings.hapticsEnabled);
        setErrorMessage(result.message);
      }
    } finally {
      setCheckingUpdate(false);
    }
  }

  async function handleInstallUpdate() {
    if (!updateManifest || downloadingUpdate) return;
    setDownloadingUpdate(true);
    setDownloadProgress(0);
    setUpdateError(null);
    try {
      await downloadAndInstallUpdate(updateManifest, (ratio) => {
        setDownloadProgress(ratio);
      });
      setUpdateManifest(null);
    } catch (e) {
      triggerWarningHaptic(settings.hapticsEnabled);
      setUpdateError(
        e instanceof Error
          ? e.message
          : 'Could not download or launch the installer.'
      );
    } finally {
      setDownloadingUpdate(false);
      setDownloadProgress(null);
    }
  }

  async function run(action: () => Promise<unknown>) {
    if (busy) return;
    setBusy(true);
    report('');
    setErrorMessage(null);
    try {
      await action();
    } catch (e) {
      Keyboard.dismiss();
      triggerWarningHaptic(settings.hapticsEnabled);
      setErrorMessage(
        e instanceof Error ? e.message : 'Unable to access file.'
      );
    } finally {
      setBusy(false);
    }
  }

  function update(patch: Partial<AppSettings>, haptic = true) {
    if (busy) return;
    const optimistic = { ...settingsRef.current, ...patch };
    settingsRef.current = optimistic;
    if (haptic) {
      triggerLightHaptic(optimistic.hapticsEnabled);
    }
    updateLocalSettings(optimistic);
    const writeId = ++settingsWriteIdRef.current;
    settingsWriteQueueRef.current = settingsWriteQueueRef.current
      .then(async () => {
        const saved = await repository.updateSettings(patch);
        if (writeId === settingsWriteIdRef.current) {
          settingsRef.current = saved;
          updateLocalSettings(saved);
        }
      })
      .catch(async (e) => {
        try {
          const persisted = await repository.getSettings();
          if (writeId === settingsWriteIdRef.current) {
            settingsRef.current = persisted;
            updateLocalSettings(persisted);
          }
        } catch {
          // Keep current state if re-read also fails.
        }
        Keyboard.dismiss();
        triggerWarningHaptic(settingsRef.current.hapticsEnabled);
        setErrorMessage(
          e instanceof Error ? e.message : 'Unable to save setting.'
        );
      });
  }

  function updateUnit(nextUnit: WeightUnit) {
    if (busy || nextUnit === settingsRef.current.preferredUnit) return;
    const optimistic = { ...settingsRef.current, preferredUnit: nextUnit };
    settingsRef.current = optimistic;
    triggerLightHaptic(optimistic.hapticsEnabled);
    updateLocalSettings(optimistic);
    const writeId = ++settingsWriteIdRef.current;
    const unitWriteId = ++unitWriteIdRef.current;
    settingsWriteQueueRef.current = settingsWriteQueueRef.current
      .then(async () => {
        await repository.updateSettings({ preferredUnit: nextUnit });
        if (unitWriteId === unitWriteIdRef.current) {
          await refreshActiveSession({ resetDrafts: true });
          if (writeId !== settingsWriteIdRef.current) {
            updateLocalSettings(settingsRef.current);
          }
        }
      })
      .catch(async (e) => {
        try {
          const persisted = await repository.getSettings();
          if (writeId === settingsWriteIdRef.current) {
            settingsRef.current = persisted;
            updateLocalSettings(persisted);
          }
        } catch {
          // Keep current state if re-read also fails.
        }
        Keyboard.dismiss();
        triggerWarningHaptic(settingsRef.current.hapticsEnabled);
        setErrorMessage(
          e instanceof Error ? e.message : 'Unable to switch weight unit.'
        );
      });
  }

  function updateRestSeconds(target: number) {
    const clamped = Math.min(
      MAX_REST_SECONDS,
      Math.max(MIN_REST_SECONDS, target)
    );
    if (clamped === settingsRef.current.defaultRestSeconds) return;
    update({ defaultRestSeconds: clamped });
  }

  function notifyExportSaved(result: SaveTextResult) {
    if (!result.saved) return;
    const msg = formatSaveSuccessMessage(result);
    report(msg);
    if (IS_ANDROID) {
      ToastAndroid.show(msg, ToastAndroid.SHORT);
    }
  }

  async function exportNativeBackupSnapshot(options?: {
    promptConfirm?: boolean;
  }): Promise<'none' | 'confirmed' | 'unconfirmed'> {
    const exported = await exportNativeBackup(repository);
    if (!exported) return 'none';
    if (exported.status === 'confirmed') {
      updateLocalSettings(exported.settings);
      notifyExportSaved(exported.result);
      return 'confirmed';
    }
    notifyExportSaved(exported.result);
    if (options?.promptConfirm) {
      setPendingBackupConfirm(exported);
    }
    return 'unconfirmed';
  }

  async function handleTestRestAlert() {
    if (testingAlert || busy) return;
    setTestingAlert(true);
    triggerLightHaptic(settings.hapticsEnabled);
    try {
      const result = await sendTestRestAlert(settings);
      setNotifStatus(result.status);
      if (result.ok) {
        report(result.message);
      } else {
        triggerWarningHaptic(settings.hapticsEnabled);
        setErrorMessage(result.message);
      }
    } finally {
      setTestingAlert(false);
    }
  }

  const exerciseNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const ex of BUILTIN_EXERCISES) map.set(ex.id, ex.name);
    for (const ex of customExercises) map.set(ex.id, ex.name);
    return map;
  }, [customExercises]);

  const restOverrides = useMemo(
    () =>
      Object.entries(rest.durations)
        .map(([exerciseId, duration]) => ({
          exerciseId,
          name: exerciseNameById.get(exerciseId) ?? exerciseId,
          seconds: duration,
        }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    [rest.durations, exerciseNameById]
  );

  const deletedBuiltins = useMemo(
    () =>
      deletedBuiltinIds
        .map((id) => BUILTIN_BY_ID.get(id))
        .filter((ex): ex is Exercise => Boolean(ex))
        .sort((a, b) => a.name.localeCompare(b.name)),
    [deletedBuiltinIds]
  );

  const archivedCustoms = useMemo(
    () =>
      customExercises
        .filter((ex) => ex.archivedAt !== null)
        .sort((a, b) => a.name.localeCompare(b.name)),
    [customExercises]
  );

  const deletedExerciseCount = deletedBuiltins.length + archivedCustoms.length;
  const currentTotalSessions =
    completedSessions.length + (activeSession ? 1 : 0);

  const seconds = settings.defaultRestSeconds;
  const setDeleteMode: SetDeleteMode = settings.showSetDeleteButton
    ? 'button'
    : 'swipe';

  const notifStatusLabel =
    notifStatus === 'granted'
      ? 'Allowed'
      : notifStatus === 'denied'
        ? 'Blocked'
        : notifStatus === 'undetermined'
          ? 'Not asked'
          : 'Unavailable';

  return (
    <ScreenShell bottomSafeArea>
      {busy ? (
        <View accessibilityLiveRegion="polite" style={styles.statusBanner}>
          <ActivityIndicator size="small" color={colors.crimsonPrimary} />
          <Text style={styles.statusText}>Working…</Text>
        </View>
      ) : message ? (
        <View accessibilityLiveRegion="polite" style={styles.statusBanner}>
          <CheckCircle2
            color={colors.completeGreen}
            size={16}
            strokeWidth={2}
          />
          <Text style={styles.statusText}>{message}</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Dismiss status message"
            onPress={() => report('')}
            style={({ pressed }) => [
              styles.statusDismiss,
              pressed && styles.pressedOpacity,
            ]}
          >
            <X color={colors.inkSecondary} size={15} strokeWidth={2} />
          </Pressable>
        </View>
      ) : null}

      <SectionRail title="Preferences" />
      <View style={styles.listCard}>
        <PreferenceRow
          divided={false}
          icon={
            <Scale color={colors.inkSecondary} size={16} strokeWidth={1.9} />
          }
          title="Weight unit"
          control={
            <View style={styles.unitSegment}>
              <SegmentedBar
                compact
                disabled={busy}
                value={settings.preferredUnit}
                onChange={updateUnit}
                options={UNIT_OPTIONS}
              />
            </View>
          }
        />

        <PreferenceRow
          icon={
            <Ruler color={colors.inkSecondary} size={16} strokeWidth={1.9} />
          }
          title="Tape unit"
          control={
            <View style={styles.unitSegment}>
              <SegmentedBar
                compact
                disabled={busy}
                value={settings.measurementUnit}
                onChange={(next) => {
                  if (next !== settings.measurementUnit) {
                    update({ measurementUnit: next });
                  }
                }}
                options={MEASUREMENT_UNIT_OPTIONS}
              />
            </View>
          }
        />

        <View style={[styles.restRow, styles.hairlineTop]}>
          <View style={styles.restTopLine}>
            <View style={styles.prefLabelGroup}>
              <Timer color={colors.inkSecondary} size={16} strokeWidth={1.9} />
              <Text style={styles.rowTitle} numberOfLines={1}>
                Default rest
              </Text>
            </View>
            <View style={styles.stepperCapsule}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Decrease default rest by 15 seconds"
                disabled={busy || seconds <= MIN_REST_SECONDS}
                hitSlop={{ top: 5, bottom: 5, left: 4 }}
                onPress={() => updateRestSeconds(seconds - 15)}
                style={({ pressed }) => [
                  styles.stepperButton,
                  pressed &&
                  !busy &&
                  seconds > MIN_REST_SECONDS &&
                  styles.stepperButtonPressed,
                  (busy || seconds <= MIN_REST_SECONDS) && styles.disabled,
                ]}
              >
                <Minus color={colors.inkPrimary} size={14} strokeWidth={2.2} />
              </Pressable>
              <View style={styles.stepperDivider} />
              <Text
                accessibilityLabel={`Default rest ${formatElapsedDuration(seconds)}`}
                style={styles.stepperValue}
              >
                {formatElapsedDuration(seconds)}
              </Text>
              <View style={styles.stepperDivider} />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Increase default rest by 15 seconds"
                disabled={busy || seconds >= MAX_REST_SECONDS}
                hitSlop={{ top: 5, bottom: 5, right: 4 }}
                onPress={() => updateRestSeconds(seconds + 15)}
                style={({ pressed }) => [
                  styles.stepperButton,
                  pressed &&
                  !busy &&
                  seconds < MAX_REST_SECONDS &&
                  styles.stepperButtonPressed,
                  (busy || seconds >= MAX_REST_SECONDS) && styles.disabled,
                ]}
              >
                <Plus color={colors.inkPrimary} size={14} strokeWidth={2.2} />
              </Pressable>
            </View>
          </View>

          <View style={styles.presetRow}>
            {REST_PRESETS.map((preset) => {
              const selected = seconds === preset;
              return (
                <Pressable
                  key={preset}
                  accessibilityRole="button"
                  accessibilityLabel={`Set default rest to ${formatElapsedDuration(preset)}`}
                  accessibilityState={{ selected }}
                  disabled={busy}
                  hitSlop={{ top: 7, bottom: 7 }}
                  onPress={() => updateRestSeconds(preset)}
                  style={({ pressed }) => [
                    styles.presetChip,
                    selected && ui.selectedChip,
                    pressed && !selected && !busy && styles.presetChipPressed,
                    busy && styles.disabled,
                  ]}
                >
                  <Text
                    style={[
                      styles.presetChipText,
                      selected && ui.selectedChipText,
                    ]}
                  >
                    {formatElapsedDuration(preset)}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {restOverrides.length > 0 ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Manage ${restOverrides.length} custom exercise rest timers`}
              disabled={busy}
              hitSlop={{ top: 6, bottom: 6 }}
              onPress={() => setRestSheetOpen(true)}
              style={({ pressed }) => [
                styles.inlineLinkRow,
                pressed && !busy && styles.actionRowPressed,
                busy && styles.disabled,
              ]}
            >
              <Text style={styles.inlineLinkText}>
                Custom exercise timers · {restOverrides.length}
              </Text>
              <ChevronRight
                color={colors.inkMuted}
                size={15}
                strokeWidth={2}
              />
            </Pressable>
          ) : null}
        </View>

        <View style={[styles.restRow, styles.hairlineTop]}>
          <View style={styles.prefLabelGroup}>
            <Play color={colors.inkSecondary} size={16} strokeWidth={1.9} />
            <Text style={styles.rowTitle} numberOfLines={1}>
              Auto-start rest
            </Text>
          </View>
          <SegmentedBar
            compact
            disabled={busy}
            value={settings.autoStartRestMode}
            onChange={(mode) => {
              if (mode !== settings.autoStartRestMode) {
                update({ autoStartRestMode: mode });
              }
            }}
            options={AUTO_REST_OPTIONS}
          />
        </View>

        <PreferenceRow
          icon={
            <Smartphone
              color={colors.inkSecondary}
              size={16}
              strokeWidth={1.9}
            />
          }
          title="Keep screen awake"
          control={
            <SettingSwitch
              value={settings.keepScreenAwake}
              disabled={busy}
              accessibilityLabel="Keep screen awake during Active Session"
              onToggle={() =>
                update({ keepScreenAwake: !settings.keepScreenAwake })
              }
            />
          }
        />

        <PreferenceRow
          icon={
            <Volume2 color={colors.inkSecondary} size={16} strokeWidth={1.9} />
          }
          title="Sound chimes"
          control={
            <SettingSwitch
              value={settings.soundEnabled}
              disabled={busy}
              accessibilityLabel="Sound chimes on rest finish and PRs"
              onToggle={() =>
                update({ soundEnabled: !settings.soundEnabled })
              }
            />
          }
        />

        <PreferenceRow
          icon={
            <Vibrate color={colors.inkSecondary} size={16} strokeWidth={1.9} />
          }
          title="Haptics"
          control={
            <SettingSwitch
              value={settings.hapticsEnabled}
              disabled={busy}
              accessibilityLabel="Haptic feedback on sets and timers"
              onToggle={() =>
                update({ hapticsEnabled: !settings.hapticsEnabled })
              }
            />
          }
        />

        <PreferenceRow
          icon={
            <Trash2 color={colors.inkSecondary} size={16} strokeWidth={1.9} />
          }
          title="Set delete"
          control={
            <View style={styles.deleteSegment}>
              <SegmentedBar
                compact
                disabled={busy}
                value={setDeleteMode}
                onChange={(mode) => {
                  const next = mode === 'button';
                  if (next !== settings.showSetDeleteButton) {
                    update({ showSetDeleteButton: next });
                  }
                }}
                options={SET_DELETE_OPTIONS}
              />
            </View>
          }
        />

        {IS_ANDROID ? (
          <View style={[styles.prefRow, styles.hairlineTop]}>
            <View style={styles.prefLabelGroup}>
              {notifStatus === 'denied' ? (
                <BellOff color={colors.danger} size={16} strokeWidth={1.9} />
              ) : (
                <Bell color={colors.inkSecondary} size={16} strokeWidth={1.9} />
              )}
              <View style={styles.notifLabelStack}>
                <Text style={styles.rowTitle} numberOfLines={1}>
                  Rest alerts
                </Text>
                <Text
                  style={[
                    styles.rowSub,
                    notifStatus === 'denied' && styles.dangerText,
                  ]}
                  numberOfLines={1}
                >
                  {notifStatusLabel}
                </Text>
              </View>
            </View>
            <View style={styles.inlineButtonGroup}>
              {notifStatus === 'denied' ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Open Android notification settings"
                  disabled={busy}
                  hitSlop={{ top: 6, bottom: 6 }}
                  onPress={() => void openNotificationSettings()}
                  style={({ pressed }) => [
                    styles.smallButton,
                    pressed && styles.smallButtonPressed,
                  ]}
                >
                  <Text style={styles.smallButtonLabel}>Settings</Text>
                </Pressable>
              ) : null}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Send test Rest Timer notification"
                disabled={busy || testingAlert}
                hitSlop={{ top: 6, bottom: 6 }}
                onPress={() => void handleTestRestAlert()}
                style={({ pressed }) => [
                  styles.smallButton,
                  pressed && !testingAlert && styles.smallButtonPressed,
                  (busy || testingAlert) && styles.disabled,
                ]}
              >
                <Text style={styles.smallButtonLabel}>
                  {testingAlert ? 'Sending…' : 'Test'}
                </Text>
              </Pressable>
            </View>
          </View>
        ) : null}
      </View>

      <View style={styles.sectionSpacer}>
        <SectionRail title="Data & backup" />
      </View>
      <View style={styles.listCard}>
        <ActionRow
          divided={false}
          icon={
            <Download color={colors.inkSecondary} size={17} strokeWidth={1.9} />
          }
          title="Export Native Backup"
          description={
            isSimulated
              ? 'Unavailable while exploring simulated data'
              : settings.lastBackupAt
                ? `Last exported ${formatShortDate(settings.lastBackupAt)}`
                : 'Not exported yet · Full JSON snapshot'
          }
          disabled={busy || isSimulated}
          onPress={() =>
            void run(() => exportNativeBackupSnapshot({ promptConfirm: true }))
          }
        />

        <ActionRow
          icon={
            <FileSpreadsheet
              color={colors.inkSecondary}
              size={17}
              strokeWidth={1.9}
            />
          }
          title="Export Sessions CSV"
          description={
            isSimulated
              ? 'Unavailable while exploring simulated data'
              : 'Spreadsheet of completed workouts'
          }
          disabled={busy || isSimulated}
          onPress={() =>
            void run(async () => {
              notifyExportSaved(
                await saveText(csvExport(completedSessions), 'csv')
              );
            })
          }
        />

        <ActionRow
          icon={
            <Ruler color={colors.inkSecondary} size={17} strokeWidth={1.9} />
          }
          title="Export Measurements CSV"
          description={
            isSimulated
              ? 'Unavailable while exploring simulated data'
              : `${bodyMeasurements.length} ${bodyMeasurements.length === 1 ? 'check-in' : 'check-ins'} · ${settings.preferredUnit} & ${settings.measurementUnit}`
          }
          disabled={busy || isSimulated}
          onPress={() =>
            void run(async () => {
              notifyExportSaved(
                await saveText(
                  measurementsCsvExport(
                    bodyMeasurements,
                    settings.preferredUnit,
                    settings.measurementUnit
                  ),
                  'csv',
                  'muscle-lab-measurements'
                )
              );
            })
          }
        />

        <ActionRow
          icon={
            <FileUp color={colors.inkSecondary} size={17} strokeWidth={1.9} />
          }
          title="Import Workouts CSV"
          description={
            isSimulated
              ? 'Unavailable while exploring simulated data'
              : 'Hevy, Strong, or Muscle Lab CSV'
          }
          disabled={busy || isSimulated}
          onPress={() =>
            void run(async () => {
              const text = await pickText();
              if (text === undefined) return;
              const defaultUnit = settingsRef.current.preferredUnit;
              show({
                text,
                defaultUnit,
                plan: await repository.importCsv(text, false, defaultUnit),
              });
            })
          }
        />

        <ActionRow
          icon={
            <ArchiveRestore
              color={colors.inkSecondary}
              size={17}
              strokeWidth={1.9}
            />
          }
          title="Deleted exercises"
          description={
            metaError
              ? 'Unable to load · Tap to retry'
              : deletedExerciseCount > 0
                ? `${deletedExerciseCount} hidden · Restore to Exercises & pickers`
                : 'No hidden or archived exercises'
          }
          disabled={busy}
          onPress={() => {
            if (metaError) void loadAuxiliaryMeta();
            setDeletedSheetOpen(true);
          }}
        />

        <ActionRow
          icon={
            isSimulated ? (
              <LogOut color={colors.warmupAmber} size={17} strokeWidth={1.9} />
            ) : (
              <FlaskConical
                color={colors.inkSecondary}
                size={17}
                strokeWidth={1.9}
              />
            )
          }
          title={isSimulated ? 'Exit Simulated Data' : 'Load Simulated Data'}
          description={
            isSimulated
              ? 'Discard sample changes and return to your logs'
              : activeSession
                ? 'Finish or discard Active Session first'
                : 'Explore all features with 12 weeks of sample logs'
          }
          disabled={busy}
          onPress={() => {
            if (isSimulated) {
              if (activeSession) {
                triggerWarningHaptic(settings.hapticsEnabled);
                setConfirmExitSim(true);
                return;
              }
              void run(async () => {
                triggerLightHaptic(settings.hapticsEnabled);
                await exitSimulatedData();
                report('Returned to your data.');
              });
              return;
            }
            if (activeSession) {
              triggerWarningHaptic(settings.hapticsEnabled);
              setErrorMessage(
                'Finish or discard your Active Session before loading simulated data.'
              );
              return;
            }
            void run(async () => {
              triggerLightHaptic(settings.hapticsEnabled);
              await loadSimulatedData();
              if (router.canGoBack()) {
                router.back();
              } else {
                router.replace('/');
              }
            });
          }}
        />

        <ActionRow
          danger
          icon={
            <RotateCcw color={colors.danger} size={17} strokeWidth={1.9} />
          }
          title="Restore Native Backup"
          description={
            isSimulated
              ? 'Unavailable while exploring simulated data'
              : 'Replace all device data from a JSON backup'
          }
          disabled={busy || isSimulated}
          onPress={() =>
            void run(async () => {
              const text = await pickText();
              if (text === undefined) return;
              const parsed = validateBackup(JSON.parse(text));
              setPreRestoreExportState('none');
              restore(parsed);
              triggerWarningHaptic(settings.hapticsEnabled);
            })
          }
        />
      </View>

      {IS_ANDROID ? (
        <>
          <View style={styles.sectionSpacer}>
            <SectionRail title="App updates" />
          </View>
          <View style={styles.listCard}>
            <ActionRow
              divided={false}
              icon={
                checkingUpdate ? (
                  <ActivityIndicator
                    size="small"
                    color={colors.crimsonPrimary}
                  />
                ) : upToDateVersion ? (
                  <CheckCircle2
                    color={colors.completeGreen}
                    size={17}
                    strokeWidth={2}
                  />
                ) : (
                  <RefreshCw
                    color={colors.inkSecondary}
                    size={17}
                    strokeWidth={1.9}
                  />
                )
              }
              title={
                checkingUpdate ? 'Checking for updates…' : 'Check for updates'
              }
              description={
                upToDateVersion
                  ? `Up to date · v${upToDateVersion} (build ${INSTALLED_VERSION.versionCode})`
                  : `Installed v${INSTALLED_VERSION.version} (build ${INSTALLED_VERSION.versionCode})`
              }
              disabled={checkingUpdate || downloadingUpdate}
              onPress={() => void handleCheckForUpdate()}
            />
          </View>
        </>
      ) : null}

      <View style={styles.footerRow}>
        <ShieldCheck
          color={colors.completeGreen}
          size={13}
          strokeWidth={2.1}
        />
        <Text style={styles.footerNote}>
          {completedSessions.length}{' '}
          {completedSessions.length === 1 ? 'session' : 'sessions'} ·{' '}
          {bodyMeasurements.length}{' '}
          {bodyMeasurements.length === 1 ? 'check-in' : 'check-ins'} ·{' '}
          {isSimulated ? 'Simulated data' : 'Local-only'} · v
          {INSTALLED_VERSION.version}
        </Text>
      </View>

      <UpdateAvailableModal
        manifest={updateManifest}
        installedVersion={INSTALLED_VERSION.version}
        downloading={downloadingUpdate}
        progress={downloadProgress}
        error={updateError}
        onClose={() => {
          setUpdateManifest(null);
          setUpdateError(null);
        }}
        onInstall={() => void handleInstallUpdate()}
      />

      <RestoreBackupModal
        backup={backup}
        busy={busy}
        preRestoreExportState={preRestoreExportState}
        currentTotalSessions={currentTotalSessions}
        routineCount={routineCount}
        measurementCount={bodyMeasurements.length}
        onClose={() => {
          restore(null);
          setPreRestoreExportState('none');
        }}
        onExportCurrent={() =>
          void run(async () => {
            const status = await exportNativeBackupSnapshot();
            if (status !== 'none') setPreRestoreExportState(status);
          })
        }
        onConfirmReplace={() => {
          if (!backup) return;
          void run(async () => {
            const existing = await repository.listCustomExercises({
              includeArchived: true,
            });
            const known = new Set(existing.map((e) => e.id));
            await repository.restoreBackup(backup);
            invalidateAfterRestore();
            restore(null);
            setPreRestoreExportState('none');
            try {
              await rest.change({ type: 'skip' });
              await rest.reload();
              await refreshActiveSession({ resetDrafts: true });
              await loadAuxiliaryMeta();
              report('Native Backup restored.');
              setAdded(backup.customExercises.filter((e) => !known.has(e.id)));
            } catch (syncErr) {
              triggerWarningHaptic(settings.hapticsEnabled);
              setErrorMessage(
                syncErr instanceof Error
                  ? `Native Backup was restored, but screen sync failed: ${syncErr.message}`
                  : 'Native Backup was restored, but screen sync failed. Reopen the app to view restored data.'
              );
            }
          });
        }}
      />

      <RestOverridesSheet
        visible={restSheetOpen}
        busy={busy}
        defaultSeconds={seconds}
        overrides={restOverrides}
        onClose={() => setRestSheetOpen(false)}
        onClearOne={(exerciseId) => {
          triggerLightHaptic(settings.hapticsEnabled);
          void run(async () => {
            await rest.clearDuration(exerciseId);
          });
        }}
        onClearAll={() => {
          triggerLightHaptic(settings.hapticsEnabled);
          void run(async () => {
            await rest.clearAllDurations();
            setRestSheetOpen(false);
            report('Custom exercise rest timers reset to default.');
          });
        }}
      />

      <DeletedExercisesSheet
        visible={deletedSheetOpen}
        busy={busy}
        metaError={metaError}
        deletedBuiltins={deletedBuiltins}
        archivedCustoms={archivedCustoms}
        onClose={() => setDeletedSheetOpen(false)}
        onRetry={() => void loadAuxiliaryMeta()}
        onRestoreBuiltin={(id) => {
          triggerLightHaptic(settings.hapticsEnabled);
          void run(async () => {
            await repository.restoreBuiltinExercise(id);
            await loadAuxiliaryMeta();
          });
        }}
        onRestoreCustom={(id) => {
          triggerLightHaptic(settings.hapticsEnabled);
          void run(async () => {
            await repository.restoreCustomExercise(id);
            await loadAuxiliaryMeta();
          });
        }}
      />

      <CsvImportSheets
        preview={preview}
        added={added}
        message={message}
        busy={busy}
        onChangeUnit={(nextUnit) => {
          if (!preview) return;
          const currentText = preview.text;
          void run(async () => {
            const plan = await repository.importCsv(
              currentText,
              false,
              nextUnit
            );
            show({ text: currentText, defaultUnit: nextUnit, plan });
          });
        }}
        onClosePreview={() => show(null)}
        onCommitImport={() => {
          if (!preview) return;
          void run(async () => {
            const result = await repository.importCsv(
              preview.text,
              true,
              preview.defaultUnit
            );
            await refreshActiveSession();
            await loadAuxiliaryMeta();
            show(null);
            report(
              `${result.sessions.length} sessions imported · ${result.duplicates} duplicates skipped`
            );
            setAdded(result.customExercises);
          });
        }}
        onCloseAdded={() => setAdded([])}
      />

      <ConfirmDialog
        visible={pendingBackupConfirm !== null}
        title={
          pendingBackupConfirm?.result.destination === 'share-sheet'
            ? 'Did you save the backup?'
            : 'Did the backup download?'
        }
        message={
          pendingBackupConfirm?.result.filename
            ? `Confirm once ${pendingBackupConfirm.result.filename} is safely stored so Muscle Lab can update your last backup date.`
            : 'Confirm once the backup file is safely stored so Muscle Lab can update your last backup date.'
        }
        cancelLabel="Not yet"
        confirmLabel="Yes, saved"
        disabled={busy}
        onCancel={() => setPendingBackupConfirm(null)}
        onConfirm={() => {
          const target = pendingBackupConfirm;
          if (!target) return;
          void run(async () => {
            const nextSettings = await confirmNativeBackupExport(
              repository,
              target.exportedAt
            );
            updateLocalSettings(nextSettings);
            setPendingBackupConfirm(null);
            report('Backup confirmed.');
          });
        }}
      />

      <ConfirmDialog
        visible={confirmExitSim}
        title="Exit simulated data?"
        message="Your simulated Active Session will be discarded and your real logs will be restored."
        confirmLabel="Exit"
        cancelLabel="Keep exploring"
        disabled={busy}
        onCancel={() => setConfirmExitSim(false)}
        onConfirm={() => {
          void run(async () => {
            triggerLightHaptic(settings.hapticsEnabled);
            await exitSimulatedData();
            setConfirmExitSim(false);
            report('Returned to your data.');
          });
        }}
      />

      <AlertDialog
        visible={errorMessage !== null}
        title="Couldn't Complete Action"
        message={errorMessage ?? ''}
        onDismiss={() => setErrorMessage(null)}
      />
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  sectionSpacer: {
    marginTop: spacing.xs,
  },
  statusBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radii.control,
    paddingLeft: spacing.md,
    paddingRight: spacing.xs,
    minHeight: touchTargets.minimum,
  },
  statusText: {
    ...typography.meta,
    color: colors.inkPrimary,
    flex: 1,
    paddingVertical: spacing.sm,
  },
  statusDismiss: {
    width: touchTargets.minimum,
    height: touchTargets.minimum,
    alignItems: 'center',
    justifyContent: 'center',
  },
  listCard: {
    backgroundColor: colors.surfaceCard,
    borderColor: colors.borderSubtle,
    borderWidth: 1,
    borderRadius: radii.card,
    paddingHorizontal: spacing.md,
    paddingVertical: 2,
  },
  hairlineTop: {
    borderTopWidth: 1,
    borderTopColor: colors.borderSubtle,
  },
  prefRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    minHeight: 48,
    paddingVertical: 6,
  },
  prefLabelGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
    minWidth: 0,
  },
  notifLabelStack: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  prefControl: {
    flexShrink: 0,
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
  dangerText: {
    color: colors.danger,
  },
  unitSegment: {
    width: 96,
  },
  deleteSegment: {
    width: 124,
  },
  restRow: {
    paddingVertical: spacing.sm,
    gap: spacing.sm,
  },
  restTopLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    minHeight: 34,
  },
  inlineLinkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 34,
    paddingHorizontal: spacing.sm,
    marginHorizontal: -spacing.sm,
    borderRadius: radii.badge + 2,
  },
  inlineLinkText: {
    ...typography.meta,
    color: colors.inkSecondary,
    fontVariant: ['tabular-nums'],
  },
  inlineButtonGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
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
  stepperCapsule: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surfaceRecessed,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radii.input,
    overflow: 'hidden',
  },
  stepperButton: {
    width: 34,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperButtonPressed: {
    backgroundColor: colors.surfaceInteractive,
  },
  stepperDivider: {
    width: 1,
    height: 16,
    backgroundColor: colors.borderSubtle,
  },
  stepperValue: {
    ...typography.numericInput,
    fontSize: 14,
    lineHeight: 17,
    color: colors.inkPrimary,
    minWidth: 50,
    textAlign: 'center',
    paddingHorizontal: spacing.xs,
  },
  presetRow: {
    flexDirection: 'row',
    gap: 6,
  },
  presetChip: {
    flex: 1,
    height: 30,
    borderRadius: radii.badge + 2,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  presetChipPressed: {
    backgroundColor: colors.surfaceInteractive,
    borderColor: colors.borderStrong,
  },
  presetChipText: {
    ...typography.micro,
    color: colors.inkSecondary,
    fontVariant: ['tabular-nums'],
  },
  switchTouch: {
    minWidth: touchTargets.minimum,
    height: 36,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  switchTrack: {
    width: 44,
    height: 24,
    borderRadius: radii.pill,
    justifyContent: 'center',
    borderWidth: 1,
  },
  switchTrackOn: {
    backgroundColor: colors.crimsonPrimary,
    borderColor: colors.crimsonPrimary,
  },
  switchTrackOff: {
    backgroundColor: colors.surfaceInteractive,
    borderColor: colors.borderStrong,
  },
  switchThumb: {
    width: 18,
    height: 18,
    borderRadius: radii.pill,
  },
  switchThumbOn: {
    backgroundColor: colors.obsidianGround,
  },
  switchThumbOff: {
    backgroundColor: colors.inkSecondary,
  },
  importLabel: {
    ...typography.micro,
    fontSize: 10,
    lineHeight: 13,
    color: colors.inkSecondary,
    fontVariant: ['tabular-nums'],
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 50,
    marginHorizontal: -spacing.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.sm,
    borderRadius: radii.control,
  },
  actionRowPressed: {
    backgroundColor: colors.surfaceInteractive,
  },
  actionIcon: {
    width: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionText: {
    flex: 1,
    gap: 1,
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingTop: spacing.xs,
  },
  footerNote: {
    ...typography.micro,
    color: colors.inkMuted,
    fontVariant: ['tabular-nums'],
  },
  pressedOpacity: {
    opacity: 0.72,
  },
  disabled: {
    opacity: 0.45,
  },
});
