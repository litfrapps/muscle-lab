import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  AppState,
  Keyboard,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import Animated, {
  Easing,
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
  Action,
  AlertDialog,
  ConfirmDialog,
  Sheet,
  ui,
} from '@/components/Controls';
import { ScreenShell, SectionRail } from '@/components/ScreenShell';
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
import { pickText, saveText } from '@/utils/files';
import { triggerLightHaptic, triggerWarningHaptic } from '@/utils/haptics';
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

function formatShortDate(iso: string, includeTime = false): string {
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

function CompactSegment<T extends string>({
  options,
  value,
  disabled,
  onChange,
}: {
  options: readonly { value: T; label: string }[];
  value: T;
  disabled?: boolean;
  onChange: (next: T) => void;
}) {
  return (
    <View
      style={[styles.segmentTrack, disabled && styles.disabled]}
      accessibilityRole="tablist"
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: active, disabled: Boolean(disabled) }}
            disabled={disabled}
            hitSlop={{ top: 7, bottom: 7 }}
            onPress={() => onChange(option.value)}
            style={({ pressed }) => [
              styles.segmentItem,
              active && styles.segmentItemActive,
              pressed && !active && !disabled && styles.segmentItemPressed,
            ]}
          >
            <Text
              numberOfLines={1}
              style={[
                styles.segmentLabel,
                active && styles.segmentLabelActive,
              ]}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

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
        duration: 150,
        easing: Easing.out(Easing.cubic),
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
  const { repository } = useRepository();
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
  const [preRestoreExported, setPreRestoreExported] = useState(false);
  const [added, setAdded] = useState<Exercise[]>([]);
  const [preview, show] = useState<{ text: string; plan: ImportPlan } | null>(
    null
  );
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

  const loadAuxiliaryMeta = useCallback(async () => {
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
  }, [repository]);

  useFocusEffect(
    useCallback(() => {
      void loadAuxiliaryMeta();
      if (!IS_ANDROID) return;
      let active = true;
      void getRestNotificationStatus(settings).then((status) => {
        if (active) setNotifStatus(status);
      });
      return () => {
        active = false;
      };
    }, [loadAuxiliaryMeta, settings])
  );

  useEffect(() => {
    if (!IS_ANDROID) return;
    let active = true;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void getRestNotificationStatus(settings).then((status) => {
          if (active) setNotifStatus(status);
        });
      }
    });
    return () => {
      active = false;
      sub.remove();
    };
  }, [settings]);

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

  async function run(action: () => Promise<void>) {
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
      restore(null);
      setPreRestoreExported(false);
      show(null);
    } finally {
      setBusy(false);
    }
  }

  function update(patch: Partial<AppSettings>, haptic = true) {
    if (haptic) {
      triggerLightHaptic(patch.hapticsEnabled ?? settings.hapticsEnabled);
    }
    void run(async () => {
      const next = await repository.updateSettings(patch);
      updateLocalSettings(next);
    });
  }

  function updateUnit(nextUnit: WeightUnit) {
    if (nextUnit === settings.preferredUnit) return;
    triggerLightHaptic(settings.hapticsEnabled);
    void run(async () => {
      await repository.updateSettings({ preferredUnit: nextUnit });
      await refreshActiveSession({ resetDrafts: true });
    });
  }

  function updateRestSeconds(target: number) {
    const clamped = Math.min(
      MAX_REST_SECONDS,
      Math.max(MIN_REST_SECONDS, target)
    );
    if (clamped === settings.defaultRestSeconds) return;
    update({ defaultRestSeconds: clamped });
  }

  async function exportNativeBackupSnapshot() {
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
    await saveText(JSON.stringify(snapshot), 'json');
    const next = await repository.updateSettings({
      lastBackupAt: exportedAt,
    });
    updateLocalSettings(next);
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
  const plan = preview?.plan;
  const planSetCount = plan
    ? plan.sessions.reduce(
        (total, s) => total + s.entries.reduce((n, e) => n + e.sets.length, 0),
        0
      )
    : 0;

  const notifStatusLabel =
    notifStatus === 'granted'
      ? 'Allowed'
      : notifStatus === 'denied'
        ? 'Blocked'
        : notifStatus === 'undetermined'
          ? 'Not asked'
          : 'Unavailable';

  return (
    <ScreenShell>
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
              <CompactSegment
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
              <CompactSegment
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
          <CompactSegment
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
              <CompactSegment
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
                ? `${IS_ANDROID ? 'Last shared' : 'Last exported'} ${formatShortDate(settings.lastBackupAt)}`
                : 'Not exported yet · Full JSON snapshot'
          }
          disabled={busy || isSimulated}
          onPress={() => void run(exportNativeBackupSnapshot)}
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
            void run(() => saveText(csvExport(completedSessions), 'csv'))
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
            void run(() =>
              saveText(
                measurementsCsvExport(
                  bodyMeasurements,
                  settings.preferredUnit,
                  settings.measurementUnit
                ),
                'csv',
                'muscle-lab-measurements'
              )
            )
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
              show({ text, plan: await repository.importCsv(text) });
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
              setPreRestoreExported(false);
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

      <Modal
        visible={updateManifest !== null}
        transparent
        statusBarTranslucent
        animationType="fade"
        onRequestClose={() => {
          if (!downloadingUpdate) {
            setUpdateManifest(null);
            setUpdateError(null);
          }
        }}
      >
        <View style={ui.dialogOverlay}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Dismiss update dialog"
            disabled={downloadingUpdate}
            onPress={() => {
              setUpdateManifest(null);
              setUpdateError(null);
            }}
            style={StyleSheet.absoluteFill}
          />
          <View accessibilityViewIsModal style={ui.dialog}>
            <ScrollView
              style={ui.dialogBody}
              contentContainerStyle={ui.dialogBodyContent}
              bounces={false}
            >
              <Text style={ui.title}>Update available</Text>
              {updateManifest ? (
                <Text style={styles.updateVersionLine}>
                  v{INSTALLED_VERSION.version} → v{updateManifest.version}{' '}
                  (build {updateManifest.versionCode})
                </Text>
              ) : null}
              {updateManifest?.notes ? (
                <Text style={ui.confirmationCopy}>{updateManifest.notes}</Text>
              ) : (
                <Text style={ui.confirmationCopy}>
                  A newer Muscle Lab APK is ready to download and install from
                  GitHub Releases.
                </Text>
              )}
              {downloadingUpdate ? (
                <View style={styles.updateProgressWrap}>
                  <View style={styles.updateProgressTrack}>
                    <View
                      style={[
                        styles.updateProgressFill,
                        {
                          width: `${Math.round((downloadProgress ?? 0) * 100)}%`,
                        },
                      ]}
                    />
                  </View>
                  <Text style={styles.rowSub}>
                    {downloadProgress !== null
                      ? `Downloading APK… ${Math.round(downloadProgress * 100)}%`
                      : 'Downloading APK…'}
                  </Text>
                </View>
              ) : null}
              {updateError ? (
                <Text accessibilityRole="alert" style={ui.error}>
                  {updateError}
                </Text>
              ) : null}
            </ScrollView>
            <View style={ui.confirmationActions}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Later"
                disabled={downloadingUpdate}
                onPress={() => {
                  setUpdateManifest(null);
                  setUpdateError(null);
                }}
                style={({ pressed }) => [
                  ui.confirmationButton,
                  ui.cancel,
                  pressed && !downloadingUpdate && ui.cancelPressed,
                  downloadingUpdate && ui.disabled,
                ]}
              >
                <Text style={ui.label}>Later</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Download and install update"
                disabled={downloadingUpdate}
                onPress={() => void handleInstallUpdate()}
                style={({ pressed }) => [
                  ui.confirmationButton,
                  styles.updateCta,
                  pressed && !downloadingUpdate && styles.updateCtaPressed,
                  downloadingUpdate && ui.disabled,
                ]}
              >
                <Text style={styles.updateCtaLabel}>
                  {downloadingUpdate ? 'Downloading…' : 'Download & Install'}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      <Modal
        visible={backup !== null}
        transparent
        statusBarTranslucent
        animationType="fade"
        onRequestClose={() => {
          if (!busy) {
            restore(null);
            setPreRestoreExported(false);
          }
        }}
      >
        <View style={ui.dialogOverlay}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Dismiss restore confirmation"
            disabled={busy}
            onPress={() => {
              restore(null);
              setPreRestoreExported(false);
            }}
            style={StyleSheet.absoluteFill}
          />
          <View accessibilityViewIsModal style={ui.dialog}>
            <ScrollView
              style={ui.dialogBody}
              contentContainerStyle={ui.dialogBodyContent}
              bounces={false}
            >
              <Text style={ui.title}>Replace all data?</Text>
              {backup ? (
                <>
                  <Text style={ui.confirmationCopy}>
                    This permanently replaces all device data, including any
                    Active Session, and cancels your Rest Timer.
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
                      <Text style={styles.compareNum}>
                        {currentTotalSessions}
                      </Text>
                      <Text style={styles.compareNum}>
                        {backup.sessions.length}
                      </Text>
                    </View>
                    <View style={[styles.compareRow, styles.hairlineTop]}>
                      <Text style={styles.compareMetric}>Routines</Text>
                      <Text style={styles.compareNum}>
                        {routineCount === null ? '—' : routineCount}
                      </Text>
                      <Text style={styles.compareNum}>
                        {backup.routines.length}
                      </Text>
                    </View>
                    <View style={[styles.compareRow, styles.hairlineTop]}>
                      <Text style={styles.compareMetric}>Check-ins</Text>
                      <Text style={styles.compareNum}>
                        {bodyMeasurements.length}
                      </Text>
                      <Text style={styles.compareNum}>
                        {backup.bodyMeasurements.length}
                      </Text>
                    </View>
                  </View>

                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Export current device backup before replacing"
                    disabled={busy}
                    onPress={() =>
                      void run(async () => {
                        await exportNativeBackupSnapshot();
                        setPreRestoreExported(true);
                      })
                    }
                    style={({ pressed }) => [
                      styles.backupFirstButton,
                      pressed && !busy && ui.cancelPressed,
                      busy && ui.disabled,
                    ]}
                  >
                    <Download
                      color={colors.inkPrimary}
                      size={15}
                      strokeWidth={2}
                    />
                    <Text style={styles.backupFirstLabel}>
                      {preRestoreExported
                        ? IS_ANDROID
                          ? 'Share sheet opened · Tap to retry'
                          : 'Current backup downloaded'
                        : IS_ANDROID
                          ? 'Share current backup first'
                          : 'Export current data first'}
                    </Text>
                  </Pressable>
                </>
              ) : null}
            </ScrollView>
            <View style={ui.confirmationActions}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Cancel restore"
                disabled={busy}
                onPress={() => {
                  restore(null);
                  setPreRestoreExported(false);
                }}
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
                onPress={() => {
                  if (!backup) return;
                  void run(async () => {
                    const existing = await repository.listCustomExercises({
                      includeArchived: true,
                    });
                    const known = new Set(existing.map((e) => e.id));
                    await repository.restoreBackup(backup);
                    invalidateAfterRestore();
                    await rest.change({ type: 'skip' });
                    await rest.reload();
                    await refreshActiveSession({ resetDrafts: true });
                    await loadAuxiliaryMeta();
                    restore(null);
                    setPreRestoreExported(false);
                    report('Native Backup restored.');
                    setAdded(
                      backup.customExercises.filter((e) => !known.has(e.id))
                    );
                  });
                }}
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
          </View>
        </View>
      </Modal>

      {restSheetOpen && (
        <Sheet
          title="Exercise Rest Times"
          close={() => setRestSheetOpen(false)}
        >
          <Text style={ui.meta}>
            Remembered timers override your global {formatElapsedDuration(seconds)}{' '}
            default for these exercises.
          </Text>
          {restOverrides.length === 0 ? (
            <Text style={styles.rowSub}>
              All exercises currently use the global default.
            </Text>
          ) : (
            <>
              <View style={styles.sheetList}>
                {restOverrides.map((item, i) => (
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
                      onPress={() => {
                        triggerLightHaptic(settings.hapticsEnabled);
                        void run(async () => {
                          await rest.clearDuration(item.exerciseId);
                        });
                      }}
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
                label={`Reset all to ${formatElapsedDuration(seconds)}`}
                disabled={busy}
                onPress={() => {
                  triggerLightHaptic(settings.hapticsEnabled);
                  void run(async () => {
                    await rest.clearAllDurations();
                    setRestSheetOpen(false);
                    report('Custom exercise rest timers reset to default.');
                  });
                }}
              />
            </>
          )}
        </Sheet>
      )}

      {deletedSheetOpen && (
        <Sheet
          title="Deleted Exercises"
          close={() => setDeletedSheetOpen(false)}
        >
          {metaError ? (
            <>
              <Text accessibilityRole="alert" style={ui.error}>
                {metaError}
              </Text>
              <Action
                label="Retry"
                disabled={busy}
                onPress={() => void loadAuxiliaryMeta()}
              />
            </>
          ) : deletedExerciseCount === 0 ? (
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
                    <Text style={styles.rowSub}>
                      {ex.primaryMuscle} · Built-in
                    </Text>
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Restore ${ex.name}`}
                    disabled={busy}
                    hitSlop={{ top: 6, bottom: 6 }}
                    onPress={() => {
                      triggerLightHaptic(settings.hapticsEnabled);
                      void run(async () => {
                        await repository.restoreBuiltinExercise(ex.id);
                        await loadAuxiliaryMeta();
                      });
                    }}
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
                    <Text style={styles.rowSub}>
                      {ex.primaryMuscle} · Custom
                    </Text>
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Restore ${ex.name}`}
                    disabled={busy}
                    hitSlop={{ top: 6, bottom: 6 }}
                    onPress={() => {
                      triggerLightHaptic(settings.hapticsEnabled);
                      void run(async () => {
                        await repository.restoreCustomExercise(ex.id);
                        await loadAuxiliaryMeta();
                      });
                    }}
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
      )}

      {preview && plan && (
        <Sheet title="Review CSV Import" close={() => show(null)}>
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
            onPress={() =>
              void run(async () => {
                const result = await repository.importCsv(preview.text, true);
                await refreshActiveSession();
                await loadAuxiliaryMeta();
                show(null);
                report(
                  `${result.sessions.length} sessions imported · ${result.duplicates} duplicates skipped`
                );
                setAdded(result.customExercises);
              })
            }
          />
        </Sheet>
      )}

      {added.length > 0 && (
        <Sheet title="Import complete" close={() => setAdded([])}>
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
      )}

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
  dangerActionLabel: {
    ...typography.bodyStrong,
    color: colors.danger,
    textAlign: 'center',
  },
  unitSegment: {
    width: 96,
  },
  deleteSegment: {
    width: 124,
  },
  segmentTrack: {
    flexDirection: 'row',
    backgroundColor: colors.surfaceRecessed,
    borderRadius: radii.input,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    padding: 2,
    gap: 2,
  },
  segmentItem: {
    flex: 1,
    height: 30,
    borderRadius: radii.badge + 2,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xs,
  },
  segmentItemActive: {
    backgroundColor: colors.surfaceInteractive,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  segmentItemPressed: {
    backgroundColor: colors.surfaceCard,
  },
  segmentLabel: {
    ...typography.micro,
    color: colors.inkSecondary,
  },
  segmentLabelActive: {
    color: colors.inkPrimary,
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
  pressedOpacity: {
    opacity: 0.72,
  },
  disabled: {
    opacity: 0.45,
  },
});
