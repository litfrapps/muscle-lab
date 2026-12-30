import {
  memo,
  type ComponentRef,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Keyboard,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import Animated, {
  cancelAnimation,
  Extrapolation,
  FadeIn,
  FadeInDown,
  interpolate,
  ReduceMotion,
  useAnimatedProps,
  useAnimatedReaction,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Svg, { Path } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';
import { Check, Trash2 } from 'lucide-react-native';
import {
  AnimatedPopoverCard,
  AnimatedScrim,
  PressScale,
} from '@/components/Motion';
import { parseRepsInput, parseWeightInput } from '@/domain/sessions';
import type {
  SessionSet,
  SetCategory,
  SetUpdatePatch,
  WeightUnit,
} from '@/domain/types';
import {
  MOTION_DURATION,
  MOTION_EASING,
  MOTION_SPRING,
  projectMomentum,
} from '@/theme/motion';
import {
  colors,
  radii,
  spacing,
  touchTargets,
  typography,
} from '@/theme/tokens';
import {
  suspectReps,
  type PersonalRecord,
} from '@/domain/progression';
import { useActiveSession } from '@/data/ActiveSessionProvider';
import {
  triggerLightHaptic,
  triggerSetCompleteHaptic,
  triggerWarningHaptic,
} from '@/utils/haptics';
import { Action, Sheet, ui } from './Controls';

export interface SetRowModalHost {
  openCategory: (opts: {
    setOrder: number;
    category: SetCategory;
    onSelect: (next: SetCategory) => void;
  }) => void;
  openTypoGuard: (opts: {
    reps: number;
    onFix: () => void;
    onKeep: () => void;
  }) => void;
}

interface SetRowProps {
  set: SessionSet;
  sets: SessionSet[];
  ghost?: { weight: number; reps: number };
  record?: PersonalRecord;
  unit: WeightUnit;
  isBodyweight: boolean;
  modalHost?: SetRowModalHost;
  onUpdate: (setId: string, patch: SetUpdatePatch) => Promise<void>;
  onDelete: (setId: string) => Promise<void>;
}

interface SetCategoryOption {
  id: SetCategory;
  badge: string | null;
  label: string;
  description: string;
}

export const SET_CATEGORY_OPTIONS: readonly SetCategoryOption[] = [
  {
    id: 'working',
    badge: null,
    label: 'Working Set',
    description: 'Standard set counted in volume and PRs.',
  },
  {
    id: 'warmup',
    badge: 'W',
    label: 'Warmup Set',
    description: 'Light prep set excluded from volume and PRs.',
  },
  {
    id: 'failure',
    badge: 'F',
    label: 'To Failure',
    description: 'Taken to concentric failure (0 RIR).',
  },
  {
    id: 'dropset',
    badge: 'D',
    label: 'Dropset',
    description: 'Immediate weight drop with no rest.',
  },
];

const CATEGORY_META: Record<SetCategory, SetCategoryOption> = {
  working: SET_CATEGORY_OPTIONS[0],
  warmup: SET_CATEGORY_OPTIONS[1],
  failure: SET_CATEGORY_OPTIONS[2],
  dropset: SET_CATEGORY_OPTIONS[3],
};

const AnimatedPath = Animated.createAnimatedComponent(Path);
const CHECK_PATH_LENGTH = 20;

const DELETE_THRESHOLD = 76;
const FLICK_MIN_DISTANCE = 36;
const MENU_ESTIMATED_HEIGHT = 256;
const MENU_MAX_WIDTH = 276;
const PR_ENTER = FadeInDown.duration(220).easing(MOTION_EASING.easeOut);
const PR_REDUCED_ENTER = FadeIn.duration(MOTION_DURATION.reducedFade);

interface MenuAnchor {
  x: number;
  y: number;
  width: number;
  height: number;
}

export const SetRow = memo(function SetRow({
  set,
  sets,
  ghost,
  record,
  unit,
  isBodyweight,
  modalHost,
  onUpdate,
  onDelete,
}: SetRowProps) {
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const [weightText, setWeightText] = useState(
    set.weight !== null ? String(set.weight) : ''
  );
  const [repsText, setRepsText] = useState(
    set.reps !== null ? String(set.reps) : ''
  );
  const isWeightFocusedRef = useRef(false);
  const prevWeightRef = useRef(set.weight);
  useEffect(() => {
    if (set.weight !== prevWeightRef.current) {
      prevWeightRef.current = set.weight;
      if (isWeightFocusedRef.current) return;
      setWeightText((current) => {
        const parsed = parseWeightInput(current);
        const alreadyMatches =
          (set.weight === null && parsed.kind === 'empty') ||
          (set.weight !== null &&
            parsed.kind === 'valid' &&
            parsed.value === set.weight);
        return alreadyMatches
          ? current
          : set.weight !== null
            ? String(set.weight)
            : '';
      });
    }
  }, [set.weight]);
  const [missingHighlight, setMissingHighlight] = useState(false);
  const [menuAnchor, setMenuAnchor] = useState<MenuAnchor | null>(null);
  const categoryTriggerRef = useRef<ComponentRef<typeof View>>(null);
  const mountedRef = useRef(true);
  const kbCleanupRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      kbCleanupRef.current?.();
    };
  }, []);

  const { settings } = useActiveSession();
  const [pending, setPending] = useState<SetUpdatePatch | null>(null);

  const reducedMotion = useReducedMotion();
  const translateX = useSharedValue(0);
  const contextX = useSharedValue(0);
  const rowWidth = useSharedValue(320);
  const isDeleting = useSharedValue(false);
  const checkScale = useSharedValue(1);
  const checkDraw = useSharedValue(1);
  const prRingProgress = useSharedValue(1);
  const prSweepProgress = useSharedValue(1);
  const prevCompletedRef = useRef(set.completed);
  const prevRecordRef = useRef(record);

  useEffect(() => {
    const justCompleted = set.completed && !prevCompletedRef.current;
    const justPR = Boolean(record) && record !== prevRecordRef.current;
    prevCompletedRef.current = set.completed;
    prevRecordRef.current = record;
    if (reducedMotion || (!justCompleted && !justPR)) return;

    if (justCompleted) {
      checkDraw.set(0);
      checkDraw.set(
        withTiming(1, { duration: 220, easing: MOTION_EASING.easeOut })
      );
    }

    const peak = justPR ? 1.2 : 1.1;
    checkScale.set(
      withSequence(
        withTiming(peak, { duration: 90, easing: MOTION_EASING.easeOut }),
        withSpring(1, MOTION_SPRING.check)
      )
    );

    if (justPR) {
      prRingProgress.set(0);
      prRingProgress.set(
        withTiming(1, { duration: 420, easing: MOTION_EASING.easeOut })
      );
      prSweepProgress.set(0);
      prSweepProgress.set(
        withTiming(1, { duration: 380, easing: MOTION_EASING.easeOut })
      );
    }
  }, [
    checkDraw,
    checkScale,
    prRingProgress,
    prSweepProgress,
    record,
    reducedMotion,
    set.completed,
  ]);

  const checkAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: checkScale.get() }],
  }));

  const checkPathProps = useAnimatedProps(() => ({
    strokeDashoffset: (1 - checkDraw.get()) * CHECK_PATH_LENGTH,
  }));

  const prRingStyle = useAnimatedStyle(() => {
    const p = prRingProgress.get();
    return {
      opacity: p < 0.99 ? interpolate(p, [0, 0.2, 1], [0.9, 0.75, 0]) : 0,
      transform: [{ scale: interpolate(p, [0, 1], [0.9, 1.55]) }],
    };
  });

  const prSweepStyle = useAnimatedStyle(() => {
    const p = prSweepProgress.get();
    const w = Math.max(rowWidth.get(), 320);
    return {
      opacity: p < 0.99 ? interpolate(p, [0, 0.25, 0.8, 1], [0, 0.26, 0.22, 0]) : 0,
      transform: [
        { translateX: interpolate(p, [0, 1], [-48, w + 48]) },
        { skewX: '-16deg' },
      ],
    };
  });

  const dismissKeyboard = useCallback(() => {
    Keyboard.dismiss();
  }, []);

  const fireThresholdHaptic = useCallback(() => {
    triggerLightHaptic(settings.hapticsEnabled);
  }, [settings.hapticsEnabled]);

  const commitDelete = useCallback(() => {
    triggerSetCompleteHaptic(settings.hapticsEnabled);
    void onDelete(set.id).catch(() => {
      cancelAnimation(translateX);
      isDeleting.set(false);
      translateX.set(
        withSpring(0, {
          duration: 300,
          dampingRatio: 1,
          reduceMotion: ReduceMotion.System,
        })
      );
    });
  }, [isDeleting, onDelete, set.id, settings.hapticsEnabled, translateX]);

  useAnimatedReaction(
    () => translateX.get() <= -DELETE_THRESHOLD && !isDeleting.get(),
    (armed, wasArmed) => {
      if (armed && !wasArmed) {
        scheduleOnRN(fireThresholdHaptic);
      }
    },
    [fireThresholdHaptic]
  );

  const panConfig = useMemo(
    () => ({
      enabled: !settings.showSetDeleteButton,
      activeOffsetX: [-12, 12] as [number, number],
      failOffsetY: [-10, 10] as [number, number],
      onActivate: () => {
        'worklet';
        if (isDeleting.get()) return;
        cancelAnimation(translateX);
        contextX.set(translateX.get());
        scheduleOnRN(dismissKeyboard);
      },
      onUpdate: (e: { translationX: number }) => {
        'worklet';
        if (isDeleting.get()) return;
        const next = contextX.get() + e.translationX;
        translateX.set(next > 0 ? 0 : next);
      },
      onDeactivate: (e: { canceled: boolean; velocityX: number }) => {
        'worklet';
        if (isDeleting.get()) return;
        const current = translateX.get();
        const projected = current + projectMomentum(e.velocityX);
        const shouldDelete =
          !e.canceled &&
          (current <= -DELETE_THRESHOLD ||
            (current <= -FLICK_MIN_DISTANCE &&
              projected <= -DELETE_THRESHOLD * 1.35));

        if (shouldDelete) {
          isDeleting.set(true);
          scheduleOnRN(commitDelete);
          const exitTarget = -Math.max(rowWidth.get(), 320);
          translateX.set(
            withTiming(exitTarget, {
              duration: reducedMotion ? 0 : 180,
              easing: MOTION_EASING.easeOut,
            })
          );
        } else {
          translateX.set(
            withSpring(0, {
              duration: 300,
              dampingRatio: 1,
              velocity: e.velocityX,
              reduceMotion: ReduceMotion.System,
            })
          );
        }
      },
    }),
    [
      commitDelete,
      contextX,
      dismissKeyboard,
      isDeleting,
      reducedMotion,
      rowWidth,
      settings.showSetDeleteButton,
      translateX,
    ]
  );

  const panGesture = usePanGesture(panConfig);

  const rowAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.get() }],
  }));

  const backdropStyle = useAnimatedStyle(() => ({
    opacity: interpolate(
      translateX.get(),
      [0, -18],
      [0, 1],
      Extrapolation.CLAMP
    ),
  }));

  const armedBackdropStyle = useAnimatedStyle(() => ({
    opacity: interpolate(
      translateX.get(),
      [-DELETE_THRESHOLD + 8, -DELETE_THRESHOLD],
      [0, 1],
      Extrapolation.CLAMP
    ),
  }));

  function guardedUpdate(patch: SetUpdatePatch) {
    if (suspectReps({ ...set, ...patch }, sets)) {
      triggerWarningHaptic(settings.hapticsEnabled);
      if (modalHost && patch.reps !== undefined && patch.reps !== null) {
        modalHost.openTypoGuard({
          reps: patch.reps,
          onFix: fix,
          onKeep: () => void onUpdate(set.id, patch),
        });
      } else {
        setPending(patch);
      }
    } else void onUpdate(set.id, patch);
  }

  function fix() {
    if (set.completed) setRepsText(String(set.reps));
    setPending(null);
  }

  function handleWeightChange(raw: string) {
    setWeightText(raw);
    setMissingHighlight(false);
    const parsed = parseWeightInput(raw);
    if (parsed.kind === 'valid') {
      void onUpdate(set.id, { weight: parsed.value });
    } else if (parsed.kind === 'empty' && !set.completed) {
      void onUpdate(set.id, { weight: null });
    }
    // Partial/invalid text like "62." stays in local state until valid without crashing or losing focus.
  }

  function handleRepsChange(raw: string) {
    setRepsText(raw);
    setMissingHighlight(false);
    const parsed = parseRepsInput(raw);
    if (parsed.kind === 'valid') {
      if (set.completed) guardedUpdate({ reps: parsed.value });
      else void onUpdate(set.id, { reps: parsed.value });
    } else if (parsed.kind === 'empty' && !set.completed) {
      void onUpdate(set.id, { reps: null });
    }
  }

  function syncWeightText() {
    if (!set.completed) return;
    const parsed = parseWeightInput(weightText);
    if (parsed.kind === 'invalid' || parsed.kind === 'empty') {
      setWeightText(set.weight !== null ? String(set.weight) : '');
    }
  }

  function syncRepsText() {
    if (!set.completed) return;
    const parsed = parseRepsInput(repsText);
    if (parsed.kind === 'invalid' || parsed.kind === 'empty') {
      setRepsText(set.reps !== null ? String(set.reps) : '');
    }
  }

  function openCategoryMenu() {
    if (modalHost) {
      Keyboard.dismiss();
      modalHost.openCategory({
        setOrder: set.setOrder,
        category: set.category,
        onSelect: handleSelectCategory,
      });
      return;
    }
    const measure = () => {
      if (!mountedRef.current) return;
      const node = categoryTriggerRef.current;
      if (node && typeof node.measureInWindow === 'function') {
        node.measureInWindow((x, y, width, height) => {
          if (mountedRef.current) {
            setMenuAnchor({ x, y, width, height });
          }
        });
      } else {
        setMenuAnchor({ x: 0, y: 0, width: 0, height: 0 });
      }
    };
    kbCleanupRef.current?.();
    if (Keyboard.isVisible()) {
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        sub.remove();
        clearTimeout(fallback);
        kbCleanupRef.current = null;
        measure();
      };
      const sub = Keyboard.addListener('keyboardDidHide', finish);
      const fallback = setTimeout(finish, 250);
      kbCleanupRef.current = () => {
        done = true;
        sub.remove();
        clearTimeout(fallback);
      };
      Keyboard.dismiss();
    } else {
      measure();
    }
  }

  function handleSelectCategory(next: SetCategory) {
    setMenuAnchor(null);
    if (next !== set.category) {
      triggerLightHaptic(settings.hapticsEnabled);
      void onUpdate(set.id, { category: next });
    }
  }

  function handleToggleComplete() {
    if (set.completed) {
      syncWeightText();
      syncRepsText();
      void onUpdate(set.id, { completed: false });
      return;
    }

    const parsedWeight = parseWeightInput(weightText);
    const parsedReps = parseRepsInput(repsText);

    const resolvedWeight =
      parsedWeight.kind === 'valid'
        ? parsedWeight.value
        : parsedWeight.kind === 'empty' && isBodyweight
          ? 0
          : null;
    const resolvedReps = parsedReps.kind === 'valid' ? parsedReps.value : null;

    if (resolvedWeight === null || resolvedReps === null) {
      setMissingHighlight(true);
      return;
    }

    if (parsedWeight.kind === 'empty' && isBodyweight) {
      setWeightText('0');
    }

    setMissingHighlight(false);
    guardedUpdate({
      weight: resolvedWeight,
      reps: resolvedReps,
      completed: true,
    });
  }

  const categoryInfo = CATEGORY_META[set.category];
  const categoryLabel = categoryInfo.badge ?? String(set.setOrder);

  const menuWidth = Math.min(MENU_MAX_WIDTH, Math.max(220, windowWidth - 32));
  const hasAnchor =
    menuAnchor !== null && (menuAnchor.width > 0 || menuAnchor.height > 0);
  const openAbove =
    hasAnchor &&
    menuAnchor.y + menuAnchor.height + MENU_ESTIMATED_HEIGHT + 16 >
      windowHeight;
  const menuLeft = hasAnchor
    ? Math.max(16, Math.min(menuAnchor.x, windowWidth - menuWidth - 16))
    : Math.max(16, (windowWidth - menuWidth) / 2);
  const menuPosition = hasAnchor
    ? openAbove
      ? { left: menuLeft, bottom: Math.max(16, windowHeight - menuAnchor.y + 6) }
      : { left: menuLeft, top: menuAnchor.y + menuAnchor.height + 6 }
    : {
        left: menuLeft,
        top: Math.max(24, (windowHeight - MENU_ESTIMATED_HEIGHT) / 2),
      };

  return (
    <View>
      {pending && (
        <Sheet title="Rep-Typo Guard" close={fix}>
          <Text style={ui.body}>
            {pending.reps} reps is unusually high for this Set. Keep this count?
          </Text>
          <View style={ui.line}>
            <Action label="Fix reps" onPress={fix} />
            <Action
              label="Keep reps"
              primary
              onPress={() => {
                void onUpdate(set.id, pending);
                setPending(null);
              }}
            />
          </View>
        </Sheet>
      )}

      <View
        style={styles.swipeContainer}
        onLayout={(e) => {
          rowWidth.set(e.nativeEvent.layout.width);
        }}
      >
        {!settings.showSetDeleteButton && (
          <>
            <Animated.View
              pointerEvents="none"
              style={[
                StyleSheet.absoluteFill,
                styles.deleteBackdrop,
                backdropStyle,
              ]}
            >
              <Trash2 color={colors.danger} size={15} strokeWidth={2.2} />
              <Text style={styles.deleteBackdropText}>DELETE</Text>
            </Animated.View>

            <Animated.View
              pointerEvents="none"
              style={[
                StyleSheet.absoluteFill,
                styles.deleteBackdropArmed,
                armedBackdropStyle,
              ]}
            >
              <Trash2
                color={colors.obsidianGround}
                size={15}
                strokeWidth={2.4}
              />
              <Text style={styles.deleteBackdropArmedText}>RELEASE</Text>
            </Animated.View>
          </>
        )}

        <GestureDetector gesture={panGesture}>
          <Animated.View style={[styles.row, rowAnimatedStyle]}>
            <View
              pointerEvents="none"
              style={[StyleSheet.absoluteFill, styles.prSweepClip]}
            >
              <Animated.View
                pointerEvents="none"
                style={[styles.prRowSweep, prSweepStyle]}
              />
            </View>
            <View ref={categoryTriggerRef} collapsable={false}>
              <PressScale
                scaleDown={0.93}
                accessibilityRole="button"
                accessibilityLabel={`Set ${set.setOrder} type: ${categoryInfo.label}. Tap to choose`}
                accessibilityState={{ expanded: menuAnchor !== null }}
                accessibilityActions={[
                  { name: 'delete', label: `Delete Set ${set.setOrder}` },
                ]}
                onAccessibilityAction={(event) => {
                  if (event.nativeEvent.actionName === 'delete') {
                    commitDelete();
                  }
                }}
                hitSlop={4}
                onPress={openCategoryMenu}
                style={({ pressed }) => [
                  styles.categoryPill,
                  pressed && styles.pressedSurface,
                ]}
              >
                <Text
                  style={[
                    styles.categoryText,
                    set.category === 'warmup' && styles.categoryWarmupText,
                    set.category === 'failure' && styles.categoryFailureText,
                    set.category === 'dropset' && styles.categoryDropsetText,
                  ]}
                >
                  {categoryLabel}
                </Text>
              </PressScale>
            </View>

            <TextInput
              value={weightText}
              onChangeText={handleWeightChange}
              onFocus={() => {
                isWeightFocusedRef.current = true;
              }}
              onBlur={() => {
                isWeightFocusedRef.current = false;
                syncWeightText();
              }}
              keyboardType="decimal-pad"
              inputMode="decimal"
              placeholder={
                ghost ? String(ghost.weight) : isBodyweight ? '0' : unit
              }
              placeholderTextColor={colors.inkMuted}
              accessibilityLabel={`Set ${set.setOrder} weight in ${unit}`}
              style={[
                styles.numericInput,
                missingHighlight &&
                  parseWeightInput(weightText).kind !== 'valid' &&
                  !isBodyweight &&
                  styles.inputMissing,
              ]}
            />

            <TextInput
              value={repsText}
              onChangeText={handleRepsChange}
              onBlur={syncRepsText}
              keyboardType="number-pad"
              inputMode="numeric"
              placeholder={ghost ? String(ghost.reps) : 'reps'}
              placeholderTextColor={colors.inkMuted}
              accessibilityLabel={`Set ${set.setOrder} reps`}
              style={[
                styles.numericInput,
                missingHighlight &&
                  parseRepsInput(repsText).kind !== 'valid' &&
                  styles.inputMissing,
              ]}
            />

            <View style={styles.checkWrap}>
              <Animated.View
                pointerEvents="none"
                style={[styles.prShockRing, prRingStyle]}
              />
              <Animated.View style={checkAnimatedStyle}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={
                    set.completed
                      ? `Uncomplete Set ${set.setOrder}`
                      : `Complete Set ${set.setOrder}`
                  }
                  accessibilityState={{ selected: set.completed }}
                  hitSlop={4}
                  pressRetentionOffset={16}
                  onPressIn={() => {
                    if (!reducedMotion) {
                      checkScale.set(
                        withTiming(0.9, {
                          duration: 100,
                          easing: MOTION_EASING.easeOut,
                        })
                      );
                    }
                  }}
                  onPressOut={() => {
                    if (!reducedMotion) {
                      checkScale.set(
                        withTiming(1, {
                          duration: MOTION_DURATION.press,
                          easing: MOTION_EASING.easeOut,
                        })
                      );
                    }
                  }}
                  onPress={handleToggleComplete}
                  style={({ pressed }) => [
                    styles.checkButton,
                    set.completed && styles.checkButtonCompleted,
                    record && styles.checkButtonRecord,
                    pressed && { opacity: 0.85 },
                  ]}
                >
                  <Svg width={18} height={18} viewBox="0 0 18 18">
                    <AnimatedPath
                      d="M3.5 9.5 L7.2 13.2 L14.5 5.2"
                      fill="none"
                      stroke={
                        set.completed
                          ? colors.obsidianGround
                          : colors.inkSecondary
                      }
                      strokeWidth={2.6}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeDasharray={CHECK_PATH_LENGTH}
                      animatedProps={checkPathProps}
                    />
                  </Svg>
                </Pressable>
              </Animated.View>
            </View>

            {settings.showSetDeleteButton && (
              <PressScale
                scaleDown={0.92}
                accessibilityRole="button"
                accessibilityLabel={`Delete Set ${set.setOrder}`}
                hitSlop={4}
                onPress={commitDelete}
                style={({ pressed }) => [
                  styles.deleteButton,
                  pressed && styles.pressedSurface,
                ]}
              >
                <Trash2 color={colors.danger} size={16} strokeWidth={2} />
              </PressScale>
            )}
          </Animated.View>
        </GestureDetector>
      </View>

      {missingHighlight && (
        <Text
          accessibilityRole="alert"
          style={[ui.meta, styles.feedbackLine, { color: colors.danger }]}
        >
          {isBodyweight
            ? 'Enter reps to complete this Set.'
            : 'Enter weight and reps to complete this Set.'}
        </Text>
      )}
      {!!record && (
        <Animated.Text
          entering={reducedMotion ? PR_REDUCED_ENTER : PR_ENTER}
          accessibilityLiveRegion="polite"
          style={[ui.meta, styles.feedbackLine, { color: colors.prGold }]}
        >
          {record}
        </Animated.Text>
      )}

      {menuAnchor !== null && (
        <Modal
          visible
          transparent
          statusBarTranslucent
          animationType="none"
          onRequestClose={() => setMenuAnchor(null)}
        >
          <View style={styles.dropdownOverlay}>
            <AnimatedScrim
              accessibilityLabel="Close set type menu"
              onPress={() => setMenuAnchor(null)}
            />
            <AnimatedPopoverCard
              openAbove={openAbove}
              style={[styles.dropdownCard, { width: menuWidth }, menuPosition]}
            >
            <View style={styles.dropdownHeader}>
              <Text style={styles.dropdownTitle}>SET TYPE</Text>
              <Text style={styles.dropdownSetTag}>Set #{set.setOrder}</Text>
            </View>
            {SET_CATEGORY_OPTIONS.map((option) => {
              const selected = option.id === set.category;
              const badgeText = option.badge ?? String(set.setOrder);
              return (
                <Pressable
                  key={option.id}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: selected }}
                  accessibilityLabel={`${option.label}: ${option.description}`}
                  onPress={() => handleSelectCategory(option.id)}
                  style={({ pressed }) => [
                    styles.dropdownItem,
                    selected && styles.dropdownItemSelected,
                    pressed && styles.pressedSurface,
                  ]}
                >
                  <View style={styles.dropdownBadge}>
                    <Text
                      style={[
                        styles.dropdownBadgeText,
                        option.id === 'warmup' && styles.categoryWarmupText,
                        option.id === 'failure' && styles.categoryFailureText,
                        option.id === 'dropset' && styles.categoryDropsetText,
                      ]}
                    >
                      {badgeText}
                    </Text>
                  </View>
                  <View style={styles.dropdownCopy}>
                    <View style={styles.dropdownLabelRow}>
                      <Text style={styles.dropdownLabel}>{option.label}</Text>
                      {selected ? (
                        <Check
                          color={colors.crimsonPrimary}
                          size={14}
                          strokeWidth={2.8}
                        />
                      ) : null}
                    </View>
                    <Text style={styles.dropdownDescription} numberOfLines={2}>
                      {option.description}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
            </AnimatedPopoverCard>
          </View>
        </Modal>
      )}
    </View>
  );
});

const ROW_HEIGHT = 38;

const styles = StyleSheet.create({
  swipeContainer: {
    position: 'relative',
    borderRadius: radii.input,
  },
  deleteBackdrop: {
    backgroundColor: colors.surfaceRecessed,
    borderRadius: radii.input,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingHorizontal: spacing.md,
    gap: spacing.xs,
  },
  deleteBackdropText: {
    ...typography.micro,
    color: colors.danger,
  },
  deleteBackdropArmed: {
    backgroundColor: colors.crimsonPrimary,
    borderRadius: radii.input,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingHorizontal: spacing.md,
    gap: spacing.xs,
  },
  deleteBackdropArmedText: {
    ...typography.micro,
    color: colors.obsidianGround,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    backgroundColor: colors.surfaceCard,
    borderRadius: radii.input,
  },
  prSweepClip: {
    overflow: 'hidden',
    borderRadius: radii.input,
  },
  prRowSweep: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    width: 44,
    backgroundColor: colors.prGold,
    zIndex: 5,
  },
  checkWrap: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  prShockRing: {
    position: 'absolute',
    width: touchTargets.setCheck,
    height: ROW_HEIGHT,
    borderRadius: radii.input,
    borderWidth: 2,
    borderColor: colors.prGold,
  },
  categoryPill: {
    width: ROW_HEIGHT,
    height: ROW_HEIGHT,
    borderRadius: radii.badge,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  categoryText: {
    ...typography.numericInput,
    fontSize: 15,
    color: colors.inkPrimary,
  },
  categoryWarmupText: {
    color: colors.warmupAmber,
  },
  categoryFailureText: {
    color: colors.failureOrange,
  },
  categoryDropsetText: {
    color: colors.dropsetViolet,
  },
  numericInput: {
    flex: 1,
    minWidth: 0,
    height: ROW_HEIGHT,
    borderRadius: radii.input,
    backgroundColor: colors.surfaceRecessed,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    paddingHorizontal: spacing.xs,
    textAlign: 'center',
    ...typography.numericInput,
    fontSize: 15,
    color: colors.inkPrimary,
  },
  inputMissing: {
    borderColor: colors.inkPrimary,
    borderWidth: 2,
  },
  checkButton: {
    width: touchTargets.setCheck,
    height: ROW_HEIGHT,
    borderRadius: radii.input,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkButtonCompleted: {
    backgroundColor: colors.completeGreen,
    borderWidth: 0,
  },
  checkButtonRecord: {
    backgroundColor: colors.prGold,
  },
  deleteButton: {
    width: 36,
    height: ROW_HEIGHT,
    borderRadius: radii.input,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressedSurface: {
    backgroundColor: colors.surfaceInteractive,
  },
  feedbackLine: {
    paddingTop: 2,
    textAlign: 'center',
  },
  dropdownOverlay: {
    flex: 1,
  },
  dropdownCard: {
    position: 'absolute',
    backgroundColor: colors.surfaceElevated,
    borderRadius: radii.control,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    padding: spacing.sm,
    gap: spacing.xs,
    elevation: 12,
    shadowColor: colors.obsidianGround,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.45,
    shadowRadius: 16,
  },
  dropdownHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.xs,
    paddingBottom: spacing.xs,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle,
  },
  dropdownTitle: {
    ...typography.micro,
    color: colors.inkSecondary,
  },
  dropdownSetTag: {
    ...typography.micro,
    color: colors.inkPrimary,
    fontVariant: ['tabular-nums'],
  },
  dropdownItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    padding: spacing.sm,
    borderRadius: radii.badge,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  dropdownItemSelected: {
    backgroundColor: colors.surfaceInteractive,
    borderColor: colors.borderStrong,
  },
  dropdownBadge: {
    width: 24,
    height: 24,
    borderRadius: radii.badge,
    backgroundColor: colors.surfaceCard,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  dropdownBadgeText: {
    ...typography.micro,
    color: colors.inkPrimary,
    fontVariant: ['tabular-nums'],
  },
  dropdownCopy: {
    flex: 1,
    gap: 2,
  },
  dropdownLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.xs,
  },
  dropdownLabel: {
    ...typography.bodyStrong,
    fontSize: 13,
    lineHeight: 16,
    color: colors.inkPrimary,
  },
  dropdownDescription: {
    ...typography.meta,
    fontSize: 11,
    lineHeight: 14,
    color: colors.inkSecondary,
  },
});
