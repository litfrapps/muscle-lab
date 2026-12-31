import {
  colors,
  fonts,
  radii,
  spacing,
  touchTargets,
  typography,
} from '@/theme/tokens';
import { useState, useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import {
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import {
  GestureDetector,
  GestureHandlerRootView,
  ScrollView as GestureScrollView,
  usePanGesture,
} from 'react-native-gesture-handler';
import { scheduleOnRN } from 'react-native-worklets';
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
import { MOTION_EASING } from '@/theme/motion';
import { Action, AlertDialog, ConfirmDialog, ui } from './Controls';
import { ExercisePickerModal } from './ExercisePickerModal';
import { PressScale } from './Motion';
import {
  triggerLightHaptic,
  triggerSelectionHaptic,
  triggerWarningHaptic,
} from '@/utils/haptics';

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

function computeDropIndexWorklet(
  from: number,
  dy: number,
  count: number,
  heights: number[]
): number {
  'worklet';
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
  itemCount,
  item,
  canDrag,
  activeIndexSV,
  targetIndexSV,
  dragYSV,
  dragHeightSV,
  heightsSV,
  itemCountSV,
  onLayoutHeight,
  onChangeTarget,
  onMoveStep,
  onRemove,
  onDragGrab,
  onDragStep,
  onDragFinish,
}: {
  index: number;
  itemCount: number;
  item: Routine['items'][number];
  canDrag: boolean;
  activeIndexSV: SharedValue<number>;
  targetIndexSV: SharedValue<number>;
  dragYSV: SharedValue<number>;
  dragHeightSV: SharedValue<number>;
  heightsSV: SharedValue<number[]>;
  itemCountSV: SharedValue<number>;
  onLayoutHeight: (index: number, height: number) => void;
  onChangeTarget: (index: number, target: number) => void;
  onMoveStep: (index: number, delta: -1 | 1) => void;
  onRemove: (index: number) => void;
  onDragGrab: () => void;
  onDragStep: () => void;
  onDragFinish: (commit: boolean, from: number, to: number) => void;
}) {
  const reduced = useReducedMotion();

  const pan = usePanGesture({
    enabled: canDrag,
    activeOffsetY: [-4, 4],
    onActivate: () => {
      if (activeIndexSV.get() >= 0) return;
      activeIndexSV.set(index);
      targetIndexSV.set(index);
      dragYSV.set(0);
      const h = heightsSV.get()[index] ?? 104;
      dragHeightSV.set(h);
      scheduleOnRN(onDragGrab);
    },
    onUpdate: (e) => {
      if (activeIndexSV.get() !== index) return;
      dragYSV.set(e.translationY);
      const nextTarget = computeDropIndexWorklet(
        index,
        e.translationY,
        itemCountSV.get(),
        heightsSV.get()
      );
      if (nextTarget !== targetIndexSV.get()) {
        targetIndexSV.set(nextTarget);
        scheduleOnRN(onDragStep);
      }
    },
    onDeactivate: (e) => {
      const from = activeIndexSV.get();
      const to = targetIndexSV.get();
      if (from !== index) return;
      const commit = !e.canceled && from >= 0 && to >= 0 && from !== to;
      if (!commit) {
        activeIndexSV.set(-1);
        targetIndexSV.set(-1);
        dragYSV.set(0);
      }
      scheduleOnRN(onDragFinish, commit, from, to);
    },
  });

  const animatedRowStyle = useAnimatedStyle(() => {
    const active = activeIndexSV.get();
    if (active === index) {
      return {
        zIndex: 20,
        borderColor: colors.crimsonPrimary,
        backgroundColor: colors.surfaceElevated,
        transform: [
          { translateY: dragYSV.get() },
          { scale: reduced ? 1 : 1.02 },
        ],
      };
    }
    if (active < 0) {
      return {
        zIndex: 0,
        borderColor: colors.borderSubtle,
        backgroundColor: colors.surfaceCard,
        transform: [{ translateY: 0 }, { scale: 1 }],
      };
    }
    const to = targetIndexSV.get();
    const shift = dragHeightSV.get() + ITEM_GAP;
    let offset = 0;
    if (active < to && index > active && index <= to) {
      offset = -shift;
    } else if (active > to && index >= to && index < active) {
      offset = shift;
    }
    return {
      zIndex: 0,
      borderColor: colors.borderSubtle,
      backgroundColor: colors.surfaceCard,
      transform: [
        {
          translateY: reduced
            ? offset
            : withTiming(offset, {
              duration: 180,
              easing: MOTION_EASING.easeOut,
            }),
        },
        { scale: 1 },
      ],
    };
  });

  return (
    <Animated.View
      onLayout={(e) => onLayoutHeight(index, e.nativeEvent.layout.height)}
      style={[styles.exerciseCard, animatedRowStyle]}
    >
      <Text style={styles.exerciseName}>{item.exerciseName}</Text>
      <View style={styles.itemControls}>
        <GestureDetector gesture={pan}>
          <View
            accessible
            accessibilityRole="button"
            accessibilityLabel={'Reorder ' + item.exerciseName}
            accessibilityHint="Drag up or down, or use actions to move"
            accessibilityState={{ disabled: !canDrag }}
            accessibilityActions={[
              ...(index > 0
                ? [{ name: 'moveUp', label: `Move ${item.exerciseName} up` }]
                : []),
              ...(index < itemCount - 1
                ? [
                  {
                    name: 'moveDown',
                    label: `Move ${item.exerciseName} down`,
                  },
                ]
                : []),
            ]}
            onAccessibilityAction={(e) => {
              if (e.nativeEvent.actionName === 'moveUp') {
                onMoveStep(index, -1);
              } else if (e.nativeEvent.actionName === 'moveDown') {
                onMoveStep(index, 1);
              }
            }}
            style={[
              styles.iconButton,
              styles.dragHandle,
              !canDrag && styles.disabled,
            ]}
          >
            <GripVertical
              color={colors.inkMuted}
              size={18}
              strokeWidth={2}
            />
          </View>
        </GestureDetector>

        <View style={styles.stepper}>
          <PressScale
            scaleDown={0.92}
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
          </PressScale>
          <View style={styles.setsReadout}>
            <Text style={styles.setsValue}>{item.target}</Text>
            <Text style={styles.setsUnit}>
              {item.target === 1 ? 'set' : 'sets'}
            </Text>
          </View>
          <PressScale
            scaleDown={0.92}
            accessibilityRole="button"
            accessibilityLabel={'More Sets for ' + item.exerciseName}
            onPress={() => onChangeTarget(index, item.target + 1)}
            style={({ pressed }) => [
              styles.stepperButton,
              pressed && styles.pressedSurface,
            ]}
          >
            <Plus color={colors.inkPrimary} size={16} strokeWidth={2.2} />
          </PressScale>
        </View>

        <PressScale
          scaleDown={0.92}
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
        </PressScale>
      </View>
    </Animated.View>
  );
}

export function SaveRoutine({
  session,
  onSaved,
  label = 'Save as Routine',
  style,
}: {
  session: Session;
  onSaved?: () => void;
  label?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const { repository } = useRepository();
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  if (!session.entries.length) return null;
  return (
    <Action
      label={saving ? 'Saving Routine...' : message || label}
      disabled={saving || message === 'Routine saved'}
      style={style}
      onPress={() => {
        if (savingRef.current || message === 'Routine saved') return;
        savingRef.current = true;
        setSaving(true);
        void repository
          .saveRoutine(fromSession(session))
          .then(() => {
            setMessage('Routine saved');
            onSaved?.();
          })
          .catch(() => setMessage('Retry saving Routine'))
          .finally(() => {
            savingRef.current = false;
            setSaving(false);
          });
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
  const { repository, ready } = useRepository();
  const { setActiveSession, dismissLastCompleted, lastCompletedSession, settings } =
    useActiveSession();
  const reduced = useReducedMotion();
  const [list, setList] = useState<Routine[]>([]);
  const [selected, setSelected] = useState<Routine | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [draft, edit] = useState<Routine | null>(null);
  const [picker, showPicker] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [isDraggingRow, setIsDraggingRow] = useState(false);
  const heightsRef = useRef<number[]>([]);
  const activeIndexSV = useSharedValue(-1);
  const targetIndexSV = useSharedValue(-1);
  const dragYSV = useSharedValue(0);
  const dragHeightSV = useSharedValue(104);
  const heightsSV = useSharedValue<number[]>([]);
  const itemCountSV = useSharedValue(0);

  useEffect(() => {
    const count = draft?.items.length ?? 0;
    itemCountSV.set(count);
    if (heightsRef.current.length !== count) {
      heightsRef.current = heightsRef.current.slice(0, count);
      heightsSV.set([...heightsRef.current]);
    }
  }, [draft?.id, draft?.items.length, heightsSV, itemCountSV]);

  useLayoutEffect(() => {
    activeIndexSV.set(-1);
    targetIndexSV.set(-1);
    dragYSV.set(0);
  }, [activeIndexSV, dragYSV, draft?.items, targetIndexSV]);

  const reload = useCallback(
    () => repository.listRoutines().then(setList),
    [repository]
  );
  const handleLayoutHeight = useCallback(
    (index: number, height: number) => {
      if (heightsRef.current[index] === height) return;
      heightsRef.current[index] = height;
      heightsSV.set([...heightsRef.current]);
    },
    [heightsSV]
  );
  const handleChangeTarget = useCallback(
    (index: number, target: number) => {
      triggerSelectionHaptic(settings.hapticsEnabled);
      edit((prev) => {
        if (!prev) return prev;
        const items = [...prev.items];
        items[index] = { ...items[index], target };
        return { ...prev, items };
      });
    },
    [settings.hapticsEnabled]
  );
  const handleRemoveItem = useCallback(
    (index: number) => {
      heightsRef.current.splice(index, 1);
      heightsSV.set([...heightsRef.current]);
      edit((prev) => {
        if (!prev) return prev;
        const items = [...prev.items];
        items.splice(index, 1);
        return { ...prev, items };
      });
    },
    [heightsSV]
  );
  const handleDragGrab = useCallback(() => {
    setIsDraggingRow(true);
    triggerLightHaptic(settings.hapticsEnabled);
  }, [settings.hapticsEnabled]);
  const handleDragStep = useCallback(() => {
    triggerSelectionHaptic(settings.hapticsEnabled);
  }, [settings.hapticsEnabled]);
  const handleMoveStep = useCallback(
    (index: number, delta: -1 | 1) => {
      edit((prev) => {
        if (!prev) return prev;
        const target = index + delta;
        if (target < 0 || target >= prev.items.length) return prev;
        const items = [...prev.items];
        const [moved] = items.splice(index, 1);
        items.splice(target, 0, moved);
        return { ...prev, items };
      });
      triggerLightHaptic(settings.hapticsEnabled);
    },
    [settings.hapticsEnabled]
  );
  const handleDragFinish = useCallback(
    (commit: boolean, from: number, to: number) => {
      setIsDraggingRow(false);
      if (!commit || from === to) return;
      triggerLightHaptic(settings.hapticsEnabled);
      edit((prev) => {
        if (!prev) return prev;
        const items = [...prev.items];
        const [moved] = items.splice(from, 1);
        items.splice(to, 0, moved);
        return { ...prev, items };
      });
    },
    [settings.hapticsEnabled]
  );
  useFocusEffect(
    useCallback(() => {
      if (!ready) return;
      void reload().catch(() => setError('Unable to load Routines.'));
    }, [ready, reload])
  );
  async function run(fn: () => Promise<unknown>) {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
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
    } finally {
      busyRef.current = false;
      setBusy(false);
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
      <PressScale
        key={r.id}
        scaleDown={0.98}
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
      </PressScale>
    );
  }
  const draftCounts = draft ? routineCounts(draft.items) : null;
  const selectedCounts = selected ? routineCounts(selected.items) : null;
  const closeEditor = () => {
    activeIndexSV.set(-1);
    targetIndexSV.set(-1);
    dragYSV.set(0);
    setIsDraggingRow(false);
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
          animationType={reduced ? 'fade' : 'slide'}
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
                <PressScale
                  scaleDown={0.98}
                  accessibilityRole="button"
                  accessibilityLabel={'Start ' + selected.name}
                  disabled={busy}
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
                    pressed && !busy && { backgroundColor: colors.crimsonPressed },
                    busy && styles.disabled,
                  ]}
                >
                  <Play
                    color={colors.obsidianGround}
                    size={18}
                    strokeWidth={2.4}
                  />
                  <Text style={styles.saveButtonText}>
                    {busy ? 'STARTING...' : 'START ROUTINE'}
                  </Text>
                </PressScale>
              </View>
            </View>
            <ConfirmDialog
              withinModal
              visible={confirmDelete}
              title={`Delete ${selected.name}?`}
              message="This removes the saved routine. Past completed sessions stay intact."
              cancelAccessibilityLabel="Cancel deletion"
              confirmLabel={busy ? 'Deleting...' : 'Delete Routine'}
              confirmAccessibilityLabel={'Confirm delete ' + selected.name}
              disabled={busy}
              error={error || undefined}
              onCancel={() => {
                if (busy) return;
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
          animationType={reduced ? 'fade' : 'slide'}
          onRequestClose={error ? () => setError('') : closeEditor}
        >
          <GestureHandlerRootView style={styles.flex}>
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
                    <PressScale
                      scaleDown={0.93}
                      accessibilityRole="button"
                      accessibilityLabel="Close"
                      onPress={closeEditor}
                      style={({ pressed }) => [
                        styles.iconButton,
                        pressed && styles.pressedSurface,
                      ]}
                    >
                      <X color={colors.inkPrimary} size={20} strokeWidth={2} />
                    </PressScale>
                  </View>

                  <GestureScrollView
                    style={styles.flex}
                    scrollEnabled={!isDraggingRow}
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
                        {draft.items.map((item, i) => (
                          <RoutineExerciseRow
                            key={i}
                            index={i}
                            itemCount={draft.items.length}
                            item={item}
                            canDrag={draft.items.length > 1}
                            activeIndexSV={activeIndexSV}
                            targetIndexSV={targetIndexSV}
                            dragYSV={dragYSV}
                            dragHeightSV={dragHeightSV}
                            heightsSV={heightsSV}
                            itemCountSV={itemCountSV}
                            onLayoutHeight={handleLayoutHeight}
                            onChangeTarget={handleChangeTarget}
                            onMoveStep={handleMoveStep}
                            onRemove={handleRemoveItem}
                            onDragGrab={handleDragGrab}
                            onDragStep={handleDragStep}
                            onDragFinish={handleDragFinish}
                          />
                        ))}
                      </View>
                    )}

                    <PressScale
                      scaleDown={0.98}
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
                    </PressScale>
                  </GestureScrollView>

                  <View style={styles.footer}>
                    <PressScale
                      scaleDown={0.98}
                      accessibilityRole="button"
                      accessibilityLabel="Save Routine"
                      disabled={busy}
                      onPress={() => void run(() => repository.saveRoutine(draft))}
                      style={({ pressed }) => [
                        styles.saveButton,
                        pressed && !busy && { backgroundColor: colors.crimsonPressed },
                        busy && styles.disabled,
                      ]}
                    >
                      <Text style={styles.saveButtonText}>
                        {busy ? 'SAVING...' : 'SAVE ROUTINE'}
                      </Text>
                    </PressScale>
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
          </GestureHandlerRootView>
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
