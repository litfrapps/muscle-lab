import { useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, {
  FadeIn,
  FadeInDown,
  FadeOut,
  useReducedMotion,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CheckCircle2, Play, X } from 'lucide-react-native';
import { ActiveSessionView } from '@/components/ActiveSessionView';
import { AlertDialog } from '@/components/Controls';
import { AnimatedNumber, ChoreoBlock, PressScale } from '@/components/Motion';
import { Routines } from '@/components/Routines';
import { useActiveSession } from '@/data/ActiveSessionProvider';
import { useRepository } from '@/data/RepositoryProvider';
import { mergeExerciseCatalog } from '@/domain/exercises';
import {
  formatElapsedDuration,
  summarizeCompletedSession,
} from '@/domain/sessions';
import type { CustomExerciseInput, Exercise } from '@/domain/types';
import { MOTION_DURATION, MOTION_EASING } from '@/theme/motion';
import {
  colors,
  radii,
  spacing,
  touchTargets,
  typography,
} from '@/theme/tokens';

const SUMMARY_ENTER = FadeInDown.duration(250).easing(MOTION_EASING.easeOut);
const SUMMARY_REDUCED_ENTER = FadeIn.duration(MOTION_DURATION.reducedFade);
const SUMMARY_EXIT = FadeOut.duration(160);

export default function WorkoutScreen() {
  const reduced = useReducedMotion();
  const { repository, ready } = useRepository();
  const {
    activeSession,
    sessionRevision,
    lastCompletedSession,
    hasTopBanner,
    startEmptySession,
    dismissLastCompleted,
  } = useActiveSession();

  const [customExercises, setCustomExercises] = useState<Exercise[]>([]);
  const [deletedBuiltinIds, setDeletedBuiltinIds] = useState<string[]>([]);
  const [favoriteIds, setFavoriteIds] = useState<string[]>([]);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      if (!ready) return;
      let mounted = true;
      Promise.all([
        repository.listCustomExercises({ includeArchived: true }),
        repository.listDeletedBuiltinExerciseIds(),
        repository.getFavoriteExerciseIds(),
      ])
        .then(([customs, deletedBuiltins, favs]) => {
          if (!mounted) return;
          setCustomExercises(customs);
          setDeletedBuiltinIds(deletedBuiltins);
          setFavoriteIds(favs);
        })
        .catch(() => {});
      return () => {
        mounted = false;
      };
    }, [ready, repository])
  );

  const exerciseById = useMemo(
    () =>
      new Map(
        mergeExerciseCatalog(customExercises, deletedBuiltinIds).map((e) => [
          e.id,
          e,
        ])
      ),
    [customExercises, deletedBuiltinIds]
  );

  const handleCreateCustomExercise = useCallback(
    async (input: CustomExerciseInput) => {
      const created = await repository.createCustomExercise(input);
      setCustomExercises((prev) => [created, ...prev]);
      return created;
    },
    [repository]
  );

  const completedSummary = useMemo(
    () =>
      lastCompletedSession
        ? summarizeCompletedSession(lastCompletedSession)
        : null,
    [lastCompletedSession]
  );

  async function handleStartEmpty() {
    try {
      await startEmptySession();
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to start Active Session.'
      );
    }
  }

  if (activeSession) {
    return (
      <ActiveSessionView
        key={`${activeSession.id}:${sessionRevision}`}
        session={activeSession}
        customExercises={customExercises}
        deletedBuiltinIds={deletedBuiltinIds}
        favoriteIds={favoriteIds}
        exerciseById={exerciseById}
        onCreateExercise={handleCreateCustomExercise}
      />
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={hasTopBanner ? [] : ['top']}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.idleHeader}>
          <Text style={styles.displayTitle}>WORKOUT</Text>
          <Text style={styles.subtitle}>
            Start an Active Session or launch from Routines
          </Text>
        </View>

        {lastCompletedSession && completedSummary ? (
          <Animated.View
            entering={reduced ? SUMMARY_REDUCED_ENTER : SUMMARY_ENTER}
            exiting={SUMMARY_EXIT}
            style={styles.summaryCard}
          >
            <View style={styles.summaryHeader}>
              <View style={styles.summaryTitleRow}>
                <CheckCircle2
                  color={colors.completeGreen}
                  size={22}
                  strokeWidth={2.2}
                />
                <Text style={styles.summaryTitle}>SESSION COMPLETED</Text>
              </View>
              <PressScale
                scaleDown={0.92}
                accessibilityRole="button"
                accessibilityLabel="Dismiss Session Summary"
                onPress={dismissLastCompleted}
                style={({ pressed }) => [
                  styles.dismissButton,
                  pressed && styles.pressedSurface,
                ]}
              >
                <X color={colors.inkSecondary} size={20} />
              </PressScale>
            </View>

            <View style={styles.summaryStats}>
              <ChoreoBlock delayMs={50} style={styles.summaryStat}>
                <AnimatedNumber
                  value={completedSummary.durationSeconds}
                  fromZero
                  duration={440}
                  format={(n) => formatElapsedDuration(Math.round(n))}
                  style={styles.summaryValue}
                />
                <Text style={styles.summaryLabel}>Duration</Text>
              </ChoreoBlock>
              <ChoreoBlock delayMs={95} style={styles.summaryStat}>
                <AnimatedNumber
                  value={completedSummary.exerciseCount}
                  fromZero
                  duration={380}
                  style={styles.summaryValue}
                />
                <Text style={styles.summaryLabel}>Exercises</Text>
              </ChoreoBlock>
              <ChoreoBlock delayMs={135} style={styles.summaryStat}>
                <AnimatedNumber
                  value={completedSummary.qualifyingSets}
                  fromZero
                  duration={420}
                  style={styles.summaryValue}
                />
                <Text style={styles.summaryLabel}>Working Sets</Text>
              </ChoreoBlock>
            </View>
          </Animated.View>
        ) : null}

        <PressScale
          scaleDown={0.98}
          accessibilityRole="button"
          accessibilityLabel="Start Empty Session"
          onPress={() => void handleStartEmpty()}
          style={({ pressed }) => [
            styles.primaryCta,
            pressed && styles.primaryCtaPressed,
          ]}
        >
          <Play color={colors.obsidianGround} size={18} strokeWidth={2.4} />
          <Text style={styles.primaryCtaText}>START EMPTY SESSION</Text>
        </PressScale>

        <Routines
          customExercises={customExercises}
          deletedBuiltinIds={deletedBuiltinIds}
          favoriteIds={favoriteIds}
          onCreateExercise={handleCreateCustomExercise}
        />
      </ScrollView>

      <AlertDialog
        visible={errorMessage !== null}
        title="Can't Start Session"
        message={errorMessage ?? ''}
        onDismiss={() => setErrorMessage(null)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.obsidianGround,
  },
  scroll: {
    flex: 1,
  },
  content: {
    paddingHorizontal: spacing.screen,
    paddingTop: spacing.sm,
    paddingBottom: spacing.bottomSafe,
    gap: spacing.card,
    maxWidth: 720,
    width: '100%',
    alignSelf: 'center',
  },
  idleHeader: {
    gap: 2,
    marginBottom: -spacing.xs,
  },
  displayTitle: {
    ...typography.displayHero,
    fontSize: 26,
    lineHeight: 28,
    includeFontPadding: false,
    color: colors.inkPrimary,
  },
  subtitle: {
    ...typography.meta,
    color: colors.inkSecondary,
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
  pressedSurface: {
    backgroundColor: colors.surfaceInteractive,
  },
  summaryCard: {
    backgroundColor: colors.surfaceCard,
    borderRadius: radii.card,
    padding: spacing.card,
    gap: spacing.md,
  },
  summaryHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  summaryTitleRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  summaryTitle: {
    flexShrink: 1,
    ...typography.screenTitle,
    color: colors.inkPrimary,
  },
  dismissButton: {
    minHeight: touchTargets.minimum,
    minWidth: touchTargets.minimum,
    borderRadius: radii.control,
    alignItems: 'center',
    justifyContent: 'center',
  },
  summaryStats: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  summaryStat: {
    flexGrow: 1,
    gap: 2,
  },
  summaryValue: {
    ...typography.metricLarge,
    color: colors.inkPrimary,
  },
  summaryLabel: {
    ...typography.meta,
    color: colors.inkSecondary,
  },
});
