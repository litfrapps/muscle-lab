import { useEffect, useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import {
  CheckCircle2,
  ChevronRight,
  Download,
  FileSpreadsheet,
  FileUp,
  Minus,
  Plus,
  RefreshCw,
  RotateCcw,
  Scale,
  ShieldCheck,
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
import { csvExport, validateBackup, type Backup } from '@/domain/backup';
import type { ImportPlan } from '@/domain/legacy';
import { calculateE1RM } from '@/domain/progression';
import {
  formatElapsedDuration,
  parseRepsInput,
  parseWeightInput,
} from '@/domain/sessions';
import type { AppSettings, Exercise, WeightUnit } from '@/domain/types';
import {
  colors,
  fonts,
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

const REST_PRESETS = [60, 90, 120, 180] as const;
const MIN_REST_SECONDS = 15;
const MAX_REST_SECONDS = 3600;
const LOAD_SPLITS = [
  { pct: 0.9, label: '90%' },
  { pct: 0.85, label: '85%' },
  { pct: 0.8, label: '80%' },
  { pct: 0.75, label: '75%' },
] as const;

const UNIT_OPTIONS: readonly { value: WeightUnit; label: string }[] = [
  { value: 'kg', label: 'KG' },
  { value: 'lbs', label: 'LBS' },
];

type SetDeleteMode = 'swipe' | 'button';

const SET_DELETE_OPTIONS: readonly { value: SetDeleteMode; label: string }[] = [
  { value: 'swipe', label: 'Swipe' },
  { value: 'button', label: 'Button' },
];

const INSTALLED_VERSION = getInstalledVersion();
const IS_ANDROID = Platform.OS === 'android';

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
            hitSlop={{ top: 5, bottom: 5 }}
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
  const { repository } = useRepository();
  const {
    settings,
    rest,
    invalidateAfterRestore,
    updateLocalSettings,
    refreshActiveSession,
    completedSessions,
    bodyMeasurements,
  } = useActiveSession();
  const [message, report] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [backup, restore] = useState<Backup | null>(null);
  const [added, setAdded] = useState<Exercise[]>([]);
  const [preview, show] = useState<{ text: string; plan: ImportPlan } | null>(
    null
  );
  const [calcWeight, setCalcWeight] = useState('');
  const [calcReps, setCalcReps] = useState('');
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [upToDateVersion, setUpToDateVersion] = useState<string | null>(null);
  const [updateManifest, setUpdateManifest] = useState<UpdateManifest | null>(
    null
  );
  const [downloadingUpdate, setDownloadingUpdate] = useState(false);
  const [downloadProgress, setDownloadProgress] = useState<number | null>(null);
  const [updateError, setUpdateError] = useState<string | null>(null);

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

  const parsedCalcWeight = parseWeightInput(calcWeight);
  const parsedCalcReps = parseRepsInput(calcReps);
  const estimatedOneRepMax =
    parsedCalcWeight.kind === 'valid' && parsedCalcReps.kind === 'valid'
      ? calculateE1RM(parsedCalcWeight.value, parsedCalcReps.value)
      : 0;
  const hasCalcInput = calcWeight.length > 0 || calcReps.length > 0;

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
        </View>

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
      </View>

      <View style={styles.sectionSpacer}>
        <SectionRail title="E1RM calculator" />
      </View>
      <View style={styles.calcCard}>
        <View style={styles.calcInlineRow}>
          <View style={styles.calcField}>
            <Text style={styles.calcFieldLabel}>
              WEIGHT ({settings.preferredUnit.toUpperCase()})
            </Text>
            <TextInput
              value={calcWeight}
              onChangeText={setCalcWeight}
              keyboardType="decimal-pad"
              inputMode="decimal"
              placeholder="0"
              placeholderTextColor={colors.inkMuted}
              accessibilityLabel={`Calculator weight in ${settings.preferredUnit}`}
              style={styles.calcInput}
            />
          </View>

          <Text style={styles.calcOperator} aria-hidden>
            ×
          </Text>

          <View style={styles.calcRepsField}>
            <Text style={styles.calcFieldLabel}>REPS</Text>
            <TextInput
              value={calcReps}
              onChangeText={setCalcReps}
              keyboardType="number-pad"
              inputMode="numeric"
              placeholder="0"
              placeholderTextColor={colors.inkMuted}
              accessibilityLabel="Calculator reps"
              style={styles.calcInput}
            />
          </View>

          <Text style={styles.calcOperator} aria-hidden>
            =
          </Text>

          <View style={styles.calcOutputBox}>
            <Text style={styles.calcFieldLabel}>EST. 1RM</Text>
            <View style={styles.calcOutputValueRow}>
              <Text
                accessibilityLiveRegion="polite"
                numberOfLines={1}
                style={[
                  styles.calcOutputValue,
                  estimatedOneRepMax === 0 && styles.calcOutputEmpty,
                ]}
              >
                {estimatedOneRepMax > 0 ? String(estimatedOneRepMax) : '—'}
              </Text>
              {estimatedOneRepMax > 0 ? (
                <Text style={styles.calcOutputUnit}>
                  {settings.preferredUnit}
                </Text>
              ) : null}
            </View>
          </View>
        </View>

        {estimatedOneRepMax > 0 ? (
          <View style={[styles.loadSplitGrid, styles.hairlineTop]}>
            {LOAD_SPLITS.map(({ pct, label }) => {
              const load = Math.round(estimatedOneRepMax * pct * 10) / 10;
              return (
                <View key={label} style={styles.loadSplitCell}>
                  <Text style={styles.loadSplitPct}>{label}</Text>
                  <Text style={styles.loadSplitWeight}>{load}</Text>
                </View>
              );
            })}
          </View>
        ) : null}

        <View style={styles.calcMetaRow}>
          <Text style={styles.calcFormula}>Epley · w × (1 + r / 30)</Text>
          {hasCalcInput ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Clear calculator inputs"
              hitSlop={12}
              onPress={() => {
                setCalcWeight('');
                setCalcReps('');
              }}
              style={({ pressed }) => pressed && styles.pressedOpacity}
            >
              <Text style={styles.clearLink}>Clear</Text>
            </Pressable>
          ) : null}
        </View>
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
          description="Full JSON snapshot of sessions, routines & settings"
          disabled={busy}
          onPress={() =>
            void run(async () =>
              saveText(JSON.stringify(await repository.exportBackup()), 'json')
            )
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
          description="Spreadsheet of completed workouts"
          disabled={busy}
          onPress={() =>
            void run(() => saveText(csvExport(completedSessions), 'csv'))
          }
        />

        <ActionRow
          icon={
            <FileUp color={colors.inkSecondary} size={17} strokeWidth={1.9} />
          }
          title="Import Workout History"
          description="Hypertrophy Lab v1 JSON, Hevy, or Strong CSV"
          disabled={busy}
          onPress={() =>
            void run(async () => {
              const text = await pickText();
              if (text === undefined) return;
              show({ text, plan: await repository.legacyImport(text) });
            })
          }
        />

        <ActionRow
          danger
          icon={
            <RotateCcw color={colors.danger} size={17} strokeWidth={1.9} />
          }
          title="Restore Native Backup"
          description="Replace all device data from a JSON backup"
          disabled={busy}
          onPress={() =>
            void run(async () => {
              const text = await pickText();
              if (text === undefined) return;
              restore(validateBackup(JSON.parse(text)));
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
          {bodyMeasurements.length === 1 ? 'check-in' : 'check-ins'} · Local-only
          · v{INSTALLED_VERSION.version}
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

      <ConfirmDialog
        visible={backup !== null}
        title="Replace all data?"
        message={
          backup
            ? `This permanently replaces all current data, including your Active Session, and cancels your Rest Timer. The Native Backup contains ${backup.sessions.length} Sessions and ${backup.routines.length} Routines.`
            : ''
        }
        confirmLabel={busy ? 'Replacing...' : 'Replace all data'}
        disabled={busy}
        onCancel={() => restore(null)}
        onConfirm={() => {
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
            restore(null);
            report('Native Backup restored.');
            setAdded(backup.customExercises.filter((e) => !known.has(e.id)));
          });
        }}
      />

      {preview && plan && (
        <Sheet title="Review Legacy Import" close={() => show(null)}>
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
              <Text style={styles.importStatValue}>{plan.routines.length}</Text>
              <Text style={styles.importStatLabel}>New routines</Text>
            </View>
            <View style={styles.importStatTile}>
              <Text style={styles.importStatValue}>
                {plan.customExercises.length}
              </Text>
              <Text style={styles.importStatLabel}>Custom exercises</Text>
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
              <Text style={styles.calcFieldLabel}>NEW CUSTOM EXERCISES</Text>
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
                const result = await repository.legacyImport(
                  preview.text,
                  true
                );
                await refreshActiveSession();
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
            <Text style={styles.calcFieldLabel}>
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
  calcCard: {
    backgroundColor: colors.surfaceCard,
    borderColor: colors.borderSubtle,
    borderWidth: 1,
    borderRadius: radii.card,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    gap: spacing.sm,
  },
  calcInlineRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 6,
  },
  calcField: {
    flex: 1,
    minWidth: 72,
    gap: spacing.xs,
  },
  calcRepsField: {
    width: 64,
    gap: spacing.xs,
  },
  calcFieldLabel: {
    ...typography.micro,
    fontSize: 10,
    lineHeight: 13,
    color: colors.inkSecondary,
  },
  calcInput: {
    ...typography.numericInput,
    fontSize: 15,
    color: colors.inkPrimary,
    backgroundColor: colors.surfaceRecessed,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radii.input,
    height: 40,
    paddingHorizontal: spacing.sm,
    textAlign: 'center',
  },
  calcOperator: {
    ...typography.bodyStrong,
    color: colors.inkMuted,
    paddingBottom: 10,
  },
  calcOutputBox: {
    minWidth: 82,
    alignItems: 'flex-end',
    gap: spacing.xs,
  },
  calcOutputValueRow: {
    height: 40,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 3,
  },
  calcOutputValue: {
    fontFamily: fonts.displayBold,
    fontSize: 26,
    lineHeight: 28,
    letterSpacing: 0.26,
    fontVariant: ['tabular-nums'],
    color: colors.inkPrimary,
  },
  calcOutputUnit: {
    ...typography.meta,
    color: colors.inkSecondary,
  },
  calcOutputEmpty: {
    color: colors.inkMuted,
  },
  loadSplitGrid: {
    flexDirection: 'row',
    gap: spacing.xs,
    paddingTop: spacing.sm,
  },
  loadSplitCell: {
    flex: 1,
    alignItems: 'center',
    gap: 1,
  },
  loadSplitPct: {
    ...typography.micro,
    fontSize: 10,
    color: colors.inkMuted,
    fontVariant: ['tabular-nums'],
  },
  loadSplitWeight: {
    ...typography.bodyStrong,
    fontSize: 13,
    color: colors.inkPrimary,
    fontVariant: ['tabular-nums'],
  },
  calcMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  calcFormula: {
    ...typography.micro,
    color: colors.inkMuted,
  },
  clearLink: {
    ...typography.micro,
    color: colors.crimsonPrimary,
    textTransform: 'uppercase',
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
