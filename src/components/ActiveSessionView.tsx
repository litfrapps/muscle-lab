import { useCallback, useEffect, useRef, useState } from 'react';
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
  ChevronDown,
  ChevronUp,
  FileText,
  Plus,
  Trash2,
} from 'lucide-react-native';
import { ui } from '@/components/Controls';
import { ExerciseEntryCard } from '@/components/ExerciseEntryCard';
import { ExercisePickerModal } from '@/components/ExercisePickerModal';
import { SaveRoutine } from '@/components/Routines';
import { SurfaceCard } from '@/components/ScreenShell';
import { useActiveSession } from '@/data/ActiveSessionProvider';
import { useRepository } from '@/data/RepositoryProvider';
import { isBodyweightExercise } from '@/domain/exercises';
import { formatElapsedDuration, getElapsedSeconds } from '@/domain/sessions';
import type {
  Exercise,
  Session,
  SetUpdatePatch,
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
  triggerLightHaptic,
  triggerSetCompleteHaptic,
  triggerSuccessHaptic,
  triggerWarningHaptic,
} from '@/utils/haptics';
import { useChime } from '@/utils/useChime';

const NOTE_SAVE_DEBOUNCE_MS = 300;

interface ActiveSessionViewProps {
  session: Session;
  customExercises: readonly Exercise[];
  favoriteIds: readonly string[];
  exerciseById: ReadonlyMap<string, Exercise>;
}

export function ActiveSessionView({
  session,
  customExercises,
  favoriteIds,
  exerciseById,
}: ActiveSessionViewProps) {
  const chime = useChime();
  const { repository } = useRepository();
  const {
    rest,
    settings,
    setActiveSession,
    finishActiveSession,
    discardActiveSession,
  } = useActiveSession();

  const [pickerVisible, setPickerVisible] = useState(false);
  const [noteExpanded, setNoteExpanded] = useState(false);
  const [noteText, setNoteText] = useState(session.note);
  const [confirmingDiscard, setConfirmingDiscard] = useState(false);
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);
  const [finalizing, setFinalizing] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(() =>
    getElapsedSeconds(session.startedAt)
  );

  const finalizingRef = useRef(false);
  const noteTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingNoteRef = useRef<string | null>(null);
  const inFlightNoteRef = useRef<Promise<void> | null>(null);
  const sessionId = session.id;
  const sessionStartedAt = session.startedAt;

  useEffect(() => {
    const tick = () => setElapsedSeconds(getElapsedSeconds(sessionStartedAt));
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [sessionStartedAt]);

  const flushNote = useCallback(async () => {
    if (noteTimerRef.current) {
      clearTimeout(noteTimerRef.current);
      noteTimerRef.current = null;
    }
    if (inFlightNoteRef.current) {
      await inFlightNoteRef.current;
    }
    while (pendingNoteRef.current !== null) {
      const nextNote = pendingNoteRef.current;
      const save = (async () => {
        await repository.updateSessionNote(sessionId, nextNote);
        if (pendingNoteRef.current === nextNote) {
          pendingNoteRef.current = null;
        }
        setActiveSession((prev) =>
          prev && prev.id === sessionId ? { ...prev, note: nextNote } : prev
        );
      })();
      inFlightNoteRef.current = save;
      try {
        await save;
      } finally {
        if (inFlightNoteRef.current === save) {
          inFlightNoteRef.current = null;
        }
      }
    }
  }, [repository, sessionId, setActiveSession]);

  useEffect(() => {
    return () => {
      if (noteTimerRef.current) {
        clearTimeout(noteTimerRef.current);
        noteTimerRef.current = null;
      }
      const pending = pendingNoteRef.current;
      pendingNoteRef.current = null;
      if (pending !== null && !finalizingRef.current) {
        void repository.updateSessionNote(sessionId, pending).catch(() => {});
      }
    };
  }, [repository, sessionId]);

  function handleToggleNote() {
    if (!noteExpanded) {
      setNoteText(pendingNoteRef.current ?? session.note);
    }
    setNoteExpanded((prev) => !prev);
  }

  function handleNoteChange(nextNote: string) {
    setNoteText(nextNote);
    if (finalizingRef.current) return;
    pendingNoteRef.current = nextNote;
    if (noteTimerRef.current) {
      clearTimeout(noteTimerRef.current);
    }
    noteTimerRef.current = setTimeout(() => {
      void flushNote().catch((err) => {
        setBannerMessage(
          err instanceof Error ? err.message : 'Unable to save Session note.'
        );
      });
    }, NOTE_SAVE_DEBOUNCE_MS);
  }

  async function handleAddExercise(exercise: Exercise) {
    if (finalizingRef.current) return;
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
      if (finalizingRef.current) return;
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
    [repository, sessionId, setActiveSession, settings.hapticsEnabled]
  );

  const handleReorder = useCallback(
    async (entryId: string, direction: -1 | 1) => {
      if (finalizingRef.current) return;
      const index = session.entries.findIndex((e) => e.id === entryId);
      const targetIndex = index + direction;
      if (
        index < 0 ||
        targetIndex < 0 ||
        targetIndex >= session.entries.length
      ) {
        return;
      }

      const orderedIds = session.entries.map((e) => e.id);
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
    [repository, session.entries, sessionId, setActiveSession, settings.hapticsEnabled]
  );

  const handleRemoveEntry = useCallback(
    async (entryId: string) => {
      if (finalizingRef.current) return;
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
    [repository, rest, sessionId, setActiveSession]
  );

  const handleAddSet = useCallback(
    async (entryId: string) => {
      if (finalizingRef.current) return;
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
    [repository, sessionId, setActiveSession, settings.hapticsEnabled]
  );

  const handleUpdateSet = useCallback(
    async (setId: string, patch: SetUpdatePatch, achievedPR: boolean) => {
      if (finalizingRef.current) return;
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
          const entry = session.entries.find(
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
    [chime, repository, rest, session.entries, sessionId, setActiveSession, settings]
  );

  const handleDeleteSet = useCallback(
    async (setId: string) => {
      if (finalizingRef.current) return;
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
    [repository, sessionId, setActiveSession]
  );

  async function handleFinishSession() {
    if (finalizingRef.current) return;
    finalizingRef.current = true;
    setFinalizing(true);
    try {
      setBannerMessage(null);
      setConfirmingDiscard(false);
      setNoteExpanded(false);
      await flushNote();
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
    if (noteTimerRef.current) {
      clearTimeout(noteTimerRef.current);
      noteTimerRef.current = null;
    }
    pendingNoteRef.current = null;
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
                {formatElapsedDuration(elapsedSeconds)}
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
                  {noteText.trim().length > 0 ? noteText : 'Add Session note'}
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
                  value={noteText}
                  onChangeText={handleNoteChange}
                  onBlur={() => {
                    void flushNote().catch((err) => {
                      setBannerMessage(
                        err instanceof Error
                          ? err.message
                          : 'Unable to save Session note.'
                      );
                    });
                  }}
                  placeholder="Cues, sleep, fatigue, or equipment notes..."
                  placeholderTextColor={colors.inkSecondary}
                  multiline
                  accessibilityLabel="Session Note"
                  style={styles.noteInput}
                />
              ) : null}
            </View>

            {bannerMessage ? (
              <Text accessibilityRole="alert" style={ui.error}>
                {bannerMessage}
              </Text>
            ) : null}

            {confirmingDiscard ? (
              <View style={ui.confirmation}>
                <Text style={ui.label}>Discard Active Session?</Text>
                <Text style={ui.confirmationCopy}>
                  All logged Sets in this Active Session will be permanently
                  deleted and will not be saved to history.
                </Text>
                <View style={ui.confirmationActions}>
                  <Pressable
                    accessibilityRole="button"
                    disabled={finalizing}
                    onPress={() => setConfirmingDiscard(false)}
                    style={({ pressed }) => [
                      ui.confirmationButton,
                      ui.cancel,
                      pressed && styles.pressedSurface,
                    ]}
                  >
                    <Text style={ui.label}>Keep Logging</Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Confirm Discard Session"
                    disabled={finalizing}
                    onPress={() => void handleConfirmDiscard()}
                    style={({ pressed }) => [
                      ui.confirmationButton,
                      pressed && styles.pressedSurface,
                    ]}
                  >
                    <Text style={ui.dangerLabel}>Discard Session</Text>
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
          {session.entries.length === 0 ? (
            <SurfaceCard label="No Exercises Yet">
              <Text style={styles.helperText}>
                Add your first Exercise below. Every valid Set commits
                immediately so reopening the app never loses progress.
              </Text>
            </SurfaceCard>
          ) : (
            session.entries.map((entry, index) => {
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
                  canMoveDown={index < session.entries.length - 1}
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
          <SaveRoutine key={session.id} session={session} />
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
  helperText: {
    ...typography.body,
    color: colors.inkSecondary,
  },
});
