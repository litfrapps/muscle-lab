import { useMemo, useState, useCallback, type ReactNode } from 'react';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCatalog } from '@/data/useCatalog';
import { SessionDetail } from '@/components/SessionDetail';
import { Action, ui } from '@/components/Controls';
import { MuscleCoverage } from '@/components/MuscleCoverage';
import { MUSCLE_GROUPS, type Exercise, type Session } from '@/domain/types';
import {
  weekSessions,
  weeklyStats,
  effectiveVolume,
  recentPRs,
} from '@/domain/volume';
import {
  formatCompactDuration,
  formatElapsedDuration,
  sessionDisplayTitle,
  summarizeCompletedSession,
} from '@/domain/sessions';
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
import { ArrowRight, ChevronRight, Play, Menu, Timer, X } from 'lucide-react-native';
import { ScreenShell, SectionRail, SurfaceCard } from '@/components/ScreenShell';
import { useActiveSession } from '@/data/ActiveSessionProvider';
import {
  colors,
  fonts,
  radii,
  spacing,
  touchTargets,
  typography,
} from '@/theme/tokens';

const RECENT_SESSIONS_LIMIT = 3;
const logoMark = require('../../../assets/muscle_lab_logo_transparent.png');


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
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label + ', ' + value}
        onPress={() => setOpen(true)}
        style={({ pressed }) => [styles.tile, pressed && styles.tilePressed]}
      >
        <View style={ui.line}>
          <Text style={styles.metricValue}>{value}</Text>
          <ChevronRight size={16} color={colors.crimsonPrimary} />
        </View>
        <Text style={ui.meta}>{label}</Text>
      </Pressable>
      {open &&
        (typeof children === 'function' ? (
          children(close)
        ) : (
          <Modal
            visible
            transparent
            statusBarTranslucent
            animationType="fade"
            onRequestClose={close}
          >
            <View style={ui.dialogOverlay}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Close ${label}`}
                onPress={close}
                style={StyleSheet.absoluteFill}
              />
              <View accessibilityViewIsModal style={styles.statDialog}>
                <View style={styles.statDialogHeader}>
                  <Text style={[ui.title, styles.statDialogTitle]}>
                    {label}
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Close ${label}`}
                    onPress={close}
                    style={({ pressed }) => [
                      styles.dialogClose,
                      pressed && styles.iconButtonPressed,
                    ]}
                  >
                    <X color={colors.inkSecondary} size={18} strokeWidth={2} />
                  </Pressable>
                </View>
                <ScrollView
                  style={ui.dialogBody}
                  contentContainerStyle={ui.stack}
                  bounces={false}
                  showsVerticalScrollIndicator={false}
                >
                  {children}
                </ScrollView>
              </View>
            </View>
          </Modal>
        ))}
    </>
  );
}

function WorkoutSummary({
  session,
  catalog,
  divided = true,
  onPress,
}: {
  session: Session;
  catalog: ReadonlyMap<string, Exercise>;
  divided?: boolean;
  onPress?: () => void;
}) {
  const { completedSets } = summarizeCompletedSession(session);
  const title = sessionDisplayTitle(session, catalog);
  const dateLabel = new Date(session.startedAt).toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  const setCountLabel = `${completedSets} ${completedSets === 1 ? 'set' : 'sets'}`;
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
    </>
  );

  if (onPress) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Open ${title}, ${dateLabel}, ${setCountLabel}`}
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
  const { activeSession, completedSessions, startEmptySession } =
    useActiveSession();

  const catalog = useCatalog();
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(
    null
  );
  const selectedSession = useMemo(
    () =>
      selectedSessionId
        ? (completedSessions.find((s) => s.id === selectedSessionId) ?? null)
        : null,
    [completedSessions, selectedSessionId]
  );

  const recentSessions = useMemo(
    () => completedSessions.slice(0, RECENT_SESSIONS_LIMIT),
    [completedSessions]
  );

  function handleOpenHistory() {
    router.push({
      pathname: '/progress',
      params: { segment: 'history', t: String(Date.now()) },
    });
  }

  const [now, setNow] = useState(() => new Date());
  useFocusEffect(
    useCallback(() => {
      const refresh = () => setNow(new Date());
      refresh();
      const timer = setInterval(refresh, 60000);
      const sub = AppState.addEventListener('change', (state) => {
        if (state === 'active') refresh();
      });
      return () => {
        clearInterval(timer);
        sub.remove();
      };
    }, [])
  );
  const week = weekSessions(completedSessions, now);
  const { days, workingSets, byExercise, totalDurationSeconds, timedSessions } =
    weeklyStats(week);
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
  const groups = effectiveVolume(week, catalog);
  const workoutLabel = activeSession ? 'Resume Workout' : 'Start Workout';
  const todayLabel = now.toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });
  const prs = useMemo(
    () => recentPRs(completedSessions, catalog),
    [completedSessions, catalog]
  );

  async function handlePrimaryAction() {
    try {
      if (!activeSession) {
        await startEmptySession();
      }
      router.push('/workout');
    } catch {
      router.push('/workout');
    }
  }

  return (
    <ScreenShell
      title="MUSCLE LAB"
      headerLeft={
        <Image
          source={logoMark}
          style={styles.brandMark}
          resizeMode="contain"
          accessibilityIgnoresInvertColors
        />
      }
      headerRight={
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Open menu and settings"
          onPress={() => router.push('/settings')}
          style={({ pressed }) => [
            styles.iconButton,
            pressed && styles.iconButtonPressed,
          ]}
        >
          <Menu color={colors.inkPrimary} size={20} strokeWidth={2} />
        </Pressable>
      }
    >
      <SurfaceCard>
        <View style={styles.welcomeCopy}>
          <Text style={styles.welcomeHeading}>TRAIN SMARTER. BUILD MORE.</Text>
          <Text style={styles.welcomeSub}>
            Your progress matters. Let’s keep building.
          </Text>
          <Text style={styles.welcomeDate}>{todayLabel}</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={workoutLabel}
          onPress={() => void handlePrimaryAction()}
          style={({ pressed }) => [
            styles.primaryCta,
            pressed && styles.primaryCtaPressed,
          ]}
        >
          <View style={styles.primaryCtaLeft}>
            <Play
              color={colors.obsidianGround}
              fill={colors.obsidianGround}
              size={18}
              strokeWidth={2}
            />
            <Text style={styles.primaryCtaText}>{workoutLabel}</Text>
          </View>
          <ChevronRight
            color={colors.obsidianGround}
            size={20}
            strokeWidth={2.4}
          />
        </Pressable>
      </SurfaceCard>

      <SectionRail title="This week · Mon–Sun" />
      <SurfaceCard>
        <View style={styles.statRow}>
          <WeeklyStat label="Training days" value={days + ' / 7'}>
            <Text style={ui.label}>
              {week.length} {week.length === 1 ? 'workout' : 'workouts'} this
              week
            </Text>
            {week.length ? (
              week.map((s) => <WorkoutSummary key={s.id} session={s} catalog={catalog} />)
            ) : (
              <Text style={ui.meta}>
                No workouts logged Monday through Sunday yet.
              </Text>
            )}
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
          <WeeklyStat
            label="Time trained"
            value={timeTrainedValue}
          >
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
      </SurfaceCard>

      {!completedSessions.length ? (
        <>
          <SectionRail title="Your first workout" />
          <SurfaceCard>
            <Text style={ui.body}>
              {workoutLabel} above or bring your history over through CSV
              Import.
            </Text>
            <Action
              label="Open Settings for CSV Import"
              onPress={() => router.push('/settings')}
            />
          </SurfaceCard>
        </>
      ) : (
        <>
          <SectionRail title="Recent Personal Records" />
          <SurfaceCard>
            {prs.length ? (
              prs.map((pr, i) => (
                <View key={pr.setId} style={[ui.line, i > 0 && styles.divider]}>
                  <View style={styles.recordDetails}>
                    <Text style={ui.label}>{pr.exerciseName}</Text>
                    <Text style={ui.meta}>{pr.kind}</Text>
                  </View>
                  <Text style={[ui.title, styles.recordValue]}>{pr.value}</Text>
                </View>
              ))
            ) : (
              <Text style={ui.meta}>
                Beat your previous best on an exercise to earn a PR. Warmups
                don’t count.
              </Text>
            )}
          </SurfaceCard>

          <SectionRail title="Recent Completed Sessions" />
          <SurfaceCard>
            {recentSessions.map((s, i) => (
              <WorkoutSummary
                key={s.id}
                session={s}
                catalog={catalog}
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
      )}
      {selectedSession && (
        <SessionDetail
          session={selectedSession}
          catalog={catalog}
          close={() => setSelectedSessionId(null)}
        />
      )}

    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  brandMark: {
    width: 36,
    height: 36,
  },
  iconButton: {
    width: touchTargets.minimum,
    height: touchTargets.minimum,
    borderRadius: radii.control,
    backgroundColor: colors.surfaceCard,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconButtonPressed: {
    backgroundColor: colors.surfaceInteractive,
  },
  welcomeCopy: {
    gap: spacing.xs,
  },
  welcomeHeading: {
    fontFamily: fonts.displayBold,
    fontSize: 26,
    lineHeight: 28,
    letterSpacing: 0.52,
    textTransform: 'uppercase',
    color: colors.inkPrimary,
  },
  welcomeSub: {
    ...typography.body,
    color: colors.inkSecondary,
  },
  welcomeDate: {
    ...typography.meta,
    color: colors.inkMuted,
    marginTop: 2,
  },
  primaryCta: {
    minHeight: touchTargets.primaryCta,
    borderRadius: radii.control,
    backgroundColor: colors.crimsonPrimary,
    paddingHorizontal: spacing.card,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  primaryCtaPressed: {
    backgroundColor: colors.crimsonPressed,
  },
  primaryCtaLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  primaryCtaText: {
    ...typography.ctaLabel,
    color: colors.obsidianGround,
  },
  statRow: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  tile: {
    flex: 1,
    minHeight: touchTargets.primaryCta,
    justifyContent: 'center',
    backgroundColor: colors.surfaceElevated,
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
  duration: {
    flexDirection: 'row',
    alignItems: 'center',
    marginLeft: 'auto',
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
