import { useFocusEffect } from 'expo-router';
import { Routines, SaveRoutine } from '@/components/Routines';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileText,
  Play,
  Plus,
  Trash2,
} from 'lucide-react-native';
import { ExerciseEntryCard } from '@/components/ExerciseEntryCard';
import { ExercisePickerModal } from '@/components/ExercisePickerModal';
import { SurfaceCard } from '@/components/ScreenShell';
import { useActiveSession } from '@/data/ActiveSessionProvider';
import { useRepository } from '@/data/RepositoryProvider';
import { BUILTIN_EXERCISES, isBodyweightExercise } from '@/domain/exercises';
import {
  formatElapsedDuration,
  getElapsedSeconds,
  summarizeCompletedSession,
} from '@/domain/sessions';
import type { Exercise, SetUpdatePatch, WeightUnit } from '@/domain/types';
import {
  colors,
  radii,
  spacing,
  touchTargets,
  typography,
} from '@/theme/tokens';
import {
  triggerLightHaptic,
  triggerSetCompleteHaptic,
  triggerSuccessHaptic,
  triggerWarningHaptic,
} from '@/utils/haptics';

import { useChime } from '@/utils/useChime';

export default function WorkoutScreen() {
  const chime = useChime();
  const { repository, ready } = useRepository();
  const {
    activeSession,
    lastCompletedSession,
    rest,
    settings,
    startEmptySession,
    setActiveSession,
    finishActiveSession,
    discardActiveSession,
    dismissLastCompleted,
  } = useActiveSession();

  const [customExercises, setCustomExercises] = useState<Exercise[]>([]);
  const [favoriteIds, setFavoriteIds] = useState<string[]>([]);
  const [pickerVisible, setPickerVisible] = useState(false);
  const [noteExpanded, setNoteExpanded] = useState(false);
  const [noteText, setNoteText] = useState('');
  const [confirmingDiscard, setConfirmingDiscard] = useState(false);
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);
  const [finalizing, setFinalizing] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  const finalizingRef = useRef(false);
  const activeSessionId = activeSession?.id ?? null;
  const activeSessionStartedAt = activeSession?.startedAt ?? null;
  const activeSessionNote = activeSession?.note ?? '';

  useFocusEffect(
    useCallback(() => {
      if (!ready) return;
      let mounted = true;
      Promise.all([
        repository.listCustomExercises(),
        repository.getFavoriteExerciseIds(),
      ])
        .then(([customs, favs]) => {
          if (!mounted) return;
          setCustomExercises(customs);
          setFavoriteIds(favs);
        })
        .catch(() => {});
      return () => {
        mounted = false;
      };
    }, [ready, repository])
  );

  useEffect(() => {
    if (!activeSessionStartedAt) return;
    const tick = () =>
      setElapsedSeconds(getElapsedSeconds(activeSessionStartedAt));
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [activeSessionStartedAt]);

  const exerciseById = useMemo(() => {
    const map = new Map<string, Exercise>();
    for (const exercise of BUILTIN_EXERCISES) {
      map.set(exercise.id, exercise);
    }
    for (const exercise of customExercises) {
      map.set(exercise.id, exercise);
    }
    return map;
  }, [customExercises]);

  const completedSummary = useMemo(
    () =>
      lastCompletedSession
        ? summarizeCompletedSession(lastCompletedSession)
        : null,
    [lastCompletedSession]
  );

  async function handleStartEmpty() {
    try {
      setBannerMessage(null);
      setNoteExpanded(false);
      setConfirmingDiscard(false);
      const started = await startEmptySession();
      setNoteText(started.note);
      setElapsedSeconds(getElapsedSeconds(started.startedAt));
    } catch (err) {
      setBannerMessage(
        err instanceof Error ? err.message : 'Unable to start Active Session.'
      );
    }
  }

  function handleToggleNote() {
    if (!noteExpanded) {
      setNoteText(activeSessionNote);
    }
    setNoteExpanded((prev) => !prev);
  }

  async function handleNoteChange(nextNote: string) {
    setNoteText(nextNote);
    if (!activeSessionId || finalizingRef.current) return;
    const sessionId = activeSessionId;
    try {
      await repository.updateSessionNote(sessionId, nextNote);
      setActiveSession((prev) =>
        prev && prev.id === sessionId ? { ...prev, note: nextNote } : prev
      );
    } catch (err) {
      setBannerMessage(
        err instanceof Error ? err.message : 'Unable to save Session note.'
      );
    }
  }

  async function handleAddExercise(exercise: Exercise) {
    if (!activeSessionId || finalizingRef.current) return;
    const sessionId = activeSessionId;
    setPickerVisible(false);
    setBannerMessage(null);
    try {
      const entry = await repository.addExerciseEntry(sessionId, {
        exerciseId: exercise.id,
        exerciseName: exercise.name,
        initialSetCount: 1,
        defaultWeight: null,
      });
      setActiveSession((prev) =>
        prev && prev.id === sessionId
          ? { ...prev, entries: [...prev.entries, entry] }
          : prev
      );
      triggerLightHaptic(settings.hapticsEnabled);
    } catch (err) {
      setBannerMessage(
        err instanceof Error ? err.message : 'Unable to add Exercise.'
      );
    }
  }

  const handleToggleUnit = useCallback(
    async (entryId: string, nextUnit: WeightUnit) => {
      if (!activeSessionId || finalizingRef.current) return;
      const sessionId = activeSessionId;
      try {
        setBannerMessage(null);
        const updatedEntry = await repository.updateExerciseEntryUnit(
          entryId,
          nextUnit
        );
        setActiveSession((prev) =>
          prev && prev.id === sessionId
            ? {
                ...prev,
                entries: prev.entries.map((entry) =>
                  entry.id === entryId
                    ? { ...entry, unit: updatedEntry.unit }
                    : entry
                ),
              }
            : prev
        );
        triggerLightHaptic(settings.hapticsEnabled);
      } catch (err) {
        setBannerMessage(
          err instanceof Error ? err.message : 'Unable to switch unit.'
        );
      }
    },
    [activeSessionId, repository, setActiveSession, settings.hapticsEnabled]
  );

  const handleReorder = useCallback(
    async (entryId: string, direction: -1 | 1) => {
      if (!activeSession || finalizingRef.current) return;
      const sessionId = activeSession.id;
      const index = activeSession.entries.findIndex((e) => e.id === entryId);
      const targetIndex = index + direction;
      if (
        index < 0 ||
        targetIndex < 0 ||
        targetIndex >= activeSession.entries.length
      ) {
        return;
      }

      const orderedIds = activeSession.entries.map((e) => e.id);
      const [movedId] = orderedIds.splice(index, 1);
      orderedIds.splice(targetIndex, 0, movedId);

      try {
        setBannerMessage(null);
        await repository.reorderExerciseEntries(sessionId, orderedIds);
        setActiveSession((prev) => {
          if (!prev || prev.id !== sessionId) return prev;
          const byId = new Map(prev.entries.map((entry) => [entry.id, entry]));
          const reordered = orderedIds
            .map((id, idx) => {
              const found = byId.get(id);
              return found ? { ...found, entryOrder: idx } : null;
            })
            .filter(
              (entry): entry is NonNullable<typeof entry> => entry !== null
            );
          return reordered.length === prev.entries.length
            ? { ...prev, entries: reordered }
            : prev;
        });
        triggerLightHaptic(settings.hapticsEnabled);
      } catch (err) {
        setBannerMessage(
          err instanceof Error ? err.message : 'Unable to reorder Exercises.'
        );
      }
    },
    [activeSession, repository, setActiveSession, settings.hapticsEnabled]
  );

  const handleRemoveEntry = useCallback(
    async (entryId: string) => {
      if (!activeSessionId || finalizingRef.current) return;
      const sessionId = activeSessionId;
      try {
        setBannerMessage(null);
        await repository.removeExerciseEntry(entryId);
        if (rest.timer?.entryId === entryId) void rest.change({ type: 'skip' });
        setActiveSession((prev) => {
          if (!prev || prev.id !== sessionId) return prev;
          return {
            ...prev,
            entries: prev.entries
              .filter((entry) => entry.id !== entryId)
              .map((entry, idx) => ({ ...entry, entryOrder: idx })),
          };
        });
      } catch (err) {
        setBannerMessage(
          err instanceof Error ? err.message : 'Unable to remove Exercise.'
        );
      }
    },
    [activeSessionId, repository, setActiveSession, rest]
  );

  const handleAddSet = useCallback(
    async (entryId: string) => {
      if (!activeSession || finalizingRef.current) return;
      const sessionId = activeSession.id;
      try {
        setBannerMessage(null);
        const added = await repository.addSet(entryId);
        setActiveSession((prev) =>
          prev && prev.id === sessionId
            ? {
                ...prev,
                entries: prev.entries.map((item) =>
                  item.id === entryId
                    ? { ...item, sets: [...item.sets, added] }
                    : item
                ),
              }
            : prev
        );
        triggerLightHaptic(settings.hapticsEnabled);
      } catch (err) {
        setBannerMessage(
          err instanceof Error ? err.message : 'Unable to add Set.'
        );
      }
    },
    [activeSession, repository, setActiveSession, settings.hapticsEnabled]
  );

  const handleUpdateSet = useCallback(
    async (setId: string, patch: SetUpdatePatch, achievedPR: boolean) => {
      if (!activeSessionId || finalizingRef.current) return;
      const sessionId = activeSessionId;
      try {
        setBannerMessage(null);
        const updated = await repository.updateSet(setId, patch);
        setActiveSession((prev) =>
          prev && prev.id === sessionId
            ? {
                ...prev,
                entries: prev.entries.map((entry) =>
                  entry.id === updated.exerciseEntryId
                    ? {
                        ...entry,
                        sets: entry.sets.map((set) =>
                          set.id === updated.id ? updated : set
                        ),
                      }
                    : entry
                ),
              }
            : prev
        );
        if (patch.completed) {
          const entry = activeSession?.entries.find(
            (e) => e.id === updated.exerciseEntryId
          );
          if (entry)
            void rest.change({
              type: 'start',
              entryId: entry.id,
              seconds:
                rest.durations[entry.exerciseId] ?? settings.defaultRestSeconds,
            });
        }
        if (achievedPR) {
          triggerSuccessHaptic(settings.hapticsEnabled);
          if (settings.soundEnabled) void chime();
        } else if (patch.completed === true) {
          triggerSetCompleteHaptic(settings.hapticsEnabled);
        }
      } catch (err) {
        setBannerMessage(
          err instanceof Error ? err.message : 'Unable to update Set.'
        );
      }
    },
    [
      activeSessionId,
      repository,
      setActiveSession,
      settings,
      chime,
      activeSession,
      rest,
    ]
  );

  const handleDeleteSet = useCallback(
    async (setId: string) => {
      if (!activeSessionId || finalizingRef.current) return;
      const sessionId = activeSessionId;
      try {
        setBannerMessage(null);
        await repository.deleteSet(setId);
        setActiveSession((prev) => {
          if (!prev || prev.id !== sessionId) return prev;
          return {
            ...prev,
            entries: prev.entries.map((entry) => {
              if (!entry.sets.some((set) => set.id === setId)) return entry;
              return {
                ...entry,
                sets: entry.sets
                  .filter((set) => set.id !== setId)
                  .map((set, index) => ({ ...set, setOrder: index + 1 })),
              };
            }),
          };
        });
      } catch (err) {
        setBannerMessage(
          err instanceof Error ? err.message : 'Unable to delete Set.'
        );
      }
    },
    [activeSessionId, repository, setActiveSession]
  );

  async function handleFinishSession() {
    if (finalizingRef.current) return;
    finalizingRef.current = true;
    setFinalizing(true);
    try {
      setBannerMessage(null);
      setConfirmingDiscard(false);
      setNoteExpanded(false);
      await finishActiveSession();
    } catch (err) {
      triggerWarningHaptic(settings.hapticsEnabled);
      setBannerMessage(
        err instanceof Error
          ? err.message
          : 'Complete at least one Set before finishing this Session.'
      );
    } finally {
      finalizingRef.current = false;
      setFinalizing(false);
    }
  }

  function handleRequestDiscard() {
    if (finalizingRef.current) return;
    triggerWarningHaptic(settings.hapticsEnabled);
    setConfirmingDiscard(true);
    setBannerMessage(null);
  }

  async function handleConfirmDiscard() {
    if (finalizingRef.current) return;
    finalizingRef.current = true;
    setFinalizing(true);
    try {
      setBannerMessage(null);
      setConfirmingDiscard(false);
      setNoteExpanded(false);
      setNoteText('');
      await discardActiveSession();
    } catch (err) {
      setBannerMessage(
        err instanceof Error ? err.message : 'Unable to discard Active Session.'
      );
    } finally {
      finalizingRef.current = false;
      setFinalizing(false);
    }
  }

  if (!activeSession) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top']}>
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

          {bannerMessage ? (
            <View style={styles.bannerError}>
              <Text style={styles.bannerText}>{bannerMessage}</Text>
            </View>
          ) : null}

          {lastCompletedSession && completedSummary ? (
            <View style={styles.summaryCard}>
              <View style={styles.summaryHeader}>
                <View style={styles.summaryTitleRow}>
                  <CheckCircle2
                    color={colors.completeGreen}
                    size={22}
                    strokeWidth={2.2}
                  />
                  <Text style={styles.summaryTitle}>SESSION COMPLETED</Text>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Dismiss Session Summary"
                  onPress={dismissLastCompleted}
                  style={styles.dismissButton}
                >
                  <Text style={styles.dismissText}>Dismiss</Text>
                </Pressable>
              </View>

              <View style={styles.summaryStats}>
                <View style={styles.summaryStat}>
                  <Text style={styles.summaryValue}>
                    {formatElapsedDuration(completedSummary.durationSeconds)}
                  </Text>
                  <Text style={styles.summaryLabel}>Duration</Text>
                </View>
                <View style={styles.summaryStat}>
                  <Text style={styles.summaryValue}>
                    {completedSummary.exerciseCount}
                  </Text>
                  <Text style={styles.summaryLabel}>Exercises</Text>
                </View>
                <View style={styles.summaryStat}>
                  <Text style={styles.summaryValue}>
                    {completedSummary.qualifyingSets}
                  </Text>
                  <Text style={styles.summaryLabel}>Working Sets</Text>
                </View>
              </View>
            </View>
          ) : null}

          <Pressable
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
          </Pressable>

          <Routines
            customExercises={customExercises}
            favoriteIds={favoriteIds}
          />
        </ScrollView>
      </SafeAreaView>
    );
  }

  const displayedElapsed =
    activeSessionStartedAt && elapsedSeconds === 0
      ? getElapsedSeconds(activeSessionStartedAt)
      : elapsedSeconds;

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.stickyHeader}>
          <View style={styles.stickyHeaderInner}>
            <View style={styles.liveHeading}>
              <View style={styles.liveRow}>
                <View style={styles.liveDot} />
                <Text style={styles.liveTitle}>ACTIVE SESSION</Text>
              </View>
              <Text style={styles.liveTimer}>
                {formatElapsedDuration(displayedElapsed)}
              </Text>
            </View>

            <View style={styles.headerActions}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Discard Active Session"
                disabled={finalizing}
                onPress={handleRequestDiscard}
                style={({ pressed }) => [
                  styles.discardButton,
                  pressed && styles.pressedSurface,
                  finalizing && styles.disabledControl,
                ]}
              >
                <Trash2 color={colors.danger} size={18} strokeWidth={2} />
              </Pressable>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Finish Active Session"
                disabled={finalizing}
                onPress={() => void handleFinishSession()}
                style={({ pressed }) => [
                  styles.finishButton,
                  pressed && styles.primaryCtaPressed,
                  finalizing && styles.disabledControl,
                ]}
              >
                <Text style={styles.finishButtonText}>
                  {finalizing ? 'SAVING...' : 'FINISH'}
                </Text>
              </Pressable>
            </View>
          </View>

          <View style={styles.stickySubBlock}>
            <View style={styles.noteContainer}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Toggle Session Note"
                accessibilityState={{ expanded: noteExpanded }}
                onPress={handleToggleNote}
                style={({ pressed }) => [
                  styles.noteTrigger,
                  pressed && styles.pressedSurface,
                ]}
              >
                <FileText
                  color={colors.inkSecondary}
                  size={16}
                  strokeWidth={2}
                />
                <Text style={styles.noteTriggerText} numberOfLines={1}>
                  {activeSessionNote.trim().length > 0
                    ? activeSessionNote
                    : 'Add Session note'}
                </Text>
                {noteExpanded ? (
                  <ChevronUp
                    color={colors.inkSecondary}
                    size={16}
                    strokeWidth={2}
                  />
                ) : (
                  <ChevronDown
                    color={colors.inkSecondary}
                    size={16}
                    strokeWidth={2}
                  />
                )}
              </Pressable>

              {noteExpanded ? (
                <TextInput
                  key={activeSessionId ?? 'note'}
                  value={noteText}
                  onChangeText={(text) => void handleNoteChange(text)}
                  placeholder="Cues, sleep, fatigue, or equipment notes..."
                  placeholderTextColor={colors.inkSecondary}
                  multiline
                  accessibilityLabel="Session Note"
                  style={styles.noteInput}
                />
              ) : null}
            </View>

            {bannerMessage ? (
              <View style={styles.bannerError}>
                <Text style={styles.bannerText}>{bannerMessage}</Text>
              </View>
            ) : null}

            {confirmingDiscard ? (
              <View style={styles.discardConfirmBox}>
                <Text style={styles.discardTitle}>Discard Active Session?</Text>
                <Text style={styles.discardCopy}>
                  All logged Sets in this Active Session will be permanently
                  deleted and will not be saved to history.
                </Text>
                <View style={styles.discardActions}>
                  <Pressable
                    accessibilityRole="button"
                    disabled={finalizing}
                    onPress={() => setConfirmingDiscard(false)}
                    style={({ pressed }) => [
                      styles.cancelButton,
                      pressed && styles.pressedSurface,
                    ]}
                  >
                    <Text style={styles.cancelButtonText}>Keep Logging</Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Confirm Discard Session"
                    disabled={finalizing}
                    onPress={() => void handleConfirmDiscard()}
                    style={({ pressed }) => [
                      styles.confirmDiscardButton,
                      pressed && styles.pressedSurface,
                    ]}
                  >
                    <Text style={styles.confirmDiscardText}>
                      Discard Session
                    </Text>
                  </Pressable>
                </View>
              </View>
            ) : null}
          </View>
        </View>

        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {activeSession.entries.length === 0 ? (
            <SurfaceCard label="No Exercises Yet">
              <Text style={styles.helperText}>
                Add your first Exercise below. Every valid Set commits
                immediately so reopening the app never loses progress.
              </Text>
            </SurfaceCard>
          ) : (
            activeSession.entries.map((entry, index) => {
              const catalogMatch = exerciseById.get(entry.exerciseId);
              const isBw = isBodyweightExercise(
                catalogMatch ?? {
                  id: entry.exerciseId,
                  name: entry.exerciseName,
                }
              );

              return (
                <ExerciseEntryCard
                  key={entry.id}
                  entry={entry}
                  primaryMuscle={catalogMatch?.primaryMuscle}
                  isBodyweight={isBw}
                  canMoveUp={index > 0}
                  canMoveDown={index < activeSession.entries.length - 1}
                  onMoveUp={(id) => void handleReorder(id, -1)}
                  onMoveDown={(id) => void handleReorder(id, 1)}
                  onToggleUnit={(id, unit) => void handleToggleUnit(id, unit)}
                  onRemoveEntry={(id) => void handleRemoveEntry(id)}
                  onAddSet={(id) => void handleAddSet(id)}
                  onUpdateSet={handleUpdateSet}
                  onDeleteSet={handleDeleteSet}
                />
              );
            })
          )}

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Add Exercise to Session"
            disabled={finalizing}
            onPress={() => setPickerVisible(true)}
            style={({ pressed }) => [
              styles.addExerciseCta,
              pressed && styles.primaryCtaPressed,
              finalizing && styles.disabledControl,
            ]}
          >
            <Plus color={colors.obsidianGround} size={18} strokeWidth={2.5} />
            <Text style={styles.primaryCtaText}>ADD EXERCISE</Text>
          </Pressable>
          <SaveRoutine key={activeSession.id} session={activeSession} />
        </ScrollView>
      </KeyboardAvoidingView>

      <ExercisePickerModal
        visible={pickerVisible}
        customExercises={customExercises}
        favoriteIds={favoriteIds}
        onClose={() => setPickerVisible(false)}
        onSelect={(exercise) => void handleAddExercise(exercise)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.obsidianGround,
  },
  flex: {
    flex: 1,
  },
  scroll: {
    flex: 1,
  },
  content: {
    paddingHorizontal: spacing.screen,
    paddingTop: spacing.card,
    paddingBottom: spacing.bottomSafe,
    gap: spacing.card,
    maxWidth: 720,
    width: '100%',
    alignSelf: 'center',
  },
  idleHeader: {
    gap: spacing.xs,
  },
  displayTitle: {
    ...typography.displayHero,
    color: colors.inkPrimary,
  },
  subtitle: {
    ...typography.meta,
    color: colors.inkSecondary,
  },
  stickyHeader: {
    backgroundColor: colors.surfaceRecessed,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle,
    paddingHorizontal: spacing.screen,
    paddingVertical: spacing.md,
    gap: spacing.sm,
  },
  stickyHeaderInner: {
    maxWidth: 720,
    width: '100%',
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  stickySubBlock: {
    maxWidth: 720,
    width: '100%',
    alignSelf: 'center',
    gap: spacing.sm,
  },
  liveHeading: {
    gap: 2,
  },
  liveRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  liveDot: {
    width: 8,
    height: 8,
    borderRadius: radii.pill,
    backgroundColor: colors.crimsonPrimary,
  },
  liveTitle: {
    ...typography.sectionHeader,
    color: colors.inkPrimary,
  },
  liveTimer: {
    ...typography.metricLarge,
    color: colors.inkPrimary,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  discardButton: {
    width: touchTargets.minimum,
    height: touchTargets.minimum,
    borderRadius: radii.control,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  finishButton: {
    minHeight: touchTargets.minimum,
    paddingHorizontal: spacing.card,
    borderRadius: radii.control,
    backgroundColor: colors.crimsonPrimary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  finishButtonText: {
    ...typography.ctaLabel,
    color: colors.obsidianGround,
  },
  disabledControl: {
    opacity: 0.5,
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
  addExerciseCta: {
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
  bannerError: {
    backgroundColor: colors.crimsonWell,
    borderWidth: 1,
    borderColor: colors.crimsonPrimary,
    borderRadius: radii.control,
    padding: spacing.md,
  },
  bannerText: {
    ...typography.body,
    color: colors.inkPrimary,
  },
  discardConfirmBox: {
    backgroundColor: colors.crimsonWell,
    borderWidth: 1,
    borderColor: colors.danger,
    borderRadius: radii.card,
    padding: spacing.card,
    gap: spacing.sm,
  },
  discardTitle: {
    ...typography.bodyStrong,
    color: colors.inkPrimary,
  },
  discardCopy: {
    ...typography.body,
    color: colors.inkSecondary,
  },
  discardActions: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  cancelButton: {
    flex: 1,
    minHeight: touchTargets.minimum,
    borderRadius: radii.control,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelButtonText: {
    ...typography.bodyStrong,
    color: colors.inkPrimary,
  },
  confirmDiscardButton: {
    flex: 1,
    minHeight: touchTargets.minimum,
    borderRadius: radii.control,
    backgroundColor: colors.surfaceRecessed,
    borderWidth: 1,
    borderColor: colors.danger,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmDiscardText: {
    ...typography.bodyStrong,
    color: colors.inkPrimary,
  },
  noteContainer: {
    backgroundColor: colors.surfaceCard,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    borderRadius: radii.control,
    overflow: 'hidden',
  },
  noteTrigger: {
    minHeight: touchTargets.minimum,
    paddingHorizontal: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  noteTriggerText: {
    flex: 1,
    ...typography.meta,
    color: colors.inkSecondary,
  },
  noteInput: {
    minHeight: 80,
    borderTopWidth: 1,
    borderTopColor: colors.borderSubtle,
    backgroundColor: colors.surfaceRecessed,
    padding: spacing.md,
    textAlignVertical: 'top',
    ...typography.body,
    color: colors.inkPrimary,
    fontVariant: ['tabular-nums'],
  },
  summaryCard: {
    backgroundColor: colors.completeGreenWell,
    borderWidth: 1,
    borderColor: colors.completeGreen,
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
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  summaryTitle: {
    ...typography.screenTitle,
    color: colors.inkPrimary,
  },
  dismissButton: {
    minHeight: touchTargets.minimum,
    paddingHorizontal: spacing.md,
    borderRadius: radii.control,
    backgroundColor: colors.surfaceRecessed,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dismissText: {
    ...typography.meta,
    color: colors.inkPrimary,
  },
  summaryStats: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  summaryStat: {
    flex: 1,
    backgroundColor: colors.surfaceRecessed,
    borderRadius: radii.control,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    padding: spacing.md,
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
  helperText: {
    ...typography.body,
    color: colors.inkSecondary,
  },
});
