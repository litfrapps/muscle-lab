import { useMemo, useRef, useState, useCallback, type ReactNode } from 'react';
import { useFocusEffect, useRouter } from 'expo-router';
import {
  AppState,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  ArrowRight,
  Calculator,
  ChevronRight,
  ListChecks,
  Menu,
  Ruler,
  Timer,
  Trophy,
  X,
} from 'lucide-react-native';
import { Action, AlertDialog, ui } from '@/components/Controls';
import {
  AnimatedDialogCard,
  AnimatedScrim,
  PressScale,
} from '@/components/Motion';
import { MuscleCoverage } from '@/components/MuscleCoverage';
import { RoutineLauncherModal } from '@/components/RoutineLauncherModal';
import { ScreenShell, SectionRail, SurfaceCard } from '@/components/ScreenShell';
import { SessionDetail } from '@/components/SessionDetail';
import { useActiveSession } from '@/data/ActiveSessionProvider';
import { useRepository } from '@/data/RepositoryProvider';
import { useCatalog } from '@/data/useCatalog';
import { sessionVolume } from '@/domain/analytics';
import { convertWeight } from '@/domain/progression';
import type { Routine } from '@/domain/routines';
import {
  formatCompactDuration,
  formatElapsedDuration,
  sessionDisplayTitle,
  summarizeCompletedSession,
} from '@/domain/sessions';
import {
  MUSCLE_GROUPS,
  type Exercise,
  type Session,
  type WeightUnit,
} from '@/domain/types';
import {
  weekSessions,
  weeklyStats,
  effectiveVolume,
  recentPRs,
  lastWorkoutRecap,
  sessionPRsByHistory,
  formatRelativeWorkoutDay,
  roundVolume,
} from '@/domain/volume';
import {
  colors,
  fonts,
  radii,
  spacing,
  touchTargets,
  typography,
} from '@/theme/tokens';
import { triggerLightHaptic, triggerWarningHaptic } from '@/utils/haptics';

const logoMark = require('../../../assets/muscle_lab_logo_transparent.png');
const RECENT_SESSIONS_LIMIT = 3;

function formatVolume(value: number, unit: WeightUnit): string {
  return `${value.toLocaleString(undefined, { maximumFractionDigits: 1 })} ${unit}`;
}

function formatWeeklyVolumeTile(value: number, unit: WeightUnit): string {
  if (value >= 100000) {
    return `${(value / 1000).toFixed(1).replace(/\.0$/, '')}k ${unit}`;
  }
  if (value >= 1000) {
    return `${Math.round(value).toLocaleString()} ${unit}`;
  }
  return formatVolume(value, unit);
}

function formatShortMonthDay(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  });
}

function WeeklyStat({
  label,
  value,
  children,
}: {
  label: string;
  value: string;
  children: ReactNode | ((close: () => void) => ReactNode);
}) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <>
      <PressScale
        scaleDown={0.97}
        accessibilityRole="button"
        accessibilityLabel={label + ', ' + value}
        onPress={() => setOpen(true)}
        style={({ pressed }) => [styles.tile, pressed && styles.tilePressed]}
      >
        <View style={ui.line}>
          <Text
            style={styles.metricValue}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.75}
          >
            {value}
          </Text>
          <ChevronRight size={16} color={colors.crimsonPrimary} />
        </View>
        <Text style={ui.meta}>{label}</Text>
      </PressScale>
      {open &&
        (typeof children === 'function' ? (
          children(close)
        ) : (
          <Modal
            visible
            transparent
            statusBarTranslucent
            animationType="none"
            onRequestClose={close}
          >
            <View style={ui.dialogOverlayAnimated}>
              <AnimatedScrim
                accessibilityLabel={`Close ${label}`}
                onPress={close}
              />
              <AnimatedDialogCard style={styles.statDialog}>
                <View style={styles.statDialogHeader}>
                  <Text style={[ui.title, styles.statDialogTitle]}>
                    {label}
                  </Text>
                  <PressScale
                    scaleDown={0.93}
                    accessibilityRole="button"
                    accessibilityLabel={`Close ${label}`}
                    onPress={close}
                    style={({ pressed }) => [
                      styles.dialogClose,
                      pressed && styles.iconButtonPressed,
                    ]}
                  >
                    <X color={colors.inkSecondary} size={18} strokeWidth={2} />
                  </PressScale>
                </View>
                <ScrollView
                  style={ui.dialogBody}
                  contentContainerStyle={ui.stack}
                  bounces={false}
                  showsVerticalScrollIndicator={false}
                >
                  {children}
                </ScrollView>
              </AnimatedDialogCard>
            </View>
          </Modal>
        ))}
    </>
  );
}

function QuickActionRow({
  icon,
  title,
  subtitle,
  onPress,
}: {
  icon: ReactNode;
  title: string;
  subtitle: string;
  onPress: () => void;
}) {
  return (
    <PressScale
      scaleDown={0.98}
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${subtitle}`}
      onPress={onPress}
      style={({ pressed }) => [
        styles.quickActionCard,
        pressed && styles.tilePressed,
      ]}
    >
      <View style={styles.quickActionIcon}>{icon}</View>
      <View style={styles.quickActionCopy}>
        <Text style={styles.quickActionTitle} numberOfLines={1}>
          {title}
        </Text>
        <Text style={styles.quickActionSub} numberOfLines={1}>
          {subtitle}
        </Text>
      </View>
      <ChevronRight
        color={colors.crimsonPrimary}
        size={18}
        strokeWidth={2.2}
      />
    </PressScale>
  );
}

function WorkoutSummary({
  session,
  catalog,
  unit,
  divided = true,
  onPress,
}: {
  session: Session;
  catalog: ReadonlyMap<string, Exercise>;
  unit: WeightUnit;
  divided?: boolean;
  onPress?: () => void;
}) {
  const { completedSets } = summarizeCompletedSession(session);
  const volume = roundVolume(sessionVolume(session.entries, unit).tonnage);
  const title = sessionDisplayTitle(session, catalog);
  const dateLabel = new Date(session.startedAt).toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  const setCountLabel = `${completedSets} ${completedSets === 1 ? 'set' : 'sets'}`;
  const volumeLabel = volume > 0 ? formatVolume(volume, unit) : null;
  const duration =
    session.durationSeconds === null
      ? null
      : formatElapsedDuration(session.durationSeconds);
  const content = (
    <>
      <View style={[ui.line, styles.sessionHeading]}>
        <Text
          style={[ui.label, styles.sessionTitle]}
          numberOfLines={2}
          accessibilityLabel={title}
        >
          {title}
        </Text>
        <Text style={ui.label}>{setCountLabel}</Text>
      </View>
      <View style={ui.line}>
        <Text style={ui.meta}>{dateLabel}</Text>
        {(volumeLabel || duration) && (
          <View style={styles.sessionMetaRight}>
            {volumeLabel && <Text style={ui.meta}>{volumeLabel}</Text>}
            {duration && (
              <View
                style={styles.duration}
                accessible
                accessibilityLabel={`Duration, ${duration}`}
              >
                <Timer size={14} color={colors.crimsonPrimary} />
                <Text style={ui.meta}>{duration}</Text>
              </View>
            )}
          </View>
        )}
      </View>
    </>
  );

  if (onPress) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Open ${title}, ${dateLabel}, ${setCountLabel}${volumeLabel ? `, ${volumeLabel}` : ''}`}
        onPress={onPress}
        style={({ pressed }) => [
          styles.summary,
          divided && styles.divider,
          pressed && styles.summaryPressed,
        ]}
      >
        {content}
      </Pressable>
    );
  }

  return (
    <View style={[styles.summary, divided && styles.divider]}>{content}</View>
  );
}

export default function HomeScreen() {
  const router = useRouter();
  const { repository, ready } = useRepository();
  const {
    activeSession,
    completedSessions,
    bodyMeasurements,
    settings,
    isSimulated,
    loadSimulatedData,
    setActiveSession,
    dismissLastCompleted,
  } = useActiveSession();

  const catalog = useCatalog();
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(
    null
  );
  const [routines, setRoutines] = useState<Routine[]>([]);
  const [routineModalOpen, setRoutineModalOpen] = useState(false);
  const [routineError, setRoutineError] = useState('');
  const [startingRoutineId, setStartingRoutineId] = useState<string | null>(
    null
  );
  const [loadingSimulated, setLoadingSimulated] = useState(false);
  const [actionAlert, setActionAlert] = useState<{
    title: string;
    message: string;
  } | null>(null);
  const [prsModalOpen, setPrsModalOpen] = useState(false);
  const routineReqIdRef = useRef(0);

  const selectedSession = useMemo(
    () =>
      selectedSessionId
        ? (completedSessions.find((s) => s.id === selectedSessionId) ?? null)
        : null,
    [completedSessions, selectedSessionId]
  );

  const loadRoutines = useCallback(async () => {
    if (!ready) return;
    const reqId = ++routineReqIdRef.current;
    try {
      const list = await repository.listRoutines();
      if (reqId !== routineReqIdRef.current) return;
      setRoutines(list);
      setRoutineError('');
    } catch (err) {
      if (reqId !== routineReqIdRef.current) return;
      setRoutineError(
        err instanceof Error ? err.message : 'Unable to load Routines.'
      );
    }
  }, [ready, repository]);

  const [now, setNow] = useState(() => new Date());
  useFocusEffect(
    useCallback(() => {
      const refresh = () => setNow(new Date());
      refresh();
      void loadRoutines();
      const timer = setInterval(refresh, 60000);
      const sub = AppState.addEventListener('change', (state) => {
        if (state === 'active') refresh();
      });
      return () => {
        clearInterval(timer);
        sub.remove();
      };
    }, [loadRoutines])
  );

  const unit = settings.preferredUnit;
  const week = useMemo(
    () => weekSessions(completedSessions, now),
    [completedSessions, now]
  );
  const {
    workingSets,
    totalVolume,
    byExercise,
    sessions: weeklySessions,
    totalDurationSeconds,
    timedSessions,
  } = useMemo(() => weeklyStats(week, unit), [week, unit]);
  const weeklyVolumeValue = formatWeeklyVolumeTile(totalVolume, unit);
  const weeklyVolumeHeading = week.length
    ? `${formatVolume(totalVolume, unit)} across ${week.length} ${week.length === 1 ? 'session' : 'sessions'}`
    : `${formatVolume(0, unit)} this week`;
  const timeTrainedValue =
    week.length > 0 && timedSessions === 0
      ? '—'
      : formatCompactDuration(totalDurationSeconds);
  const timeTrainedHeading =
    week.length > 0 && timedSessions === 0
      ? 'Duration not recorded this week'
      : timedSessions > 0 && timedSessions < week.length
        ? `${formatCompactDuration(totalDurationSeconds)} across ${timedSessions} of ${week.length} sessions`
        : `${formatCompactDuration(totalDurationSeconds)} across ${week.length} ${week.length === 1 ? 'session' : 'sessions'}`;
  const groups = useMemo(
    () => effectiveVolume(week, catalog),
    [week, catalog]
  );
  const prIndex = useMemo(
    () => sessionPRsByHistory(completedSessions, catalog),
    [completedSessions, catalog]
  );
  const prs = useMemo(
    () => recentPRs(completedSessions, catalog, prIndex),
    [completedSessions, catalog, prIndex]
  );
  const recap = useMemo(
    () => lastWorkoutRecap(completedSessions, catalog, unit, prIndex),
    [completedSessions, catalog, unit, prIndex]
  );
  const recapWhen = recap
    ? formatRelativeWorkoutDay(recap.session.startedAt, now)
    : '';
  const recapDuration =
    recap && recap.durationSeconds !== null
      ? formatCompactDuration(recap.durationSeconds)
      : null;
  const activeCompletedSets = useMemo(
    () =>
      activeSession
        ? activeSession.entries.reduce(
            (sum, entry) =>
              sum + entry.sets.filter((set) => set.completed).length,
            0
          )
        : 0,
    [activeSession]
  );

  const lastRoutineName = useMemo(() => {
    const match = completedSessions.find((s) => s.routineName?.trim());
    return match?.routineName?.trim() ?? null;
  }, [completedSessions]);

  const routineSubtitle = useMemo(() => {
    if (activeSession) {
      return 'Active session running · View routines';
    }
    if (!routines.length) {
      return 'Build reusable templates in Workout';
    }
    const countLabel = `${routines.length} ${routines.length === 1 ? 'routine' : 'routines'}`;
    return lastRoutineName
      ? `${countLabel} · Last: ${lastRoutineName}`
      : countLabel;
  }, [activeSession, routines.length, lastRoutineName]);

  const latestCheckIn = useMemo(() => {
    if (!bodyMeasurements.length) return null;
    return bodyMeasurements.reduce((latest, entry) =>
      Date.parse(entry.measuredAt) > Date.parse(latest.measuredAt)
        ? entry
        : latest
    );
  }, [bodyMeasurements]);

  const bodyCheckInSubtitle = useMemo(() => {
    if (!latestCheckIn) {
      return 'Log weight & anatomical tape guides';
    }
    const datePart = formatShortMonthDay(latestCheckIn.measuredAt);
    if (latestCheckIn.bodyweightKg !== null) {
      const weightVal = convertWeight(
        latestCheckIn.bodyweightKg,
        'kg',
        settings.preferredUnit
      );
      return `Last: ${weightVal} ${settings.preferredUnit} · ${datePart}`;
    }
    return `${bodyMeasurements.length} ${bodyMeasurements.length === 1 ? 'check-in' : 'check-ins'} · ${datePart}`;
  }, [latestCheckIn, bodyMeasurements.length, settings.preferredUnit]);

  const prSubtitle = useMemo(() => {
    if (!prs.length) return 'Beat a prior best to earn a PR';
    const lead = `${prs[0].exerciseName} · ${prs[0].value}`;
    return prs.length > 1 ? `${lead} · +${prs.length - 1}` : lead;
  }, [prs]);

  const recentSessions = useMemo(
    () => completedSessions.slice(0, RECENT_SESSIONS_LIMIT),
    [completedSessions]
  );

  async function handleLoadSimulatedData() {
    if (loadingSimulated || isSimulated) return;
    if (activeSession) {
      triggerWarningHaptic(settings.hapticsEnabled);
      setActionAlert({
        title: 'Active Session in Progress',
        message:
          'Finish or discard your Active Session before loading simulated data.',
      });
      return;
    }
    setLoadingSimulated(true);
    try {
      triggerLightHaptic(settings.hapticsEnabled);
      await loadSimulatedData();
    } catch (err) {
      triggerWarningHaptic(settings.hapticsEnabled);
      setActionAlert({
        title: "Couldn't Load Simulated Data",
        message:
          err instanceof Error
            ? err.message
            : 'Unable to load simulated data.',
      });
    } finally {
      setLoadingSimulated(false);
    }
  }

  function handleOpenRoutineLauncher() {
    setRoutineError('');
    setRoutineModalOpen(true);
    void loadRoutines();
  }

  async function handleStartRoutine(routine: Routine) {
    if (activeSession || startingRoutineId !== null) return;
    setStartingRoutineId(routine.id);
    setRoutineError('');
    try {
      const session = await repository.startActiveSession({ routine });
      dismissLastCompleted();
      setActiveSession(session);
      triggerLightHaptic(settings.hapticsEnabled);
      setRoutineModalOpen(false);
      router.push('/workout');
    } catch (err) {
      triggerWarningHaptic(settings.hapticsEnabled);
      setRoutineError(
        err instanceof Error ? err.message : 'Unable to start Routine.'
      );
    } finally {
      setStartingRoutineId(null);
    }
  }

  function handleOpenHistory() {
    router.push({
      pathname: '/progress',
      params: { segment: 'history', t: String(Date.now()) },
    });
  }

  return (
    <ScreenShell
      headerLeft={
        <View style={styles.brandLockup}>
          <View style={styles.brandMarkFrame}>
            <Image
              source={logoMark}
              style={styles.brandMark}
              resizeMode="contain"
              accessibilityIgnoresInvertColors
            />
          </View>
          <Text accessibilityRole="header" style={styles.brandTitle}>
            MUSCLE LAB
          </Text>
        </View>
      }
      headerRight={
        <PressScale
          scaleDown={0.93}
          accessibilityRole="button"
          accessibilityLabel="Open menu and settings"
          onPress={() => router.push('/settings')}
          style={styles.iconButtonTouch}
        >
          {({ pressed }) => (
            <View
              style={[
                styles.iconButton,
                pressed && styles.iconButtonPressed,
              ]}
            >
              <Menu color={colors.inkPrimary} size={18} strokeWidth={2} />
            </View>
          )}
        </PressScale>
      }
    >
      {recap ? (
        <PressScale
          scaleDown={0.985}
          accessibilityRole="button"
          accessibilityLabel={`Last workout, ${recap.title}, ${recapWhen}, ${recap.volume > 0 ? `${formatWeeklyVolumeTile(recap.volume, unit)} volume, ` : `${recap.exerciseCount} exercises, `}${recap.workingSets} working sets, ${recap.prs.length} ${recap.prs.length === 1 ? 'PR' : 'PRs'}`}
          onPress={() => setSelectedSessionId(recap.session.id)}
          style={({ pressed }) => [
            styles.recapCard,
            pressed && styles.tilePressed,
          ]}
        >
          <View style={styles.recapHeader}>
            <View style={styles.recapHeadingCopy}>
              <Text style={styles.recapKicker} numberOfLines={1}>
                LAST WORKOUT · {recapWhen}
                {recapDuration ? ` · ${recapDuration}` : ''}
              </Text>
              <Text style={styles.recapTitle} numberOfLines={2}>
                {recap.title}
              </Text>
            </View>
            <ChevronRight
              color={colors.crimsonPrimary}
              size={18}
              strokeWidth={2.2}
            />
          </View>

          <View style={styles.recapMetrics}>
            <View style={styles.recapMetricCell}>
              <Text
                style={styles.recapMetricValue}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.75}
              >
                {recap.volume > 0
                  ? formatWeeklyVolumeTile(recap.volume, unit)
                  : String(recap.exerciseCount)}
              </Text>
              <Text style={styles.recapMetricLabel} numberOfLines={1}>
                {recap.volume > 0
                  ? 'Volume'
                  : recap.exerciseCount === 1
                    ? 'Exercise'
                    : 'Exercises'}
              </Text>
            </View>
            <View style={styles.recapMetricDivider} />
            <View style={styles.recapMetricCell}>
              <Text
                style={styles.recapMetricValue}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.75}
              >
                {recap.workingSets}
              </Text>
              <Text style={styles.recapMetricLabel} numberOfLines={1}>
                {recap.workingSets === 1 ? 'Working set' : 'Working sets'}
              </Text>
            </View>
            <View style={styles.recapMetricDivider} />
            <View style={styles.recapMetricCell}>
              <Text
                style={[
                  styles.recapMetricValue,
                  recap.prs.length > 0
                    ? styles.recapMetricGold
                    : styles.recapMetricMuted,
                ]}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.75}
              >
                {recap.prs.length}
              </Text>
              <Text style={styles.recapMetricLabel} numberOfLines={1}>
                {recap.prs.length === 1 ? 'PR' : 'PRs'}
              </Text>
            </View>
          </View>

          {recap.prs.length > 0 ? (
            <View style={styles.recapPrRow}>
              <Trophy color={colors.prGold} size={14} strokeWidth={2.2} />
              <Text style={styles.recapPrText} numberOfLines={1}>
                {recap.prs[0].exerciseName} · {recap.prs[0].value}
              </Text>
              {recap.prs.length > 1 ? (
                <Text style={styles.recapPrMore}>
                  +{recap.prs.length - 1}
                </Text>
              ) : null}
            </View>
          ) : null}
        </PressScale>
      ) : activeSession ? (
        <PressScale
          scaleDown={0.985}
          accessibilityRole="button"
          accessibilityLabel="Resume Active Session"
          onPress={() => router.push('/workout')}
          style={({ pressed }) => [
            styles.recapCard,
            pressed && styles.tilePressed,
          ]}
        >
          <View style={styles.recapHeader}>
            <View style={styles.recapHeadingCopy}>
              <Text style={styles.recapKicker}>ACTIVE SESSION</Text>
              <Text style={styles.recapTitle} numberOfLines={2}>
                {sessionDisplayTitle(activeSession, catalog)}
              </Text>
              <Text style={ui.meta}>
                {activeSession.entries.length}{' '}
                {activeSession.entries.length === 1 ? 'exercise' : 'exercises'}{' '}
                · {activeCompletedSets}{' '}
                {activeCompletedSets === 1 ? 'set' : 'sets'} done · Tap to
                resume
              </Text>
            </View>
            <ChevronRight
              color={colors.crimsonPrimary}
              size={18}
              strokeWidth={2.2}
            />
          </View>
        </PressScale>
      ) : (
        <SurfaceCard label="Your first workout">
          <Text style={ui.body}>
            Tap + below to start logging, bring your history over through CSV
            Import, or preview the app with 12 weeks of simulated data.
          </Text>
          {!isSimulated ? (
            <Action
              label={
                loadingSimulated
                  ? 'Loading Simulated Data…'
                  : 'Load Simulated Data'
              }
              disabled={loadingSimulated}
              onPress={() => void handleLoadSimulatedData()}
            />
          ) : null}
          <Action
            label="Open Settings for CSV Import"
            onPress={() => router.push('/settings')}
          />
        </SurfaceCard>
      )}

      <SectionRail title="This week · Mon–Sun" />
      <View style={styles.statGrid}>
        <View style={styles.statRow}>
          <WeeklyStat label="Weekly volume" value={weeklyVolumeValue}>
            <Text style={ui.label}>{weeklyVolumeHeading}</Text>
            {weeklySessions.length ? (
              weeklySessions.map((item) => {
                const title = sessionDisplayTitle(item.session, catalog);
                const dateLabel = new Date(
                  item.session.startedAt
                ).toLocaleDateString(undefined, {
                  weekday: 'short',
                  month: 'short',
                  day: 'numeric',
                });
                return (
                  <View
                    key={item.session.id}
                    style={styles.volumeSessionBlock}
                  >
                    <View style={[ui.line, styles.sessionHeading]}>
                      <View style={styles.breakdownName}>
                        <Text style={ui.label} numberOfLines={2}>
                          {title}
                        </Text>
                        <Text style={ui.meta}>{dateLabel}</Text>
                      </View>
                      <Text style={ui.label}>
                        {formatVolume(item.volume, unit)}
                      </Text>
                    </View>
                    {item.exercises.length ? (
                      <View style={styles.volumeExerciseList}>
                        {item.exercises.map((ex) => (
                          <View
                            key={ex.exerciseName}
                            style={[ui.line, styles.volumeExerciseRow]}
                          >
                            <Text
                              style={[ui.meta, styles.volumeExerciseName]}
                              numberOfLines={2}
                            >
                              {ex.exerciseName}
                            </Text>
                            <Text style={ui.meta}>
                              {ex.volume > 0
                                ? `${ex.workingSets} ${ex.workingSets === 1 ? 'set' : 'sets'} · ${formatVolume(ex.volume, unit)}`
                                : `${ex.workingSets} ${ex.workingSets === 1 ? 'set' : 'sets'}`}
                            </Text>
                          </View>
                        ))}
                      </View>
                    ) : (
                      <Text style={ui.meta}>Warmup sets only</Text>
                    )}
                  </View>
                );
              })
            ) : (
              <Text style={ui.meta}>
                No workouts logged Monday through Sunday yet.
              </Text>
            )}
            <Text style={ui.meta}>
              Weight × reps across working, failure, and drop sets. Excludes
              warmups.
            </Text>
          </WeeklyStat>
          <WeeklyStat
            label="Muscle coverage"
            value={groups.length + ' / ' + MUSCLE_GROUPS.length}
          >
            {(close) => (
              <MuscleCoverage catalog={catalog} now={now} close={close} />
            )}
          </WeeklyStat>
        </View>
        <View style={styles.statRow}>
          <WeeklyStat label="Working sets" value={String(workingSets)}>
            <Text style={ui.label}>
              {workingSets} {workingSets === 1 ? 'set' : 'sets'} this week
            </Text>
            {Array.from(byExercise, ([name, count]) => (
              <View key={name} style={[ui.line, styles.breakdownRow]}>
                <Text style={[ui.body, styles.breakdownName]}>{name}</Text>
                <Text style={ui.label}>
                  {count} {count === 1 ? 'set' : 'sets'}
                </Text>
              </View>
            ))}
            <Text style={ui.meta}>
              Includes failure sets and drop sets. Excludes warmups and counts
              each set once.
            </Text>
          </WeeklyStat>
          <WeeklyStat label="Time trained" value={timeTrainedValue}>
            <Text style={ui.label}>{timeTrainedHeading}</Text>
            {week.length ? (
              week.map((s) => {
                const dur =
                  s.durationSeconds === null
                    ? '—'
                    : formatElapsedDuration(s.durationSeconds);
                return (
                  <View key={s.id} style={[ui.line, styles.breakdownRow]}>
                    <View style={styles.breakdownName}>
                      <Text style={ui.label} numberOfLines={2}>
                        {sessionDisplayTitle(s, catalog)}
                      </Text>
                      <Text style={ui.meta}>
                        {new Date(s.startedAt).toLocaleDateString(undefined, {
                          weekday: 'short',
                          month: 'short',
                          day: 'numeric',
                        })}
                      </Text>
                    </View>
                    <View style={styles.duration}>
                      <Timer size={14} color={colors.crimsonPrimary} />
                      <Text style={ui.label}>{dur}</Text>
                    </View>
                  </View>
                );
              })
            ) : (
              <Text style={ui.meta}>
                Total duration of completed workouts this week.
              </Text>
            )}
          </WeeklyStat>
        </View>
      </View>

      <SectionRail title="Quick Actions" />
      <View style={styles.quickActionColumn}>
        <QuickActionRow
          icon={
            <ListChecks
              color={colors.crimsonPrimary}
              size={18}
              strokeWidth={2}
            />
          }
          title="Start a Routine"
          subtitle={routineSubtitle}
          onPress={handleOpenRoutineLauncher}
        />
        <QuickActionRow
          icon={
            <Ruler color={colors.crimsonPrimary} size={18} strokeWidth={2} />
          }
          title="Body Check-in"
          subtitle={bodyCheckInSubtitle}
          onPress={() => router.push('/measurements')}
        />
        <QuickActionRow
          icon={
            <Calculator
              color={colors.crimsonPrimary}
              size={18}
              strokeWidth={2}
            />
          }
          title="Plate & 1RM Calculator"
          subtitle={`Interactive barbell & est. 1RM · ${settings.preferredUnit.toUpperCase()}`}
          onPress={() => router.push('/calculators')}
        />
        <QuickActionRow
          icon={
            <Trophy color={colors.crimsonPrimary} size={18} strokeWidth={2} />
          }
          title="Recent Personal Records"
          subtitle={prSubtitle}
          onPress={() => setPrsModalOpen(true)}
        />
      </View>

      {completedSessions.length > 0 ? (
        <>
          <SectionRail title="Recent Completed Sessions" />
          <SurfaceCard>
            {recentSessions.map((s, i) => (
              <WorkoutSummary
                key={s.id}
                session={s}
                catalog={catalog}
                unit={unit}
                divided={i > 0}
                onPress={() => setSelectedSessionId(s.id)}
              />
            ))}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="View all completed sessions in Analytics History"
              onPress={handleOpenHistory}
              style={({ pressed }) => [
                styles.viewAllRow,
                pressed && styles.viewAllPressed,
              ]}
            >
              <Text style={styles.viewAllText}>
                {completedSessions.length > RECENT_SESSIONS_LIMIT
                  ? `View all ${completedSessions.length} sessions`
                  : 'View training history'}
              </Text>
              <ArrowRight
                color={colors.crimsonPrimary}
                size={15}
                strokeWidth={2.2}
              />
            </Pressable>
          </SurfaceCard>
        </>
      ) : null}

      <RoutineLauncherModal
        visible={routineModalOpen}
        routines={routines}
        activeSession={activeSession}
        loadingError={routineError || undefined}
        startingId={startingRoutineId}
        onClose={() => {
          if (startingRoutineId === null) {
            setRoutineModalOpen(false);
          }
        }}
        onStartRoutine={(routine) => void handleStartRoutine(routine)}
        onResumeActiveSession={() => {
          setRoutineModalOpen(false);
          router.push('/workout');
        }}
        onOpenWorkoutTab={() => {
          setRoutineModalOpen(false);
          router.push('/workout');
        }}
      />

      {prsModalOpen && (
        <Modal
          visible
          transparent
          statusBarTranslucent
          animationType="none"
          onRequestClose={() => setPrsModalOpen(false)}
        >
          <View style={ui.dialogOverlayAnimated}>
            <AnimatedScrim
              accessibilityLabel="Close Recent Personal Records"
              onPress={() => setPrsModalOpen(false)}
            />
            <AnimatedDialogCard style={styles.statDialog}>
              <View style={styles.statDialogHeader}>
                <Text
                  accessibilityRole="header"
                  style={[ui.title, styles.statDialogTitle]}
                >
                  Recent Personal Records
                </Text>
                <PressScale
                  scaleDown={0.93}
                  accessibilityRole="button"
                  accessibilityLabel="Close Recent Personal Records"
                  onPress={() => setPrsModalOpen(false)}
                  style={({ pressed }) => [
                    styles.dialogClose,
                    pressed && styles.iconButtonPressed,
                  ]}
                >
                  <X color={colors.inkSecondary} size={18} strokeWidth={2} />
                </PressScale>
              </View>
              <ScrollView
                style={ui.dialogBody}
                contentContainerStyle={ui.stack}
                bounces={false}
                showsVerticalScrollIndicator={false}
              >
                {prs.length ? (
                  prs.map((pr, i) => (
                    <View
                      key={pr.setId}
                      style={[ui.line, i > 0 && styles.divider]}
                    >
                      <View style={styles.recordDetails}>
                        <Text style={ui.label}>{pr.exerciseName}</Text>
                        <Text style={ui.meta}>{pr.kind}</Text>
                      </View>
                      <Text style={[ui.title, styles.recordValue]}>
                        {pr.value}
                      </Text>
                    </View>
                  ))
                ) : (
                  <Text style={ui.meta}>
                    Beat your previous best on an exercise to earn a PR. Warmups
                    don’t count.
                  </Text>
                )}
              </ScrollView>
            </AnimatedDialogCard>
          </View>
        </Modal>
      )}

      {selectedSession && (
        <SessionDetail
          session={selectedSession}
          catalog={catalog}
          close={() => setSelectedSessionId(null)}
        />
      )}

      <AlertDialog
        visible={actionAlert !== null}
        title={actionAlert?.title ?? ''}
        message={actionAlert?.message ?? ''}
        onDismiss={() => setActionAlert(null)}
      />
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  brandLockup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  // Crops transparent adaptive-icon padding in logoMark so the red M (~17.3px) matches brandTitle's 25px cap height (~17.5px).
  brandMarkFrame: {
    width: 32,
    height: 18,
    overflow: 'hidden',
    position: 'relative',
    marginTop: 1,
  },
  brandMark: {
    position: 'absolute',
    width: 52,
    height: 52,
    left: -10,
    top: -17,
  },
  brandTitle: {
    fontFamily: fonts.displayBold,
    fontSize: 25,
    lineHeight: 25,
    letterSpacing: 0.5,
    includeFontPadding: false,
    color: colors.inkPrimary,
  },
  iconButtonTouch: {
    width: touchTargets.minimum,
    height: touchTargets.minimum,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: -4,
  },
  iconButton: {
    width: 36,
    height: 36,
    borderRadius: radii.input,
    backgroundColor: colors.surfaceCard,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconButtonPressed: {
    backgroundColor: colors.surfaceInteractive,
  },
  recapCard: {
    backgroundColor: colors.surfaceCard,
    borderColor: colors.borderSubtle,
    borderWidth: 1,
    borderRadius: radii.card,
    padding: spacing.card,
    gap: spacing.md,
  },
  recapHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  recapHeadingCopy: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  recapKicker: {
    ...typography.micro,
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    color: colors.inkSecondary,
    fontVariant: ['tabular-nums'],
  },
  recapTitle: {
    fontFamily: fonts.displayBold,
    fontSize: 24,
    lineHeight: 27,
    letterSpacing: 0.48,
    textTransform: 'uppercase',
    color: colors.inkPrimary,
  },
  recapMetrics: {
    flexDirection: 'row',
    alignItems: 'stretch',
    backgroundColor: colors.surfaceRecessed,
    borderColor: colors.borderSubtle,
    borderWidth: 1,
    borderRadius: radii.input,
    paddingVertical: spacing.sm + 2,
  },
  recapMetricCell: {
    flex: 1,
    minWidth: 0,
    paddingHorizontal: spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  recapMetricDivider: {
    width: 1,
    backgroundColor: colors.borderSubtle,
    marginVertical: 2,
  },
  recapMetricValue: {
    fontFamily: fonts.displayBold,
    fontSize: 22,
    lineHeight: 25,
    letterSpacing: 0.22,
    fontVariant: ['tabular-nums'],
    color: colors.inkPrimary,
  },
  recapMetricGold: {
    color: colors.prGold,
  },
  recapMetricMuted: {
    color: colors.inkMuted,
  },
  recapMetricLabel: {
    ...typography.meta,
    fontSize: 11,
    lineHeight: 14,
    color: colors.inkSecondary,
  },
  recapPrRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingTop: spacing.xs,
    borderTopWidth: 1,
    borderTopColor: colors.borderSubtle,
  },
  recapPrText: {
    flex: 1,
    minWidth: 0,
    ...typography.meta,
    color: colors.inkPrimary,
    fontVariant: ['tabular-nums'],
  },
  recapPrMore: {
    ...typography.micro,
    color: colors.prGold,
    fontVariant: ['tabular-nums'],
  },
  statGrid: {
    gap: spacing.sm,
  },
  statRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  tile: {
    flex: 1,
    minHeight: 72,
    justifyContent: 'center',
    backgroundColor: colors.surfaceCard,
    borderColor: colors.borderSubtle,
    borderWidth: 1,
    borderRadius: radii.control,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.md,
    gap: spacing.xs,
  },
  tilePressed: {
    backgroundColor: colors.surfaceInteractive,
    borderColor: colors.borderStrong,
  },
  metricValue: {
    flex: 1,
    ...typography.metricLarge,
    color: colors.inkPrimary,
  },
  quickActionColumn: {
    gap: spacing.sm,
  },
  quickActionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 60,
    backgroundColor: colors.surfaceCard,
    borderColor: colors.borderSubtle,
    borderWidth: 1,
    borderRadius: radii.control,
    paddingVertical: spacing.sm + 2,
    paddingHorizontal: spacing.md,
  },
  quickActionIcon: {
    width: 38,
    height: 38,
    borderRadius: radii.input,
    backgroundColor: colors.surfaceElevated,
    borderColor: colors.borderStrong,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  quickActionCopy: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  quickActionTitle: {
    fontFamily: fonts.displaySemiBold,
    fontSize: 15,
    lineHeight: 18,
    letterSpacing: 0.75,
    textTransform: 'uppercase',
    color: colors.inkPrimary,
  },
  quickActionSub: {
    ...typography.meta,
    color: colors.inkSecondary,
    fontVariant: ['tabular-nums'],
  },
  statDialog: {
    backgroundColor: colors.surfaceCard,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    width: '100%',
    maxWidth: 420,
    maxHeight: '80%',
    alignSelf: 'center',
    padding: spacing.card,
    gap: spacing.md,
  },
  statDialogHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  statDialogTitle: {
    flex: 1,
  },
  dialogClose: {
    width: touchTargets.minimum,
    height: touchTargets.minimum,
    borderRadius: radii.control,
    backgroundColor: colors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  breakdownRow: {
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderColor: colors.borderSubtle,
    justifyContent: 'space-between',
  },
  breakdownName: {
    flex: 1,
    gap: 2,
  },
  volumeSessionBlock: {
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderColor: colors.borderSubtle,
    gap: spacing.sm,
  },
  volumeExerciseList: {
    backgroundColor: colors.surfaceRecessed,
    borderRadius: radii.input,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    gap: spacing.xs + 2,
  },
  volumeExerciseRow: {
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  volumeExerciseName: {
    flex: 1,
    color: colors.inkPrimary,
  },
  divider: {
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderColor: colors.borderSubtle,
  },
  recordDetails: {
    flexGrow: 1,
    flexBasis: 120,
    gap: spacing.xs,
  },
  recordValue: {
    color: colors.prGold,
    marginLeft: 'auto',
    maxWidth: '100%',
    textAlign: 'right',
  },
  summary: {
    gap: spacing.xs,
  },
  summaryPressed: {
    opacity: 0.72,
  },
  sessionHeading: {
    alignItems: 'flex-start',
  },
  sessionTitle: {
    flex: 1,
  },
  sessionMetaRight: {
    flexDirection: 'row',
    alignItems: 'center',
    marginLeft: 'auto',
    gap: spacing.sm,
  },
  duration: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  viewAllRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: touchTargets.minimum,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.borderSubtle,
  },
  viewAllPressed: {
    opacity: 0.72,
  },
  viewAllText: {
    ...typography.bodyStrong,
    fontSize: 13,
    color: colors.inkSecondary,
    fontVariant: ['tabular-nums'],
  },
});
