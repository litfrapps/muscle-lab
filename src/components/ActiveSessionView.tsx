import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useFocusEffect, useRouter } from 'expo-router';
import {
  activateKeepAwakeAsync,
  deactivateKeepAwake,
} from 'expo-keep-awake';
import {
  AppState,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, {
  LinearTransition,
  useReducedMotion,
} from 'react-native-reanimated';
import { Calculator, Pencil, Plus, Trash2 } from 'lucide-react-native';
import {
  AlertDialog,
  ConfirmDialog,
  RenameSessionDialog,
} from '@/components/Controls';
import { ExerciseEntryCard } from '@/components/ExerciseEntryCard';
import { ExercisePickerModal } from '@/components/ExercisePickerModal';
import {
  ExerciseActionsModal,
  WarmupGeneratorModal,
} from '@/components/ExerciseToolsModals';
import { PressScale } from '@/components/Motion';
import { SaveRoutine } from '@/components/Routines';
import { SurfaceCard } from '@/components/ScreenShell';
import { useActiveSession } from '@/data/ActiveSessionProvider';
import { useRepository } from '@/data/RepositoryProvider';
import { importedExercise, isBodyweightExercise } from '@/domain/exercises';
import { exerciseHistory } from '@/domain/progression';
import { shouldAutoStartRest } from '@/domain/rest';
import {
  formatElapsedDuration,
  getElapsedSeconds,
  sessionAutoTitle,
  sessionDisplayTitle,
} from '@/domain/sessions';
import {
  defaultWarmupBarWeight,
  resolveEntryTargetWeight,
} from '@/domain/warmups';
import type {
  CustomExerciseInput,
  Exercise,
  Session,
  SetUpdatePatch,
  WarmupSetInput,
} from '@/domain/types';
import { MOTION_DURATION, MOTION_EASING } from '@/theme/motion';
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
const KEEP_AWAKE_TAG = 'muscle-lab-active-session';
const ENTRY_LAYOUT = LinearTransition.duration(MOTION_DURATION.layout).easing(
  MOTION_EASING.easeOut
);

function ElapsedTimer({ startedAt }: { startedAt: string }) {
  const [elapsedSeconds, setElapsedSeconds] = useState(() =>
    getElapsedSeconds(startedAt)
  );

  useEffect(() => {
    const tick = () => setElapsedSeconds(getElapsedSeconds(startedAt));
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [startedAt]);

  return (
    <Text style={styles.liveTimer}>
      {formatElapsedDuration(elapsedSeconds)}
    </Text>
  );
}

interface ActiveSessionViewProps {
  session: Session;
  customExercises: readonly Exercise[];
  deletedBuiltinIds: readonly string[];
  favoriteIds: readonly string[];
  exerciseById: ReadonlyMap<string, Exercise>;
  onCreateExercise: (input: CustomExerciseInput) => Promise<Exercise>;
}

export function ActiveSessionView({
  session,
  customExercises,
  deletedBuiltinIds,
  favoriteIds,
  exerciseById,
  onCreateExercise,
}: ActiveSessionViewProps) {
  const [isFocused, setIsFocused] = useState(true);
  useFocusEffect(
    useCallback(() => {
      setIsFocused(true);
      return () => setIsFocused(false);
    }, [])
  );
  const router = useRouter();
  const reduced = useReducedMotion();
  const chime = useChime();
  const { repository } = useRepository();
  const {
    completedSessions,
    rest,
    settings,
    hasTopBanner,
    getRestoreRevision,
    setActiveSession,
    finishActiveSession,
    discardActiveSession,
  } = useActiveSession();

  const [pickerVisible, setPickerVisible] = useState(false);
  const [actionEntryId, setActionEntryId] = useState<string | null>(null);
  const [warmupEntryId, setWarmupEntryId] = useState<string | null>(null);
  const [swapEntryId, setSwapEntryId] = useState<string | null>(null);
  const [pendingSwap, setPendingSwap] = useState<{
    entryId: string;
    fromName: string;
    completedCount: number;
    replacement: Exercise;
  } | null>(null);
  const [swapping, setSwapping] = useState(false);
  const [pendingRemove, setPendingRemove] = useState<{
    entryId: string;
    name: string;
    completedCount: number;
  } | null>(null);
  const [removing, setRemoving] = useState(false);
  const [confirmingDiscard, setConfirmingDiscard] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [savingName, setSavingName] = useState(false);
  const [renameError, setRenameError] = useState('');
  const [alert, setAlert] = useState<{ title: string; message: string } | null>(
    null
  );
  const [finalizing, setFinalizing] = useState(false);

  const sessionRef = useRef(session);
  useLayoutEffect(() => {
    sessionRef.current = session;
  }, [session]);
  const finalizingRef = useRef(false);
  const swappingRef = useRef(false);
  const removingRef = useRef(false);
  const reorderingRef = useRef(false);
  const pendingDeletesRef = useRef(new Set<Promise<void>>());
  const pendingUpdatesRef = useRef(new Set<Promise<void>>());
  const failedMutationsRef = useRef(new Set<string>());
  const deletedSetIdsRef = useRef(new Set<string>());
  const noteTimersRef = useRef(
    new Map<string, ReturnType<typeof setTimeout>>()
  );
  const pendingNotesRef = useRef(new Map<string, string>());
  const inFlightNotesRef = useRef(new Map<string, Promise<void>>());
  const sessionId = session.id;
  const sessionStartedAt = session.startedAt;

  useEffect(() => {
    if (!settings.keepScreenAwake || !isFocused) {
      void deactivateKeepAwake(KEEP_AWAKE_TAG).catch(() => { });
      return;
    }
    let cancelled = false;
    void activateKeepAwakeAsync(KEEP_AWAKE_TAG)
      .then(() => {
        if (cancelled) {
          void deactivateKeepAwake(KEEP_AWAKE_TAG).catch(() => { });
        }
      })
      .catch(() => { });
    return () => {
      cancelled = true;
      void deactivateKeepAwake(KEEP_AWAKE_TAG).catch(() => { });
    };
  }, [isFocused, settings.keepScreenAwake]);

  const flushEntryNote = useCallback(
    async (entryId: string) => {
      const timer = noteTimersRef.current.get(entryId);
      if (timer) {
        clearTimeout(timer);
        noteTimersRef.current.delete(entryId);
      }
      const inFlight = inFlightNotesRef.current.get(entryId);
      if (inFlight) {
        await inFlight;
      }
      while (pendingNotesRef.current.has(entryId)) {
        const nextNote = pendingNotesRef.current.get(entryId)!;
        const save = (async () => {
          await repository.updateExerciseEntryNote(entryId, nextNote);
          if (pendingNotesRef.current.get(entryId) === nextNote) {
            pendingNotesRef.current.delete(entryId);
          }
          setActiveSession((prev) =>
            prev && prev.id === sessionId
              ? {
                ...prev,
                entries: prev.entries.map((entry) => {
                  if (entry.id !== entryId) return entry;
                  const { note: _prevNote, ...rest } = entry;
                  return nextNote.length > 0
                    ? { ...rest, note: nextNote }
                    : rest;
                }),
              }
              : prev
          );
        })();
        inFlightNotesRef.current.set(entryId, save);
        try {
          await save;
        } finally {
          if (inFlightNotesRef.current.get(entryId) === save) {
            inFlightNotesRef.current.delete(entryId);
          }
        }
      }
    },
    [repository, sessionId, setActiveSession]
  );

  const flushAllNotes = useCallback(async () => {
    const entryIds = new Set([
      ...noteTimersRef.current.keys(),
      ...pendingNotesRef.current.keys(),
      ...inFlightNotesRef.current.keys(),
    ]);
    await Promise.all([...entryIds].map((id) => flushEntryNote(id)));
  }, [flushEntryNote]);

  useEffect(() => {
    const flushOnBackground = () => {
      if (!finalizingRef.current) {
        void flushAllNotes().catch(() => {});
      }
    };
    const appSub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') flushOnBackground();
    });
    if (Platform.OS === 'web' && typeof document !== 'undefined' && typeof window !== 'undefined') {
      const onVisibility = () => {
        if (document.visibilityState === 'hidden') flushOnBackground();
      };
      document.addEventListener('visibilitychange', onVisibility);
      window.addEventListener('pagehide', flushOnBackground);
      return () => {
        appSub.remove();
        document.removeEventListener('visibilitychange', onVisibility);
        window.removeEventListener('pagehide', flushOnBackground);
      };
    }
    return () => {
      appSub.remove();
    };
  }, [flushAllNotes]);

  useEffect(() => {
    const mountedRestoreRevision = getRestoreRevision();
    const timers = noteTimersRef.current;
    const pending = pendingNotesRef.current;
    return () => {
      for (const timer of timers.values()) {
        clearTimeout(timer);
      }
      timers.clear();
      const snapshot = [...pending.entries()];
      pending.clear();
      if (
        !finalizingRef.current &&
        getRestoreRevision() === mountedRestoreRevision
      ) {
        for (const [entryId, note] of snapshot) {
          void repository
            .updateExerciseEntryNote(entryId, note)
            .catch(() => { });
        }
      }
    };
  }, [getRestoreRevision, repository]);

  const handleEntryNoteChange = useCallback(
    (entryId: string, nextNote: string) => {
      if (finalizingRef.current) return;
      pendingNotesRef.current.set(entryId, nextNote);
      const existing = noteTimersRef.current.get(entryId);
      if (existing) {
        clearTimeout(existing);
      }
      const timer = setTimeout(() => {
        void flushEntryNote(entryId).catch((err) => {
          Keyboard.dismiss();
          setAlert({
            title: "Couldn't Save Note",
            message:
              err instanceof Error
                ? err.message
                : 'Unable to save exercise note.',
          });
        });
      }, NOTE_SAVE_DEBOUNCE_MS);
      noteTimersRef.current.set(entryId, timer);
    },
    [flushEntryNote]
  );

  const handleEntryNoteBlur = useCallback(
    (entryId: string) => {
      void flushEntryNote(entryId).catch((err) => {
        Keyboard.dismiss();
        setAlert({
          title: "Couldn't Save Note",
          message:
            err instanceof Error
              ? err.message
              : 'Unable to save exercise note.',
        });
      });
    },
    [flushEntryNote]
  );

  async function handleAddExercise(exercise: Exercise) {
    if (finalizingRef.current) return;
    setPickerVisible(false);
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
      Keyboard.dismiss();
      setAlert({
        title: "Couldn't Add Exercise",
        message:
          err instanceof Error ? err.message : 'Unable to add Exercise.',
      });
    }
  }

  const handleReorder = useCallback(
    async (entryId: string, direction: -1 | 1) => {
      if (finalizingRef.current || reorderingRef.current) return;
      const entries = sessionRef.current.entries;
      const index = entries.findIndex((e) => e.id === entryId);
      const targetIndex = index + direction;
      if (index < 0 || targetIndex < 0 || targetIndex >= entries.length) {
        return;
      }

      const orderedIds = entries.map((e) => e.id);
      const [movedId] = orderedIds.splice(index, 1);
      orderedIds.splice(targetIndex, 0, movedId);

      reorderingRef.current = true;
      try {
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
        Keyboard.dismiss();
        setAlert({
          title: "Couldn't Reorder Exercises",
          message:
            err instanceof Error
              ? err.message
              : 'Unable to reorder Exercises.',
        });
      } finally {
        reorderingRef.current = false;
      }
    },
    [repository, sessionId, setActiveSession, settings.hapticsEnabled]
  );

  const handleMoveUp = useCallback(
    (entryId: string) => {
      void handleReorder(entryId, -1);
    },
    [handleReorder]
  );

  const handleMoveDown = useCallback(
    (entryId: string) => {
      void handleReorder(entryId, 1);
    },
    [handleReorder]
  );

  const executeRemoveEntry = useCallback(
    async (entryId: string) => {
      if (finalizingRef.current || removingRef.current) return;
      removingRef.current = true;
      setRemoving(true);
      const targetEntry = sessionRef.current.entries.find(
        (entry) => entry.id === entryId
      );
      const targetSetIds = targetEntry
        ? targetEntry.sets.map((set) => set.id)
        : [];
      for (const id of targetSetIds) {
        deletedSetIdsRef.current.add(id);
      }
      try {
        const inFlight = inFlightNotesRef.current.get(entryId);
        if (inFlight) {
          await inFlight.catch(() => {});
        }
        await repository.removeExerciseEntry(entryId);
        const timer = noteTimersRef.current.get(entryId);
        if (timer) {
          clearTimeout(timer);
          noteTimersRef.current.delete(entryId);
        }
        pendingNotesRef.current.delete(entryId);
        if (rest.timer?.entryId === entryId) void rest.change({ type: 'skip' });
        for (const id of targetSetIds) {
          for (const key of [...failedMutationsRef.current]) {
            if (key.startsWith(`${id}:`)) {
              failedMutationsRef.current.delete(key);
            }
          }
        }
        setActiveSession((prev) => {
          if (!prev || prev.id !== sessionId) return prev;
          const removed = prev.entries.find((entry) => entry.id === entryId);
          if (removed) {
            for (const set of removed.sets) {
              deletedSetIdsRef.current.add(set.id);
              for (const key of [...failedMutationsRef.current]) {
                if (key.startsWith(`${set.id}:`)) {
                  failedMutationsRef.current.delete(key);
                }
              }
            }
          }
          return {
            ...prev,
            entries: prev.entries
              .filter((entry) => entry.id !== entryId)
              .map((entry, idx) => ({ ...entry, entryOrder: idx })),
          };
        });
        setPendingRemove(null);
      } catch (err) {
        for (const id of targetSetIds) {
          deletedSetIdsRef.current.delete(id);
        }
        Keyboard.dismiss();
        setAlert({
          title: "Couldn't Remove Exercise",
          message:
            err instanceof Error ? err.message : 'Unable to remove Exercise.',
        });
      } finally {
        removingRef.current = false;
        setRemoving(false);
      }
    },
    [repository, rest, sessionId, setActiveSession]
  );

  const handleRemoveEntryPress = useCallback(
    async (entryId: string) => {
      if (finalizingRef.current || removingRef.current) return;
      removingRef.current = true;
      setRemoving(true);
      let completedCount = 0;
      let entryName = '';
      try {
        await Promise.allSettled([
          ...pendingUpdatesRef.current,
          ...pendingDeletesRef.current,
        ]);
        const latest = await repository.getActiveSession().catch(() => null);
        const authoritative =
          latest?.entries.find((entry) => entry.id === entryId) ??
          sessionRef.current.entries.find((entry) => entry.id === entryId);
        if (!authoritative) return;
        entryName = authoritative.exerciseName;
        completedCount = authoritative.sets.filter((set) => set.completed).length;
      } finally {
        removingRef.current = false;
        setRemoving(false);
      }
      if (completedCount > 0) {
        triggerWarningHaptic(settings.hapticsEnabled);
        setPendingRemove({
          entryId,
          name: entryName,
          completedCount,
        });
        return;
      }
      await executeRemoveEntry(entryId);
    },
    [executeRemoveEntry, repository, settings.hapticsEnabled]
  );

  const handleAddSet = useCallback(
    async (entryId: string) => {
      if (finalizingRef.current) return;
      try {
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
        Keyboard.dismiss();
        setAlert({
          title: "Couldn't Add Set",
          message: err instanceof Error ? err.message : 'Unable to add Set.',
        });
      }
    },
    [repository, sessionId, setActiveSession, settings.hapticsEnabled]
  );

  const handleAddSetPress = useCallback(
    (entryId: string) => {
      void handleAddSet(entryId);
    },
    [handleAddSet]
  );

  const handleUpdateSet = useCallback(
    async (setId: string, patch: SetUpdatePatch, achievedPR: boolean) => {
      if (finalizingRef.current || deletedSetIdsRef.current.has(setId)) return;
      const patchKeys = (Object.keys(patch) as (keyof SetUpdatePatch)[]).filter(
        (key) => patch[key] !== undefined
      );
      const task = (async () => {
        try {
          const updated = await repository.updateSet(setId, patch);
          for (const key of patchKeys) {
            failedMutationsRef.current.delete(`${setId}:${key}`);
          }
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
          if (
            patch.completed &&
            shouldAutoStartRest(settings.autoStartRestMode, updated.category)
          ) {
            const entry = sessionRef.current.entries.find(
              (e) => e.id === updated.exerciseEntryId
            );
            if (entry)
              void rest.change({
                type: 'start',
                entryId: entry.id,
                seconds:
                  rest.durations[entry.exerciseId] ??
                  settings.defaultRestSeconds,
                remember: false,
              });
          }
          if (achievedPR) {
            triggerSuccessHaptic(settings.hapticsEnabled);
            if (settings.soundEnabled) void chime();
          } else if (patch.completed === true) {
            triggerSetCompleteHaptic(settings.hapticsEnabled);
          }
        } catch (err) {
          if (deletedSetIdsRef.current.has(setId)) return;
          for (const key of patchKeys) {
            failedMutationsRef.current.add(`${setId}:${key}`);
          }
          Keyboard.dismiss();
          setAlert({
            title: "Couldn't Update Set",
            message:
              err instanceof Error ? err.message : 'Unable to update Set.',
          });
        }
      })();
      pendingUpdatesRef.current.add(task);
      try {
        await task;
      } finally {
        pendingUpdatesRef.current.delete(task);
      }
    },
    [chime, repository, rest, sessionId, setActiveSession, settings]
  );

  const handleDeleteSet = useCallback(
    async (setId: string) => {
      if (finalizingRef.current) {
        throw new Error('Session is already finalizing.');
      }
      deletedSetIdsRef.current.add(setId);
      const task = (async () => {
        try {
          await repository.deleteSet(setId);
          for (const key of [...failedMutationsRef.current]) {
            if (key.startsWith(`${setId}:`)) {
              failedMutationsRef.current.delete(key);
            }
          }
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
          deletedSetIdsRef.current.delete(setId);
          Keyboard.dismiss();
          setAlert({
            title: "Couldn't Delete Set",
            message:
              err instanceof Error ? err.message : 'Unable to delete Set.',
          });
          throw err;
        }
      })();
      pendingDeletesRef.current.add(task);
      try {
        await task;
      } finally {
        pendingDeletesRef.current.delete(task);
      }
    },
    [repository, sessionId, setActiveSession]
  );

  async function handleFinishSession() {
    if (finalizingRef.current) return;
    finalizingRef.current = true;
    setFinalizing(true);
    try {
      setConfirmingDiscard(false);
      const [, ...deleteResults] = await Promise.all([
        flushAllNotes(),
        ...pendingUpdatesRef.current,
        ...Array.from(pendingDeletesRef.current, (p) =>
          p.then(
            () => 'ok' as const,
            () => 'failed' as const
          )
        ),
      ]);
      const liveSetIds = new Set(
        sessionRef.current.entries.flatMap((entry) =>
          entry.sets.map((set) => set.id)
        )
      );
      for (const key of [...failedMutationsRef.current]) {
        const failedSetId = key.slice(0, key.lastIndexOf(':'));
        if (
          deletedSetIdsRef.current.has(failedSetId) ||
          !liveSetIds.has(failedSetId)
        ) {
          failedMutationsRef.current.delete(key);
        }
      }
      if (
        deleteResults.includes('failed') ||
        failedMutationsRef.current.size > 0
      ) {
        throw new Error(
          'One or more Set changes failed to save. Re-save or delete the affected Set before finishing.'
        );
      }
      await finishActiveSession();
    } catch (err) {
      Keyboard.dismiss();
      triggerWarningHaptic(settings.hapticsEnabled);
      setAlert({
        title: "Can't Finish Session",
        message:
          err instanceof Error
            ? err.message
            : 'Complete at least one Set before finishing this Session.',
      });
    } finally {
      finalizingRef.current = false;
      setFinalizing(false);
    }
  }

  function handleRequestDiscard() {
    if (finalizingRef.current) return;
    Keyboard.dismiss();
    triggerWarningHaptic(settings.hapticsEnabled);
    setConfirmingDiscard(true);
    setAlert(null);
  }

  async function handleConfirmDiscard() {
    if (finalizingRef.current) return;
    finalizingRef.current = true;
    setFinalizing(true);
    for (const timer of noteTimersRef.current.values()) {
      clearTimeout(timer);
    }
    noteTimersRef.current.clear();
    pendingNotesRef.current.clear();
    try {
      setConfirmingDiscard(false);
      await discardActiveSession();
    } catch (err) {
      Keyboard.dismiss();
      setAlert({
        title: "Couldn't Discard Session",
        message:
          err instanceof Error
            ? err.message
            : 'Unable to discard Active Session.',
      });
    } finally {
      finalizingRef.current = false;
      setFinalizing(false);
    }
  }

  const handleOpenActions = useCallback(
    (entryId: string) => {
      if (finalizingRef.current) return;
      Keyboard.dismiss();
      triggerLightHaptic(settings.hapticsEnabled);
      setActionEntryId(entryId);
    },
    [settings.hapticsEnabled]
  );

  const handleOpenGlobalCalculators = useCallback(() => {
    if (finalizingRef.current) return;
    Keyboard.dismiss();
    triggerLightHaptic(settings.hapticsEnabled);
    router.push('/calculators');
  }, [router, settings.hapticsEnabled]);

  const handleOpenPlateCalcForEntry = useCallback(
    (entryId: string) => {
      if (finalizingRef.current) return;
      const entry = sessionRef.current.entries.find((e) => e.id === entryId);
      if (!entry) return;
      const catalogMatch = exerciseById.get(entry.exerciseId);
      const lastHistory = exerciseHistory(completedSessions, entry.exerciseId)[0];
      const suggestedWeight = resolveEntryTargetWeight(entry, lastHistory);
      const barWeight = defaultWarmupBarWeight(catalogMatch, entry.unit);
      setActionEntryId(null);
      Keyboard.dismiss();
      router.push({
        pathname: '/calculators',
        params: {
          tab: 'plates',
          entryId: entry.id,
          barWeight: String(barWeight),
          ...(suggestedWeight !== null ? { weight: String(suggestedWeight) } : {}),
        },
      });
    },
    [completedSessions, exerciseById, router]
  );

  const handleInsertWarmups = useCallback(
    async (
      entryId: string,
      warmups: readonly WarmupSetInput[],
      replaceExistingWarmups: boolean
    ) => {
      if (finalizingRef.current) return;
      const currentEntry = sessionRef.current.entries.find(
        (e) => e.id === entryId
      );
      const removedWarmupIds =
        replaceExistingWarmups && currentEntry
          ? currentEntry.sets
              .filter((s) => s.category === 'warmup' && !s.completed)
              .map((s) => s.id)
          : [];
      for (const id of removedWarmupIds) {
        deletedSetIdsRef.current.add(id);
      }
      try {
        const updatedEntry = await repository.prependWarmupSets(
          entryId,
          warmups,
          { replaceExistingWarmups }
        );
        for (const id of removedWarmupIds) {
          for (const key of [...failedMutationsRef.current]) {
            if (key.startsWith(`${id}:`)) {
              failedMutationsRef.current.delete(key);
            }
          }
        }
        setActiveSession((prev) =>
          prev && prev.id === sessionId
            ? {
                ...prev,
                entries: prev.entries.map((entry) =>
                  entry.id === entryId ? updatedEntry : entry
                ),
              }
            : prev
        );
        setWarmupEntryId(null);
        triggerSetCompleteHaptic(settings.hapticsEnabled);
      } catch (err) {
        for (const id of removedWarmupIds) {
          deletedSetIdsRef.current.delete(id);
        }
        throw err;
      }
    },
    [repository, sessionId, setActiveSession, settings.hapticsEnabled]
  );

  const executeSwapExercise = useCallback(
    async (entryId: string, replacement: Exercise, confirmed = false) => {
      if (finalizingRef.current || swappingRef.current) return;
      swappingRef.current = true;
      setSwapping(true);
      try {
        const settled = await Promise.allSettled([
          ...pendingUpdatesRef.current,
          ...pendingDeletesRef.current,
        ]);
        if (settled.some((r) => r.status === 'rejected')) {
          throw new Error(
            'A pending Set change failed. Retry or fix it before swapping.'
          );
        }
        await flushEntryNote(entryId);
        const latest = await repository.getActiveSession();
        const targetEntry =
          latest?.entries.find((entry) => entry.id === entryId) ??
          sessionRef.current.entries.find((entry) => entry.id === entryId);
        if (!targetEntry) {
          setSwapEntryId(null);
          setPendingSwap(null);
          return;
        }
        if (!confirmed) {
          const completedCount = targetEntry.sets.filter((s) => s.completed).length;
          if (completedCount > 0) {
            triggerWarningHaptic(settings.hapticsEnabled);
            setPendingSwap({
              entryId: targetEntry.id,
              fromName: targetEntry.exerciseName,
              completedCount,
              replacement,
            });
            return;
          }
        }
        const oldSetIds = targetEntry.sets.map((set) => set.id);
        for (const id of oldSetIds) {
          deletedSetIdsRef.current.add(id);
        }
        try {
          const swapped = await repository.replaceExerciseEntry(entryId, {
            exerciseId: replacement.id,
            exerciseName: replacement.name,
          });
          if (rest.timer?.entryId === entryId) {
            void rest.change({ type: 'skip' });
          }
          for (const id of oldSetIds) {
            for (const key of [...failedMutationsRef.current]) {
              if (key.startsWith(`${id}:`)) {
                failedMutationsRef.current.delete(key);
              }
            }
          }
          setActiveSession((prev) =>
            prev && prev.id === sessionId
              ? {
                  ...prev,
                  entries: prev.entries.map((entry) =>
                    entry.id === entryId ? swapped : entry
                  ),
                }
              : prev
          );
          setSwapEntryId(null);
          setPendingSwap(null);
          triggerSetCompleteHaptic(settings.hapticsEnabled);
        } catch (err) {
          for (const id of oldSetIds) {
            deletedSetIdsRef.current.delete(id);
          }
          throw err;
        }
      } catch (err) {
        Keyboard.dismiss();
        setAlert({
          title: "Couldn't Swap Exercise",
          message:
            err instanceof Error ? err.message : 'Unable to swap Exercise.',
        });
      } finally {
        swappingRef.current = false;
        setSwapping(false);
      }
    },
    [flushEntryNote, repository, rest, sessionId, setActiveSession, settings.hapticsEnabled]
  );

  const handleSelectSwapReplacement = useCallback(
    async (replacement: Exercise) => {
      if (!swapEntryId || finalizingRef.current || swappingRef.current) return;
      const targetId = swapEntryId;
      setSwapEntryId(null);
      swappingRef.current = true;
      setSwapping(true);
      let shouldSwapDirectly = false;
      try {
        const settled = await Promise.allSettled([
          ...pendingUpdatesRef.current,
          ...pendingDeletesRef.current,
        ]);
        if (settled.some((r) => r.status === 'rejected')) {
          Keyboard.dismiss();
          setAlert({
            title: "Couldn't Swap Exercise",
            message:
              'A pending Set change failed. Retry or fix it before swapping.',
          });
          return;
        }
        const latest = await repository.getActiveSession();
        const entry = latest?.entries.find((item) => item.id === targetId);
        if (!entry) return;
        const entryHasFailedMutation = entry.sets.some((set) =>
          [...failedMutationsRef.current].some((key) =>
            key.startsWith(`${set.id}:`)
          )
        );
        if (entryHasFailedMutation) {
          Keyboard.dismiss();
          setAlert({
            title: "Couldn't Swap Exercise",
            message:
              'One or more Set edits on this Exercise failed to save. Fix or delete them before swapping.',
          });
          return;
        }
        const completedCount = entry.sets.filter((set) => set.completed).length;
        if (completedCount > 0) {
          triggerWarningHaptic(settings.hapticsEnabled);
          setPendingSwap({
            entryId: entry.id,
            fromName: entry.exerciseName,
            completedCount,
            replacement,
          });
          return;
        }
        shouldSwapDirectly = true;
      } catch (err) {
        Keyboard.dismiss();
        setAlert({
          title: "Couldn't Swap Exercise",
          message:
            err instanceof Error ? err.message : 'Unable to swap Exercise.',
        });
        return;
      } finally {
        swappingRef.current = false;
        setSwapping(false);
      }
      if (shouldSwapDirectly) {
        await executeSwapExercise(targetId, replacement);
      }
    },
    [executeSwapExercise, repository, settings.hapticsEnabled, swapEntryId]
  );

  const actionEntryIndex = actionEntryId
    ? session.entries.findIndex((e) => e.id === actionEntryId)
    : -1;
  const actionEntry =
    actionEntryIndex >= 0 ? session.entries[actionEntryIndex] : null;
  const actionCatalog = actionEntry
    ? exerciseById.get(actionEntry.exerciseId)
    : undefined;
  const actionIsBw = actionEntry
    ? isBodyweightExercise(
        actionCatalog ?? {
          id: actionEntry.exerciseId,
          name: actionEntry.exerciseName,
        }
      )
    : false;
  const actionSuggestedWeight = useMemo(() => {
    if (!actionEntryId || actionIsBw) return null;
    const entry = session.entries.find((e) => e.id === actionEntryId);
    if (!entry) return null;
    const lastHistory = exerciseHistory(completedSessions, entry.exerciseId)[0];
    return resolveEntryTargetWeight(entry, lastHistory);
  }, [actionEntryId, actionIsBw, completedSessions, session.entries]);

  const warmupEntry = warmupEntryId
    ? session.entries.find((e) => e.id === warmupEntryId) ?? null
    : null;
  const warmupCatalog = warmupEntry
    ? exerciseById.get(warmupEntry.exerciseId)
    : undefined;
  const warmupInitialWeight = useMemo(() => {
    if (!warmupEntryId) return null;
    const entry = session.entries.find((e) => e.id === warmupEntryId);
    if (!entry) return null;
    const lastHistory = exerciseHistory(completedSessions, entry.exerciseId)[0];
    return resolveEntryTargetWeight(entry, lastHistory);
  }, [completedSessions, session.entries, warmupEntryId]);
  const warmupInitialBarWeight = warmupEntry
    ? defaultWarmupBarWeight(warmupCatalog, warmupEntry.unit)
    : 0;

  const swapEntry = swapEntryId
    ? session.entries.find((e) => e.id === swapEntryId) ?? null
    : null;
  const swapContext = useMemo(() => {
    if (!swapEntryId) return null;
    const entry = session.entries.find((e) => e.id === swapEntryId);
    if (!entry) return null;
    const source =
      exerciseById.get(entry.exerciseId) ??
      importedExercise(entry.exerciseId, entry.exerciseName);
    const inSessionIds = new Set(session.entries.map((e) => e.exerciseId));
    return { source, inSessionIds };
  }, [exerciseById, session.entries, swapEntryId]);

  const autoTitle = sessionAutoTitle(session, exerciseById);
  const displayTitle = sessionDisplayTitle(session, exerciseById);

  async function handleSaveSessionName(nextName: string) {
    if (finalizingRef.current || savingName) return;
    setSavingName(true);
    setRenameError('');
    try {
      const normalized = await repository.updateActiveSessionName(
        sessionId,
        nextName
      );
      setActiveSession((prev) =>
        prev && prev.id === sessionId
          ? { ...prev, routineName: normalized }
          : prev
      );
      setRenaming(false);
      triggerLightHaptic(settings.hapticsEnabled);
    } catch (err) {
      triggerWarningHaptic(settings.hapticsEnabled);
      setRenameError(
        err instanceof Error ? err.message : 'Unable to rename Session.'
      );
    } finally {
      setSavingName(false);
    }
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={hasTopBanner ? [] : ['top']}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.stickyHeader}>
          <View style={styles.stickyHeaderInner}>
            <View style={styles.liveHeading}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Rename session, currently ${displayTitle}`}
                disabled={finalizing}
                hitSlop={6}
                onPress={() => {
                  Keyboard.dismiss();
                  setRenameError('');
                  setRenaming(true);
                }}
                style={({ pressed }) => [
                  styles.liveTitleRow,
                  pressed && styles.liveTitlePressed,
                  finalizing && styles.disabledControl,
                ]}
              >
                <Text style={styles.liveTitle} numberOfLines={1}>
                  {displayTitle}
                </Text>
                <Pencil color={colors.inkMuted} size={13} strokeWidth={2} />
              </Pressable>
              <ElapsedTimer key={sessionStartedAt} startedAt={sessionStartedAt} />
            </View>

            <View style={styles.headerActions}>
              <PressScale
                scaleDown={0.93}
                accessibilityRole="button"
                accessibilityLabel="Open Plate and E1RM Calculators"
                disabled={finalizing}
                onPress={handleOpenGlobalCalculators}
                style={({ pressed }) => [
                  styles.discardButton,
                  pressed && styles.pressedSurface,
                  finalizing && styles.disabledControl,
                ]}
              >
                <Calculator color={colors.inkPrimary} size={18} strokeWidth={2} />
              </PressScale>

              <PressScale
                scaleDown={0.93}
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
              </PressScale>

              <PressScale
                scaleDown={0.96}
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
              </PressScale>
            </View>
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
            session.entries.map((entry) => {
              const catalogMatch = exerciseById.get(entry.exerciseId);
              const isBw = isBodyweightExercise(
                catalogMatch ?? {
                  id: entry.exerciseId,
                  name: entry.exerciseName,
                }
              );

              return (
                <Animated.View
                  key={entry.id}
                  layout={reduced ? undefined : ENTRY_LAYOUT}
                >
                  <ExerciseEntryCard
                    key={`${entry.id}:${entry.exerciseId}`}
                    entry={entry}
                    primaryMuscle={catalogMatch?.primaryMuscle}
                    isBodyweight={isBw}
                    onOpenActions={handleOpenActions}
                    onAddSet={handleAddSetPress}
                    onUpdateSet={handleUpdateSet}
                    onDeleteSet={handleDeleteSet}
                    onNoteChange={handleEntryNoteChange}
                    onNoteBlur={handleEntryNoteBlur}
                  />
                </Animated.View>
              );
            })
          )}

          <PressScale
            scaleDown={0.98}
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
          </PressScale>
          <SaveRoutine key={session.id} session={session} />
        </ScrollView>
      </KeyboardAvoidingView>

      <ExercisePickerModal
        visible={pickerVisible || swapEntry !== null}
        customExercises={customExercises}
        deletedBuiltinIds={deletedBuiltinIds}
        favoriteIds={favoriteIds}
        swapContext={swapContext}
        onClose={() => {
          setPickerVisible(false);
          setSwapEntryId(null);
        }}
        onSelect={(exercise) => {
          if (swapEntry) {
            void handleSelectSwapReplacement(exercise);
          } else {
            void handleAddExercise(exercise);
          }
        }}
        onCreateExercise={onCreateExercise}
      />

      <ExerciseActionsModal
        visible={actionEntry !== null}
        entry={actionEntry}
        primaryMuscle={actionCatalog?.primaryMuscle}
        isBodyweight={actionIsBw}
        suggestedWeight={actionSuggestedWeight}
        canMoveUp={actionEntryIndex > 0}
        canMoveDown={
          actionEntryIndex >= 0 && actionEntryIndex < session.entries.length - 1
        }
        hapticsEnabled={settings.hapticsEnabled}
        onClose={() => setActionEntryId(null)}
        onOpenPlateCalculator={() => {
          if (actionEntry) handleOpenPlateCalcForEntry(actionEntry.id);
        }}
        onOpenWarmupGenerator={() => {
          if (actionEntry) {
            setActionEntryId(null);
            setWarmupEntryId(actionEntry.id);
          }
        }}
        onOpenSwapExercise={() => {
          if (actionEntry) {
            setActionEntryId(null);
            setSwapEntryId(actionEntry.id);
          }
        }}
        onMoveUp={() => {
          if (actionEntry) handleMoveUp(actionEntry.id);
        }}
        onMoveDown={() => {
          if (actionEntry) handleMoveDown(actionEntry.id);
        }}
        onRemoveEntry={() => {
          if (actionEntry) void handleRemoveEntryPress(actionEntry.id);
        }}
      />

      <WarmupGeneratorModal
        visible={warmupEntry !== null}
        entry={warmupEntry}
        initialWorkingWeight={warmupInitialWeight}
        initialBarWeight={warmupInitialBarWeight}
        availablePlates={
          warmupEntry
            ? settings.availablePlates[warmupEntry.unit]
            : settings.availablePlates[settings.preferredUnit]
        }
        hapticsEnabled={settings.hapticsEnabled}
        onClose={() => setWarmupEntryId(null)}
        onInsert={async (warmups, replaceExistingWarmups) => {
          if (warmupEntry) {
            await handleInsertWarmups(
              warmupEntry.id,
              warmups,
              replaceExistingWarmups
            );
          }
        }}
      />

      <ConfirmDialog
        visible={pendingSwap !== null}
        title="Swap Exercise?"
        message={
          pendingSwap
            ? `Replace ${pendingSwap.fromName} with ${pendingSwap.replacement.name}? ${pendingSwap.completedCount} completed ${pendingSwap.completedCount === 1 ? 'Set' : 'Sets'} will be cleared.`
            : ''
        }
        cancelLabel="Keep Current"
        confirmLabel={swapping ? 'Swapping...' : 'Swap Exercise'}
        disabled={swapping}
        onCancel={() => setPendingSwap(null)}
        onConfirm={() => {
          if (pendingSwap) {
            void executeSwapExercise(
              pendingSwap.entryId,
              pendingSwap.replacement,
              true
            );
          }
        }}
      />

      <ConfirmDialog
        visible={pendingRemove !== null}
        title="Remove Exercise?"
        message={
          pendingRemove
            ? `Remove ${pendingRemove.name}? ${pendingRemove.completedCount} completed ${pendingRemove.completedCount === 1 ? 'Set' : 'Sets'} will be permanently deleted.`
            : ''
        }
        cancelLabel="Keep Exercise"
        confirmLabel={removing ? 'Removing...' : 'Remove Exercise'}
        disabled={removing}
        onCancel={() => {
          if (!removing) setPendingRemove(null);
        }}
        onConfirm={() => {
          if (pendingRemove) {
            void executeRemoveEntry(pendingRemove.entryId);
          }
        }}
      />

      <ConfirmDialog
        visible={confirmingDiscard}
        title="Discard Active Session?"
        message="All logged Sets in this Active Session will be permanently deleted and will not be saved to history."
        cancelLabel="Keep Logging"
        confirmLabel={finalizing ? 'Discarding...' : 'Hold to Discard'}
        holdingLabel="Keep holding…"
        holdToConfirm
        confirmAccessibilityLabel="Hold to Confirm Discard Session"
        disabled={finalizing}
        onHoldStart={() => triggerLightHaptic(settings.hapticsEnabled)}
        onCancel={() => setConfirmingDiscard(false)}
        onConfirm={() => void handleConfirmDiscard()}
      />

      <RenameSessionDialog
        visible={renaming}
        initialValue={session.routineName ?? ''}
        autoTitle={autoTitle}
        error={renameError || undefined}
        saving={savingName}
        onCancel={() => {
          setRenameError('');
          setRenaming(false);
        }}
        onSave={(value) => void handleSaveSessionName(value)}
      />

      <AlertDialog
        visible={alert !== null}
        title={alert?.title ?? ''}
        message={alert?.message ?? ''}
        onDismiss={() => setAlert(null)}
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
    paddingTop: spacing.md,
    paddingBottom: spacing.bottomSafe,
    gap: spacing.md,
    maxWidth: 720,
    width: '100%',
    alignSelf: 'center',
  },
  stickyHeader: {
    backgroundColor: colors.surfaceRecessed,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle,
    paddingHorizontal: spacing.screen,
    paddingVertical: spacing.sm,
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
  liveHeading: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  liveTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    alignSelf: 'flex-start',
    maxWidth: '100%',
  },
  liveTitlePressed: {
    opacity: 0.72,
  },
  liveTitle: {
    ...typography.sectionHeader,
    color: colors.inkPrimary,
    flexShrink: 1,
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
  helperText: {
    ...typography.body,
    color: colors.inkSecondary,
  },
});
