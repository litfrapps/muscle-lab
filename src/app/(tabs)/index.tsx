import { useMemo, useState, useCallback, type ReactNode } from 'react';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCatalog } from '@/data/useCatalog';
import { Action, Sheet, ui } from '@/components/Controls';
import { MuscleCoverage } from '@/components/MuscleCoverage';
import { MUSCLE_GROUPS, type Session } from '@/domain/types';
import {
  weekSessions,
  weeklyStats,
  effectiveVolume,
  recentPRs,
} from '@/domain/volume';
import {
  formatElapsedDuration,
  summarizeCompletedSession,
} from '@/domain/sessions';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { ChevronRight, Play, Settings, Timer } from 'lucide-react-native';
import { ScreenShell, SurfaceCard } from '@/components/ScreenShell';
import { useActiveSession } from '@/data/ActiveSessionProvider';
import {
  colors,
  radii,
  spacing,
  touchTargets,
  typography,
} from '@/theme/tokens';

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
        style={({ pressed }) => [styles.tile, pressed && styles.iconButtonPressed]}
      >
        <View style={ui.line}>
          <Text style={styles.metricValue}>{value}</Text>
          <ChevronRight size={16} color={colors.inkSecondary} />
        </View>
        <Text style={ui.meta}>{label}</Text>
      </Pressable>
      {open && (typeof children === 'function' ? children(close) :
        <Sheet title={label} close={close}>{children}</Sheet>
      )}
    </>
  );
}

function WorkoutSummary({
  session,
  divided = true,
}: {
  session: Session;
  divided?: boolean;
}) {
  const { completedSets } = summarizeCompletedSession(session);
  const title =
    session.routineName ||
    session.entries.map((entry) => entry.exerciseName).join(' · ') ||
    'Workout';
  const duration = session.durationSeconds === null
    ? null
    : formatElapsedDuration(session.durationSeconds);
  return (
    <View style={[styles.summary, divided && styles.divider]}>
      <View style={[ui.line, styles.sessionHeading]}>
        <Text
          style={[ui.label, styles.sessionTitle]}
          numberOfLines={2}
          accessibilityLabel={title}
        >
          {title}
        </Text>
        <Text style={ui.label}>
          {completedSets} {completedSets === 1 ? 'set' : 'sets'}
        </Text>
      </View>
      <View style={ui.line}>
        <Text style={ui.meta}>
          {new Date(session.startedAt).toLocaleDateString(undefined, {
            weekday: 'short', month: 'short', day: 'numeric', year: 'numeric',
          })}
        </Text>
        {duration && (
          <View style={styles.duration} accessible accessibilityLabel={`Duration, ${duration}`}>
            <Timer size={14} color={colors.inkSecondary} />
            <Text style={ui.meta}>{duration}</Text>
          </View>
        )}
      </View>
    </View>
  );
}

export default function HomeScreen() {
  const router = useRouter();
  const { activeSession, completedSessions, startEmptySession } =
    useActiveSession();

  const catalog = useCatalog();
  const [now, setNow] = useState(() => new Date());
  useFocusEffect(
    useCallback(() => {
      const refresh = () => setNow(new Date());
      refresh();
      const timer = setInterval(refresh, 60000);
      return () => clearInterval(timer);
    }, [])
  );
  const week = weekSessions(completedSessions, now);
  const { days, workingSets, byExercise } = weeklyStats(week);
  const groups = effectiveVolume(week, catalog);
  const workoutLabel = activeSession ? 'Resume Workout' : 'Start Workout';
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
      subtitle={now.toLocaleDateString(undefined, {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
      })}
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
          accessibilityLabel="Open Settings"
          onPress={() => router.push('/settings')}
          style={({ pressed }) => [
            styles.iconButton,
            pressed && styles.iconButtonPressed,
          ]}
        >
          <Settings color={colors.inkPrimary} size={20} strokeWidth={2} />
        </Pressable>
      }
    >
      <SurfaceCard label="This week · Mon–Sun">
        <View style={styles.statRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={workoutLabel}
            onPress={() => void handlePrimaryAction()}
            style={({ pressed }) => [
              styles.tile,
              styles.primaryCta,
              pressed && styles.primaryCtaPressed,
            ]}
          >
            <Play color={colors.obsidianGround} size={24} strokeWidth={2.4} />
            <Text style={styles.primaryCtaText}>{workoutLabel}</Text>
          </Pressable>
          <WeeklyStat label="Training days" value={days + ' / 7'}>
            <Text style={ui.label}>
              {week.length} {week.length === 1 ? 'workout' : 'workouts'} this week
            </Text>
            {week.map((s) => <WorkoutSummary key={s.id} session={s} />)}
          </WeeklyStat>
        </View>
        <View style={styles.statRow}>
          <WeeklyStat
            label="Muscle coverage"
            value={groups.length + ' / ' + MUSCLE_GROUPS.length}
          >
            {close => <MuscleCoverage catalog={catalog} now={now} close={close} />}
          </WeeklyStat>
          <WeeklyStat label="Working sets" value={String(workingSets)}>
            <Text style={ui.label}>
              {workingSets} {workingSets === 1 ? 'set' : 'sets'} this week
            </Text>
            {Array.from(byExercise, ([name, count]) => (
              <Text key={name} style={ui.body}>{name} · {count}</Text>
            ))}
            <Text style={ui.meta}>
              Includes failure sets and drop sets. Excludes warmups and counts
              each set once.
            </Text>
          </WeeklyStat>
        </View>
      </SurfaceCard>

      {!completedSessions.length ? (
        <SurfaceCard label="Your first workout">
          <Text style={ui.body}>
            {workoutLabel} above or bring your history over through Legacy Import.
          </Text>
          <Action
            label="Open Settings for Legacy Import"
            onPress={() => router.push('/settings')}
          />
        </SurfaceCard>
      ) : (
        <>
          <SurfaceCard label="Recent Personal Records">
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
                Beat your previous best on an exercise to earn a PR. Warmups don’t count.
              </Text>
            )}
          </SurfaceCard>
          <SurfaceCard label="Recent Completed Sessions">
            {completedSessions.slice(0, 5).map((s, i) => (
              <WorkoutSummary key={s.id} session={s} divided={i > 0} />
            ))}
          </SurfaceCard>
        </>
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
  primaryCta: {
    backgroundColor: colors.crimsonPrimary,
    alignItems: 'center',
  },
  primaryCtaPressed: {
    backgroundColor: colors.crimsonPressed,
  },
  primaryCtaText: {
    ...typography.ctaLabel,
    color: colors.obsidianGround,
    textAlign: 'center',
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
    borderRadius: radii.control,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.sm,
    gap: spacing.xs,
  },
  metricValue: {
    flex: 1,
    ...typography.metricLarge,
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
});
