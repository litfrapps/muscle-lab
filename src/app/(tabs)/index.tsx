import { useMemo, useState, useCallback, type ReactNode } from 'react';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCatalog } from '@/data/useCatalog';
import { Action, Sheet, ui } from '@/components/Controls';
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
import { ChevronRight, Play, Settings } from 'lucide-react-native';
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
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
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
      {open && (
        <Sheet title={label} close={() => setOpen(false)}>
          {children}
        </Sheet>
      )}
    </>
  );
}

function WorkoutSummary({ session }: { session: Session }) {
  const { completedSets } = summarizeCompletedSession(session);
  return (
    <View style={styles.summary}>
      <Text style={ui.label}>
        {session.routineName ||
          session.entries.map((e) => e.exerciseName).join(' · ')}
      </Text>
      <Text style={ui.meta}>
        {new Date(session.startedAt).toLocaleDateString(undefined, {
          weekday: 'short', month: 'short', day: 'numeric', year: 'numeric',
        })} · {formatElapsedDuration(session.durationSeconds ?? 0)} ·{' '}
        {completedSets} {completedSets === 1 ? 'Set' : 'Sets'}
      </Text>
    </View>
  );
}

export default function HomeScreen() {
  const router = useRouter();
  const { activeSession, completedSessions, startEmptySession } =
    useActiveSession();

  const catalog = useCatalog();
  const [now, setNow] = useState(() => new Date());
  const [expanded, expand] = useState('');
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
  const untrained = MUSCLE_GROUPS.filter(
    (muscle) => !groups.some(({ group }) => group === muscle)
  );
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
            <Text style={ui.label}>Trained this week</Text>
            <Text style={ui.body}>
              {groups.map(({ group }) => group).join(', ') || 'None yet'}
            </Text>
            <Text style={ui.label}>No sets this week</Text>
            <Text style={ui.body}>{untrained.join(', ') || 'None'}</Text>
            <Text style={ui.meta}>
              Each working set counts as 1 set for the primary muscle and ½ for
              each secondary muscle.
            </Text>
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
          <SurfaceCard label="Effective Volume">
            {!groups.length && (
              <Text style={ui.meta}>No qualifying Sets this week.</Text>
            )}
            {groups.map(({ group, total, details }) => (
              <View key={group} style={ui.stack}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={group + ' Effective Volume'}
                  accessibilityState={{ expanded: expanded === group }}
                  style={styles.group}
                  onPress={() => expand(expanded === group ? '' : group)}
                >
                  <View style={ui.line}>
                    <Text style={[ui.label, { flex: 1 }]}>{group}</Text>
                    <Text style={ui.label}>
                      {total} {total === 1 ? 'Set' : 'Sets'}{' '}
                      {expanded === group ? '−' : '+'}
                    </Text>
                  </View>
                  <View style={styles.track}>
                    <View
                      style={[
                        styles.fill,
                        {
                          width: ((100 * total) / groups[0].total +
                            '%') as `${number}%`,
                        },
                      ]}
                    />
                  </View>
                </Pressable>
                {expanded === group &&
                  Array.from(details, ([name, count]) => (
                    <Text style={ui.meta} key={name}>
                      {name} · {count} {count === 1 ? 'Set' : 'Sets'}
                    </Text>
                  ))}
              </View>
            ))}
          </SurfaceCard>
          <SurfaceCard label="Recent Personal Records">
            {prs.length ? (
              prs.map((pr, i) => (
                <Text style={[ui.body, { color: colors.prGold }]} key={i}>
                  {pr}
                </Text>
              ))
            ) : (
              <Text style={ui.meta}>
                Beat a prior qualifying Set to earn a PR.
              </Text>
            )}
          </SurfaceCard>
          <SurfaceCard label="Recent Completed Sessions">
            {completedSessions.slice(0, 5).map((s) => (
              <WorkoutSummary key={s.id} session={s} />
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
  group: {
    minHeight: touchTargets.minimum,
    justifyContent: 'center',
    gap: spacing.sm,
  },
  track: {
    height: spacing.sm,
    backgroundColor: colors.surfaceInteractive,
    borderRadius: radii.bar,
    overflow: 'hidden',
  },
  fill: { height: spacing.sm, backgroundColor: colors.crimsonPrimary },
  summary: {
    gap: spacing.xs,
    paddingVertical: spacing.sm,
    borderTopWidth: 1,
    borderColor: colors.borderStrong,
  },
});
