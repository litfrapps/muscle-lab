import { useMemo, useState, useCallback } from 'react';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCatalog } from '@/data/useCatalog';
import { Action, ui } from '@/components/Controls';
import { weekSessions, effectiveVolume, recentPRs } from '@/domain/volume';
import {
  formatElapsedDuration,
  summarizeCompletedSession,
} from '@/domain/sessions';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { Play, Settings } from 'lucide-react-native';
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
  const days = new Set(week.map((s) => new Date(s.startedAt).toDateString()))
    .size;
  const groups = effectiveVolume(week, catalog);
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
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={
          activeSession ? 'Resume Active Session' : 'Start Session'
        }
        onPress={() => void handlePrimaryAction()}
        style={({ pressed }) => [
          styles.primaryCta,
          pressed && styles.primaryCtaPressed,
        ]}
      >
        <Play color={colors.obsidianGround} size={18} strokeWidth={2.4} />
        <Text style={styles.primaryCtaText}>
          {activeSession ? 'RESUME ACTIVE SESSION' : 'START SESSION'}
        </Text>
      </Pressable>

      {!completedSessions.length ? (
        <SurfaceCard label="Your first Session">
          <Text style={ui.body}>
            Start above or bring your history over through Legacy Import.
          </Text>
          <Action
            label="Open Settings for Legacy Import"
            onPress={() => router.push('/settings')}
          />
        </SurfaceCard>
      ) : (
        <>
          <SurfaceCard label="This week · Mon–Sun">
            <View style={styles.statRow}>
              <View style={styles.statBlock}>
                <Text style={styles.metricValue}>{week.length}</Text>
                <Text style={styles.statCaption}>
                  {week.length === 1
                    ? 'Completed Session'
                    : 'Completed Sessions'}
                </Text>
              </View>
              <View style={styles.statBlock}>
                <Text style={styles.metricValue}>{days} / 7</Text>
                <Text style={styles.statCaption}>Training days</Text>
              </View>
            </View>
          </SurfaceCard>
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
            {completedSessions.slice(0, 5).map((s) => {
              const setCount = summarizeCompletedSession(s).completedSets;
              return (
                <View key={s.id} style={styles.summary}>
                  <Text style={ui.label}>
                    {s.routineName ||
                      s.entries.map((e) => e.exerciseName).join(' · ')}
                  </Text>
                  <Text style={ui.meta}>
                    {new Date(s.startedAt).toLocaleDateString()} ·{' '}
                    {formatElapsedDuration(s.durationSeconds ?? 0)} ·{' '}
                    {setCount} {setCount === 1 ? 'Set' : 'Sets'}
                  </Text>
                </View>
              );
            })}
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
    minHeight: touchTargets.primaryCta,
    borderRadius: radii.control,
    backgroundColor: colors.crimsonPrimary,
    paddingHorizontal: spacing.card,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  primaryCtaPressed: {
    borderColor: colors.inkPrimary,
    borderWidth: 1,
  },
  primaryCtaText: {
    ...typography.ctaLabel,
    color: colors.obsidianGround,
  },
  statRow: {
    flexDirection: 'row',
    gap: spacing.card,
  },
  statBlock: {
    flex: 1,
    backgroundColor: colors.surfaceElevated,
    borderRadius: radii.control,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    padding: spacing.md,
    gap: spacing.xs,
  },
  metricValue: {
    ...typography.metricLarge,
    color: colors.inkPrimary,
  },
  statCaption: {
    ...typography.meta,
    color: colors.inkSecondary,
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
