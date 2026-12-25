import {
  colors,
  fonts,
  radii,
  spacing,
  touchTargets,
  typography,
} from '@/theme/tokens';
import { useState, useCallback, useMemo, useRef } from 'react';
import {
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  PanResponder,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from 'expo-router';
import {
  ChevronRight,
  Copy,
  GripVertical,
  Minus,
  Pencil,
  Play,
  Plus,
  Trash2,
  X,
} from 'lucide-react-native';
import { fromSession, type Routine } from '@/domain/routines';
import type { CustomExerciseInput, Session, Exercise } from '@/domain/types';
import { useRepository } from '@/data/RepositoryProvider';
import { useActiveSession } from '@/data/ActiveSessionProvider';
import { Action, AlertDialog, ConfirmDialog, ui } from './Controls';
import { ExercisePickerModal } from './ExercisePickerModal';
import { triggerWarningHaptic } from '@/utils/haptics';

type DragState = { from: number; to: number; dy: number; height: number };

const ITEM_GAP = spacing.sm;

function routineCounts(items: Routine['items']) {
  const exercises = items.length;
  const sets = items.reduce((sum, item) => sum + item.target, 0);
  return {
    exercises,
    sets,
    label: `${exercises} ${exercises === 1 ? 'exercise' : 'exercises'} · ${sets} ${sets === 1 ? 'set' : 'sets'}`,
  };
}

function computeDropIndex(
  from: number,
  dy: number,
  count: number,
  heights: Record<number, number>
): number {
  const step = (k: number) => (heights[k] ?? 104) + ITEM_GAP;
  let target = from;
  let remaining = dy;
  if (remaining > 0) {
    while (target < count - 1 && remaining > step(target + 1) / 2) {
      remaining -= step(target + 1);
      target += 1;
    }
  } else if (remaining < 0) {
    while (target > 0 && -remaining > step(target - 1) / 2) {
      remaining += step(target - 1);
      target -= 1;
    }
  }
  return target;
}

function RoutineExerciseRow({
  index,
  item,
  canDrag,
  isDragging,
  translateY,
  onLayoutHeight,
  onChangeTarget,
  onRemove,
  onDragStart,
  onDragMove,
  onDragEnd,
}: {
  index: number;
  item: Routine['items'][number];
  canDrag: boolean;
  isDragging: boolean;
  translateY: number;
  onLayoutHeight: (index: number, height: number) => void;
  onChangeTarget: (index: number, target: number) => void;
  onRemove: (index: number) => void;
  onDragStart: (index: number) => void;
  onDragMove: (index: number, dy: number) => void;
  onDragEnd: (commit: boolean) => void;
}) {
  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => canDrag,
        onMoveShouldSetPanResponder: () => canDrag,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: () => {
          onDragStart(index);
        },
        onPanResponderMove: (_evt, gesture) => {
          onDragMove(index, gesture.dy);
        },
        onPanResponderRelease: () => {
          onDragEnd(true);
        },
        onPanResponderTerminate: () => {
          onDragEnd(false);
        },
      }),
    [canDrag, index, onDragStart, onDragMove, onDragEnd]
  );

  return (
    <View
      onLayout={(e) => onLayoutHeight(index, e.nativeEvent.layout.height)}
      style={[
        styles.exerciseCard,
        isDragging && styles.exerciseCardDragging,
        translateY !== 0 && { transform: [{ translateY }] },
      ]}
    >
      <Text style={styles.exerciseName}>{item.exerciseName}</Text>
      <View style={styles.itemControls}>
        <View
          accessible
          accessibilityRole="button"
          accessibilityLabel={'Reorder ' + item.exerciseName}
          accessibilityHint="Drag up or down to reposition"
          accessibilityState={{ disabled: !canDrag }}
          {...panResponder.panHandlers}
          style={[
            styles.iconButton,
            styles.dragHandle,
            !canDrag && styles.disabled,
          ]}
        >
          <GripVertical
            color={isDragging ? colors.inkPrimary : colors.inkMuted}
            size={18}
            strokeWidth={2}
          />
        </View>

        <View style={styles.stepper}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={'Fewer Sets for ' + item.exerciseName}
            disabled={item.target === 1}
            onPress={() => onChangeTarget(index, item.target - 1)}
            style={({ pressed }) => [
              styles.stepperButton,
              pressed && styles.pressedSurface,
              item.target === 1 && styles.disabled,
            ]}
          >
            <Minus color={colors.inkPrimary} size={16} strokeWidth={2.2} />
          </Pressable>
          <View style={styles.setsReadout}>
            <Text style={styles.setsValue}>{item.target}</Text>
            <Text style={styles.setsUnit}>
              {item.target === 1 ? 'set' : 'sets'}
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={'More Sets for ' + item.exerciseName}
            onPress={() => onChangeTarget(index, item.target + 1)}
            style={({ pressed }) => [
              styles.stepperButton,
              pressed && styles.pressedSurface,
            ]}
          >
            <Plus color={colors.inkPrimary} size={16} strokeWidth={2.2} />
          </Pressable>
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={'Remove ' + item.exerciseName}
          onPress={() => onRemove(index)}
          style={({ pressed }) => [
            styles.iconButton,
            pressed && styles.pressedSurface,
          ]}
        >
          {({ pressed }) => (
            <Trash2
              color={pressed ? colors.danger : colors.inkSecondary}
              size={18}
              strokeWidth={1.9}
            />
          )}
        </Pressable>
      </View>
    </View>
  );
}

export function SaveRoutine({
  session,
  onSaved,
}: {
  session: Session;
  onSaved?: () => void;
}) {
  const { repository } = useRepository();
  const [message, setMessage] = useState('');
  if (!session.entries.length) return null;
  return (
    <Action
      label={message || 'Save as Routine'}
      disabled={message === 'Routine saved'}
      onPress={() => {
        void repository
          .saveRoutine(fromSession(session))
          .then(() => {
            setMessage('Routine saved');
            onSaved?.();
          })
          .catch(() => setMessage('Retry saving Routine'));
      }}
    />
  );
}

export function Routines({
  customExercises,
  deletedBuiltinIds = [],
  favoriteIds,
  onCreateExercise,
}: {
  customExercises: Exercise[];
  deletedBuiltinIds?: string[];
  favoriteIds: string[];
  onCreateExercise?: (input: CustomExerciseInput) => Promise<Exercise>;
}) {
  const { repository } = useRepository();
  const { setActiveSession, dismissLastCompleted, lastCompletedSession, settings } =
    useActiveSession();
  const [list, setList] = useState<Routine[]>([]);
  const [selected, setSelected] = useState<Routine | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [draft, edit] = useState<Routine | null>(null);
  const [picker, showPicker] = useState(false);
  const [error, setError] = useState('');
  const [drag, setDrag] = useState<DragState | null>(null);
  const heightsRef = useRef<Record<number, number>>({});
  const dragRef = useRef<DragState | null>(null);
  const reload = useCallback(
    () => repository.listRoutines().then(setList),
    [repository]
  );
  const handleLayoutHeight = useCallback((index: number, height: number) => {
    heightsRef.current[index] = height;
  }, []);
  const handleChangeTarget = useCallback((index: number, target: number) => {
    edit((prev) => {
      if (!prev) return prev;
      const items = [...prev.items];
      items[index] = { ...items[index], target };
      return { ...prev, items };
    });
  }, []);
  const handleRemoveItem = useCallback((index: number) => {
    edit((prev) => {
      if (!prev) return prev;
      const items = [...prev.items];
      items.splice(index, 1);
      return { ...prev, items };
    });
  }, []);
  const handleDragStart = useCallback((index: number) => {
    const next: DragState = {
      from: index,
      to: index,
      dy: 0,
      height: heightsRef.current[index] ?? 104,
    };
    dragRef.current = next;
    setDrag(next);
  }, []);
  const handleDragMove = useCallback(
    (index: number, dy: number) => {
      const current = dragRef.current;
      if (!current || current.from !== index) return;
      const count = draft?.items.length ?? 0;
      const to = computeDropIndex(index, dy, count, heightsRef.current);
      const next: DragState = { ...current, to, dy };
      dragRef.current = next;
      setDrag(next);
    },
    [draft?.items.length]
  );
  const handleDragEnd = useCallback((commit: boolean) => {
    const current = dragRef.current;
    dragRef.current = null;
    setDrag(null);
    if (!commit || !current || current.from === current.to) return;
    edit((prev) => {
      if (!prev) return prev;
      const items = [...prev.items];
      const [moved] = items.splice(current.from, 1);
      items.splice(current.to, 0, moved);
      return { ...prev, items };
    });
  }, []);
  useFocusEffect(
    useCallback(() => {
      void reload().catch(() => setError('Unable to load Routines.'));
    }, [reload])
  );
  async function run(fn: () => Promise<unknown>) {
    try {
      setError('');
      await fn();
      edit(null);
      setSelected(null);
      setConfirmDelete(false);
      await reload();
    } catch (e) {
      Keyboard.dismiss();
      triggerWarningHaptic(settings.hapticsEnabled);
      setError(e instanceof Error ? e.message : 'Unable to save changes.');
    }
  }
  const openDetails = (r: Routine) => {
    setError('');
    setConfirmDelete(false);
    setSelected(r);
  };
  const closeDetails = () => {
    setError('');
    setConfirmDelete(false);
    setSelected(null);
  };
  function card(r: Routine) {
    const counts = routineCounts(r.items);
    return (
      <Pressable
        key={r.id}
        accessibilityRole="button"
        accessibilityLabel={`${r.name}, ${counts.label}`}
        accessibilityHint="Opens routine details"
        onPress={() => openDetails(r)}
        style={({ pressed }) => [
          styles.routineCard,
          pressed && styles.routineCardPressed,
        ]}
      >
        <View style={styles.routineCardBody}>
          <Text style={styles.routineCardTitle} numberOfLines={2}>
            {r.name}
          </Text>
          <Text style={styles.routineCardMeta} numberOfLines={1}>
            {counts.label}
          </Text>
        </View>
        <ChevronRight
          color={colors.inkSecondary}
          size={18}
          strokeWidth={2}
        />
      </Pressable>
    );
  }
  const draftCounts = draft ? routineCounts(draft.items) : null;
  const selectedCounts = selected ? routineCounts(selected.items) : null;
  const closeEditor = () => {
    dragRef.current = null;
    setDrag(null);
    setError('');
    edit(null);
  };
  return (
    <>
      {lastCompletedSession && (
        <SaveRoutine
          onSaved={() =>
            void reload().catch(() => setError('Unable to load Routines.'))
          }
          key={lastCompletedSession.id}
          session={lastCompletedSession}
        />
      )}
      <View style={ui.line}>
        <Text style={[ui.title, { flex: 1 }]}>Routines</Text>
        <Action
          label="New Routine"
          onPress={() => {
            setError('');
            edit({ id: '', name: '', items: [] });
          }}
        />
      </View>
      <AlertDialog
        visible={!selected && !draft && Boolean(error)}
        title="Routine Error"
        message={error}
        onDismiss={() => setError('')}
      />
      {list.length > 0 && (
        <View style={styles.routineList}>{list.map(card)}</View>
      )}
      {selected && !draft && (
        <Modal
          visible
          animationType="slide"
          onRequestClose={
            confirmDelete
              ? () => {
                setError('');
                setConfirmDelete(false);
              }
              : error
                ? () => setError('')
                : closeDetails
          }
        >
          <SafeAreaView style={styles.screen}>
            <View style={styles.sheetContainer}>
              <View style={styles.header}>
                <Text
                  accessibilityRole="header"
                  numberOfLines={2}
                  style={[styles.headerTitle, styles.detailHeaderTitle]}
                >
                  {selected.name}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Close"
                  onPress={closeDetails}
                  style={({ pressed }) => [
                    styles.iconButton,
                    pressed && styles.pressedSurface,
                  ]}
                >
                  <X color={colors.inkPrimary} size={20} strokeWidth={2} />
                </Pressable>
              </View>

              <ScrollView
                style={styles.flex}
                contentContainerStyle={styles.scrollContent}
              >
                <View style={styles.sectionRow}>
                  <Text style={styles.sectionTitle}>EXERCISES</Text>
                  <Text style={styles.sectionMeta}>
                    {selectedCounts?.label}
                  </Text>
                </View>

                <View style={styles.detailCard}>
                  {selected.items.map((item, i) => (
                    <View
                      key={`${item.exerciseId}-${i}`}
                      style={[styles.detailRow, i > 0 && styles.detailRowDivider]}
                    >
                      <Text style={styles.detailIndex}>{i + 1}</Text>
                      <Text style={styles.detailExerciseName}>
                        {item.exerciseName}
                      </Text>
                      <Text style={styles.detailTarget}>
                        {item.target} {item.target === 1 ? 'set' : 'sets'}
                      </Text>
                    </View>
                  ))}
                </View>

                <View style={styles.detailActions}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={'Edit ' + selected.name}
                    onPress={() => {
                      const target = selected;
                      closeDetails();
                      edit(target);
                    }}
                    style={({ pressed }) => [
                      styles.detailActionButton,
                      pressed && styles.pressedSurface,
                    ]}
                  >
                    <Pencil
                      color={colors.inkPrimary}
                      size={16}
                      strokeWidth={2}
                    />
                    <Text style={styles.detailActionLabel}>Edit</Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={'Duplicate ' + selected.name}
                    onPress={() => {
                      const target = selected;
                      closeDetails();
                      edit({
                        ...target,
                        id: '',
                        name: target.name + ' copy',
                      });
                    }}
                    style={({ pressed }) => [
                      styles.detailActionButton,
                      pressed && styles.pressedSurface,
                    ]}
                  >
                    <Copy
                      color={colors.inkPrimary}
                      size={16}
                      strokeWidth={2}
                    />
                    <Text style={styles.detailActionLabel}>Duplicate</Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={'Delete ' + selected.name}
                    onPress={() => {
                      triggerWarningHaptic(settings.hapticsEnabled);
                      setError('');
                      setConfirmDelete(true);
                    }}
                    style={({ pressed }) => [
                      styles.detailActionButton,
                      pressed && styles.pressedSurface,
                    ]}
                  >
                    <Trash2
                      color={colors.danger}
                      size={16}
                      strokeWidth={2}
                    />
                    <Text style={styles.detailDangerLabel}>Delete</Text>
                  </Pressable>
                </View>
              </ScrollView>

              <View style={styles.footer}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={'Start ' + selected.name}
                  onPress={() =>
                    void run(async () => {
                      const s = await repository.startActiveSession({
                        routine: selected,
                      });
                      dismissLastCompleted();
                      setActiveSession(s);
                    })
                  }
                  style={({ pressed }) => [
                    styles.saveButton,
                    styles.startButton,
                    pressed && { backgroundColor: colors.crimsonPressed },
                  ]}
                >
                  <Play
                    color={colors.obsidianGround}
                    size={18}
                    strokeWidth={2.4}
                  />
                  <Text style={styles.saveButtonText}>START ROUTINE</Text>
                </Pressable>
              </View>
            </View>
            <ConfirmDialog
              withinModal
              visible={confirmDelete}
              title={`Delete ${selected.name}?`}
              message="This removes the saved routine. Past completed sessions stay intact."
              cancelAccessibilityLabel="Cancel deletion"
              confirmLabel="Delete Routine"
              confirmAccessibilityLabel={'Confirm delete ' + selected.name}
              error={error || undefined}
              onCancel={() => {
                setError('');
                setConfirmDelete(false);
              }}
              onConfirm={() =>
                void run(() => repository.deleteRoutine(selected.id))
              }
            />
            <AlertDialog
              withinModal
              visible={!confirmDelete && Boolean(error)}
              title="Can't Start Routine"
              message={error}
              onDismiss={() => setError('')}
            />
          </SafeAreaView>
        </Modal>
      )}
      {draft && !picker && (
        <Modal
          visible
          animationType="slide"
          onRequestClose={error ? () => setError('') : closeEditor}
        >
          <SafeAreaView style={styles.screen}>
            <KeyboardAvoidingView
              style={styles.flex}
              behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            >
              <View style={styles.sheetContainer}>
                <View style={styles.header}>
                  <Text style={styles.headerTitle}>
                    {draft.id ? 'EDIT ROUTINE' : 'NEW ROUTINE'}
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Close"
                    onPress={closeEditor}
                    style={({ pressed }) => [
                      styles.iconButton,
                      pressed && styles.pressedSurface,
                    ]}
                  >
                    <X color={colors.inkPrimary} size={20} strokeWidth={2} />
                  </Pressable>
                </View>

                <ScrollView
                  style={styles.flex}
                  scrollEnabled={drag === null}
                  keyboardShouldPersistTaps="handled"
                  contentContainerStyle={styles.scrollContent}
                >
                  <TextInput
                    accessibilityLabel="Routine name"
                    placeholder="Routine name"
                    placeholderTextColor={colors.inkMuted}
                    style={styles.nameInput}
                    value={draft.name}
                    onChangeText={(name) => edit({ ...draft, name })}
                  />

                  <View style={styles.sectionRow}>
                    <Text style={styles.sectionTitle}>EXERCISES</Text>
                    <Text style={styles.sectionMeta}>
                      {draft.items.length > 0
                        ? draftCounts?.label
                        : '0 exercises'}
                    </Text>
                  </View>

                  {draft.items.length === 0 ? (
                    <View style={styles.emptyState}>
                      <Text style={styles.emptyTitle}>No exercises yet</Text>
                      <Text style={styles.emptyCopy}>
                        Add movements below to build your routine.
                      </Text>
                    </View>
                  ) : (
                    <View style={styles.exerciseList}>
                      {draft.items.map((item, i) => {
                        let translateY = 0;
                        if (drag) {
                          if (drag.from === i) {
                            translateY = drag.dy;
                          } else {
                            const shift = drag.height + ITEM_GAP;
                            if (drag.from < drag.to && i > drag.from && i <= drag.to) {
                              translateY = -shift;
                            } else if (
                              drag.from > drag.to &&
                              i >= drag.to &&
                              i < drag.from
                            ) {
                              translateY = shift;
                            }
                          }
                        }
                        return (
                          <RoutineExerciseRow
                            key={i}
                            index={i}
                            item={item}
                            canDrag={draft.items.length > 1}
                            isDragging={drag?.from === i}
                            translateY={translateY}
                            onLayoutHeight={handleLayoutHeight}
                            onChangeTarget={handleChangeTarget}
                            onRemove={handleRemoveItem}
                            onDragStart={handleDragStart}
                            onDragMove={handleDragMove}
                            onDragEnd={handleDragEnd}
                          />
                        );
                      })}
                    </View>
                  )}

                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Add Exercise"
                    onPress={() => showPicker(true)}
                    style={({ pressed }) => [
                      styles.addButton,
                      pressed && styles.pressedSurface,
                    ]}
                  >
                    <Plus color={colors.inkPrimary} size={18} strokeWidth={2.2} />
                    <Text style={styles.addButtonText}>Add Exercise</Text>
                  </Pressable>
                </ScrollView>

                <View style={styles.footer}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Save Routine"
                    onPress={() => void run(() => repository.saveRoutine(draft))}
                    style={({ pressed }) => [
                      styles.saveButton,
                      pressed && { backgroundColor: colors.crimsonPressed },
                    ]}
                  >
                    <Text style={styles.saveButtonText}>SAVE ROUTINE</Text>
                  </Pressable>
                </View>
              </View>
            </KeyboardAvoidingView>
            <AlertDialog
              withinModal
              visible={Boolean(error)}
              title="Can't Save Routine"
              message={error}
              onDismiss={() => setError('')}
            />
          </SafeAreaView>
        </Modal>
      )}
      {draft && (
        <ExercisePickerModal
          visible={picker}
          customExercises={customExercises}
          deletedBuiltinIds={deletedBuiltinIds}
          favoriteIds={favoriteIds}
          onCreateExercise={onCreateExercise}
          onClose={() => showPicker(false)}
          onSelect={(e) => {
            edit({
              ...draft,
              items: [
                ...draft.items,
                { exerciseId: e.id, exerciseName: e.name, target: 3 },
              ],
            });
            showPicker(false);
          }}
        />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  routineList: {
    gap: spacing.sm,
  },
  routineCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    minHeight: 60,
    backgroundColor: colors.surfaceCard,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    paddingHorizontal: spacing.card,
    paddingVertical: spacing.md,
  },
  routineCardPressed: {
    backgroundColor: colors.surfaceInteractive,
    borderColor: colors.borderStrong,
  },
  routineCardBody: {
    flex: 1,
    gap: 2,
  },
  routineCardTitle: {
    ...typography.bodyStrong,
    color: colors.inkPrimary,
  },
  routineCardMeta: {
    ...typography.meta,
    color: colors.inkSecondary,
    fontVariant: ['tabular-nums'],
  },
  detailHeaderTitle: {
    flex: 1,
    paddingRight: spacing.sm,
  },
  detailCard: {
    backgroundColor: colors.surfaceCard,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    paddingHorizontal: spacing.card,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
  },
  detailRowDivider: {
    borderTopWidth: 1,
    borderTopColor: colors.borderSubtle,
  },
  detailIndex: {
    ...typography.meta,
    color: colors.inkMuted,
    fontVariant: ['tabular-nums'],
    minWidth: 18,
  },
  detailExerciseName: {
    ...typography.bodyStrong,
    color: colors.inkPrimary,
    flex: 1,
  },
  detailTarget: {
    ...typography.body,
    color: colors.inkSecondary,
    fontVariant: ['tabular-nums'],
    flexShrink: 0,
  },
  detailActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  detailActionButton: {
    flexGrow: 1,
    flexBasis: 96,
    minHeight: touchTargets.minimum,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    backgroundColor: colors.surfaceElevated,
    borderRadius: radii.control,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    paddingHorizontal: spacing.md,
  },
  detailActionLabel: {
    ...typography.bodyStrong,
    color: colors.inkPrimary,
  },
  detailDangerLabel: {
    ...typography.bodyStrong,
    color: colors.danger,
  },
  startButton: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  screen: {
    flex: 1,
    backgroundColor: colors.obsidianGround,
  },
  sheetContainer: {
    flex: 1,
    width: '100%',
    maxWidth: 620,
    alignSelf: 'center',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: spacing.screen,
    paddingRight: spacing.sm,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle,
  },
  headerTitle: {
    ...typography.screenTitle,
    color: colors.inkPrimary,
    fontFamily: fonts.displayBold,
    letterSpacing: 0.6,
  },
  scrollContent: {
    padding: spacing.screen,
    gap: spacing.md,
    paddingBottom: spacing.section,
  },
  nameInput: {
    ...typography.bodyStrong,
    fontSize: 16,
    color: colors.inkPrimary,
    backgroundColor: colors.surfaceRecessed,
    borderRadius: radii.control,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    paddingHorizontal: spacing.card,
    minHeight: touchTargets.primaryCta,
  },
  sectionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.xs,
    gap: spacing.sm,
  },
  sectionTitle: {
    ...typography.sectionHeader,
    color: colors.inkSecondary,
  },
  sectionMeta: {
    ...typography.meta,
    color: colors.inkSecondary,
    fontVariant: ['tabular-nums'],
  },
  exerciseList: {
    gap: ITEM_GAP,
  },
  exerciseCard: {
    backgroundColor: colors.surfaceCard,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    paddingTop: spacing.md,
    paddingBottom: spacing.xs,
    paddingHorizontal: spacing.sm,
    gap: spacing.xs,
  },
  exerciseCardDragging: {
    zIndex: 10,
    elevation: 8,
    backgroundColor: colors.surfaceElevated,
    borderColor: colors.borderStrong,
  },
  exerciseName: {
    ...typography.bodyStrong,
    color: colors.inkPrimary,
    paddingHorizontal: spacing.xs,
  },
  itemControls: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.xs,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surfaceRecessed,
    borderRadius: radii.control,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    overflow: 'hidden',
  },
  stepperButton: {
    width: touchTargets.minimum,
    height: touchTargets.minimum,
    alignItems: 'center',
    justifyContent: 'center',
  },
  setsReadout: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'center',
    minWidth: 58,
    gap: spacing.xs,
  },
  setsValue: {
    ...typography.numericInput,
    color: colors.inkPrimary,
  },
  setsUnit: {
    ...typography.meta,
    color: colors.inkSecondary,
  },
  iconButton: {
    width: touchTargets.minimum,
    height: touchTargets.minimum,
    borderRadius: radii.control,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressedSurface: {
    backgroundColor: colors.surfaceInteractive,
  },
  dragHandle: Platform.select({
    web: { cursor: 'grab', touchAction: 'none', userSelect: 'none' } as never,
    default: {},
  }),
  emptyState: {
    backgroundColor: colors.surfaceRecessed,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    paddingVertical: spacing.section,
    paddingHorizontal: spacing.card,
    alignItems: 'center',
    gap: spacing.xs,
  },
  emptyTitle: {
    ...typography.bodyStrong,
    color: colors.inkPrimary,
  },
  emptyCopy: {
    ...typography.meta,
    color: colors.inkSecondary,
    textAlign: 'center',
  },
  addButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    minHeight: touchTargets.primaryCta,
    backgroundColor: colors.surfaceElevated,
    borderRadius: radii.control,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    paddingHorizontal: spacing.card,
  },
  addButtonText: {
    ...typography.bodyStrong,
    color: colors.inkPrimary,
  },
  footer: {
    paddingHorizontal: spacing.screen,
    paddingTop: spacing.md,
    paddingBottom: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.borderSubtle,
    backgroundColor: colors.obsidianGround,
    gap: spacing.sm,
  },
  saveButton: {
    minHeight: touchTargets.primaryCta,
    borderRadius: radii.control,
    backgroundColor: colors.crimsonPrimary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.card,
  },
  saveButtonText: {
    ...typography.ctaLabel,
    color: colors.obsidianGround,
  },
  disabled: {
    opacity: 0.35,
  },
});
