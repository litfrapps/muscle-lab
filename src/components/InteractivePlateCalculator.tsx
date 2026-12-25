import {
  type ComponentRef,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Keyboard,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
  type LayoutChangeEvent,
} from 'react-native';
import Animated, {
  Easing,
  Extrapolation,
  ReduceMotion,
  cancelAnimation,
  interpolate,
  useAnimatedReaction,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import {
  GestureDetector,
  useExclusiveGestures,
  usePanGesture,
  useTapGesture,
} from 'react-native-gesture-handler';
import { scheduleOnRN } from 'react-native-worklets';
import Svg, { Line, Rect } from 'react-native-svg';
import { ArrowDown, Maximize2, Minimize2 } from 'lucide-react-native';
import {
  BAR_WEIGHT_PRESETS,
  STANDARD_PLATES,
  perSideWeightFromStack,
  summarizePlateStack,
  totalWeightFromStack,
} from '@/domain/plates';
import type { WeightUnit } from '@/domain/types';
import {
  colors,
  fonts,
  platePalette,
  radii,
  spacing,
  touchTargets,
  typography,
} from '@/theme/tokens';
import {
  triggerLightHaptic,
  triggerSetCompleteHaptic,
} from '@/utils/haptics';

interface PlateColorSpec {
  bg: string;
  border: string;
  ink: string;
  grip: string;
}

export interface PlateVisualSpec {
  weight: number;
  label: string;
  color: PlateColorSpec;
  heightRatio: number;
  baseWidth: number;
  rackHeight: number;
}

const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);
const REMOVE_THRESHOLD_LOCAL = 34;
const MAX_VISUAL_PLATES_PER_SIDE = 10;

export function getPlateVisualSpec(
  weight: number,
  unit: WeightUnit
): PlateVisualSpec {
  if (unit === 'kg') {
    switch (weight) {
      case 25:
        return {
          weight,
          label: '25',
          color: platePalette.red,
          heightRatio: 1,
          baseWidth: 18,
          rackHeight: 108,
        };
      case 20:
        return {
          weight,
          label: '20',
          color: platePalette.blue,
          heightRatio: 1,
          baseWidth: 16,
          rackHeight: 108,
        };
      case 15:
        return {
          weight,
          label: '15',
          color: platePalette.yellow,
          heightRatio: 0.86,
          baseWidth: 15,
          rackHeight: 96,
        };
      case 10:
        return {
          weight,
          label: '10',
          color: platePalette.green,
          heightRatio: 0.74,
          baseWidth: 13.5,
          rackHeight: 84,
        };
      case 5:
        return {
          weight,
          label: '5',
          color: platePalette.white,
          heightRatio: 0.6,
          baseWidth: 11.5,
          rackHeight: 72,
        };
      case 2.5:
        return {
          weight,
          label: '2.5',
          color: platePalette.dark,
          heightRatio: 0.5,
          baseWidth: 10.5,
          rackHeight: 62,
        };
      default:
        return {
          weight,
          label: String(weight),
          color: platePalette.chrome,
          heightRatio: 0.42,
          baseWidth: 9.5,
          rackHeight: 54,
        };
    }
  }

  switch (weight) {
    case 45:
      return {
        weight,
        label: '45',
        color: platePalette.red,
        heightRatio: 1,
        baseWidth: 18,
        rackHeight: 108,
      };
    case 35:
      return {
        weight,
        label: '35',
        color: platePalette.blue,
        heightRatio: 0.92,
        baseWidth: 16,
        rackHeight: 98,
      };
    case 25:
      return {
        weight,
        label: '25',
        color: platePalette.yellow,
        heightRatio: 0.82,
        baseWidth: 15,
        rackHeight: 88,
      };
    case 10:
      return {
        weight,
        label: '10',
        color: platePalette.green,
        heightRatio: 0.68,
        baseWidth: 13,
        rackHeight: 76,
      };
    case 5:
      return {
        weight,
        label: '5',
        color: platePalette.white,
        heightRatio: 0.56,
        baseWidth: 11.5,
        rackHeight: 64,
      };
    default:
      return {
        weight,
        label: String(weight),
        color: platePalette.dark,
        heightRatio: 0.46,
        baseWidth: 10.5,
        rackHeight: 56,
      };
  }
}

function formatWeightNum(value: number): string {
  if (!Number.isFinite(value)) return '0';
  const rounded = Math.round(value * 100) / 100;
  return String(rounded);
}

export interface LoadedPlate {
  id: string;
  weight: number;
}

interface PositionedPlate {
  id: string;
  index: number;
  weight: number;
  spec: PlateVisualSpec;
  width: number;
  height: number;
  rightX: number;
  leftX: number;
  topY: number;
}

interface LoadedPlateItemProps {
  item: PositionedPlate;
  zoomScale: number;
  isZoomedOut: boolean;
  zoomProgress: SharedValue<number>;
  removingId: SharedValue<string>;
  removingOffsetY: SharedValue<number>;
  reducedMotion: boolean;
  hapticsEnabled: boolean;
  onRemoveById: (id: string) => void;
}

function LoadedPlateItem({
  item,
  zoomScale,
  isZoomedOut,
  zoomProgress,
  removingId,
  removingOffsetY,
  reducedMotion,
  hapticsEnabled,
  onRemoveById,
}: LoadedPlateItemProps) {
  const localY = useSharedValue(0);
  const entered = useSharedValue(reducedMotion ? 1 : 0);
  const dismissed = useSharedValue(false);

  useEffect(() => {
    if (reducedMotion) {
      entered.set(1);
      return;
    }
    entered.set(
      withTiming(1, {
        duration: 160,
        easing: EASE_OUT,
      })
    );
  }, [entered, reducedMotion]);

  const fireDetent = useCallback(() => {
    triggerLightHaptic(hapticsEnabled);
  }, [hapticsEnabled]);

  const fireReleaseRemoveHaptic = useCallback(() => {
    triggerSetCompleteHaptic(hapticsEnabled);
  }, [hapticsEnabled]);

  const commitRemove = useCallback(() => {
    onRemoveById(item.id);
  }, [item.id, onRemoveById]);

  useAnimatedReaction(
    () => localY.get() >= REMOVE_THRESHOLD_LOCAL && !dismissed.get(),
    (armed, wasArmed) => {
      if (armed && !wasArmed) {
        scheduleOnRN(fireDetent);
      }
    },
    [fireDetent]
  );

  const pan = usePanGesture({
    enabled: !isZoomedOut,
    activeOffsetY: [-8, 8],
    onActivate: () => {
      if (dismissed.get()) return;
      cancelAnimation(localY);
      removingId.set(item.id);
      removingOffsetY.set(0);
    },
    onUpdate: (e) => {
      if (dismissed.get()) return;
      const rawDy = e.translationY / zoomScale;
      // Soft rubber-band resistance if pushed upward; free downward pull off the sleeve.
      const nextY = rawDy < 0 ? rawDy * 0.18 : rawDy;
      localY.set(nextY);
      removingOffsetY.set(nextY);
    },
    onDeactivate: (e) => {
      if (dismissed.get()) return;
      const currentY = localY.get();
      const shouldRemove =
        !e.canceled &&
        (currentY >= REMOVE_THRESHOLD_LOCAL ||
          (currentY >= 16 && e.velocityY >= 480));

      if (shouldRemove) {
        dismissed.set(true);
        scheduleOnRN(fireReleaseRemoveHaptic);
        const exitTarget = Math.max(96, item.height * 0.9);
        const duration = reducedMotion ? 0 : 140;
        removingOffsetY.set(
          withTiming(exitTarget, {
            duration,
            easing: EASE_OUT,
          })
        );
        localY.set(
          withTiming(
            exitTarget,
            {
              duration,
              easing: EASE_OUT,
            },
            (finished) => {
              if (finished) {
                scheduleOnRN(commitRemove);
              }
            }
          )
        );
      } else {
        localY.set(
          withSpring(0, {
            duration: 280,
            dampingRatio: 0.9,
            velocity: e.velocityY / zoomScale,
            reduceMotion: ReduceMotion.System,
          })
        );
        removingOffsetY.set(
          withSpring(0, {
            duration: 280,
            dampingRatio: 0.9,
            velocity: e.velocityY / zoomScale,
            reduceMotion: ReduceMotion.System,
          })
        );
        removingId.set('');
      }
    },
    onFinalize: () => {
      if (!dismissed.get() && removingId.get() === item.id) {
        removingId.set('');
        removingOffsetY.set(0);
      }
    },
  });

  const plateStyle = useAnimatedStyle(() => {
    const y = localY.get();
    const enter = entered.get();
    const dragFade = interpolate(
      y,
      [0, REMOVE_THRESHOLD_LOCAL, REMOVE_THRESHOLD_LOCAL * 2.2],
      [1, 0.78, 0.2],
      Extrapolation.CLAMP
    );
    const enterScale = interpolate(enter, [0, 1], [0.93, 1]);
    return {
      opacity: enter * dragFade,
      transform: [{ translateY: y }, { scale: enterScale }],
    };
  });

  const labelStyle = useAnimatedStyle(() => ({
    opacity: interpolate(
      zoomProgress.get(),
      [0, 0.35],
      [1, 0],
      Extrapolation.CLAMP
    ),
  }));

  const showLabel = item.width >= 9;

  return (
    <GestureDetector gesture={pan}>
      <Animated.View
        accessible={!isZoomedOut}
        accessibilityRole="button"
        accessibilityLabel={`${item.spec.label} plate on sleeve. Drag down or activate to remove pair.`}
        accessibilityActions={[
          { name: 'activate', label: 'Remove plate pair' },
          { name: 'delete', label: 'Remove plate pair' },
        ]}
        onAccessibilityAction={(event) => {
          if (
            event.nativeEvent.actionName === 'delete' ||
            event.nativeEvent.actionName === 'activate'
          ) {
            fireReleaseRemoveHaptic();
            commitRemove();
          }
        }}
        style={[
          styles.loadedPlate,
          {
            left: item.rightX,
            top: item.topY,
            width: item.width,
            height: item.height,
            backgroundColor: item.spec.color.bg,
            borderColor: item.spec.color.border,
          },
          plateStyle,
        ]}
      >
        <View
          pointerEvents="none"
          style={[
            styles.plateHighlightEdge,
            { backgroundColor: item.spec.color.grip },
          ]}
        />
        {showLabel ? (
          <Animated.Text
            pointerEvents="none"
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.55}
            style={[
              styles.loadedPlateLabel,
              {
                color: item.spec.color.ink,
                fontSize: item.width >= 14 ? 11 : 9,
              },
              labelStyle,
            ]}
          >
            {item.spec.label}
          </Animated.Text>
        ) : null}
      </Animated.View>
    </GestureDetector>
  );
}

interface MirroredLeftPlateProps {
  item: PositionedPlate;
  removingId: SharedValue<string>;
  removingOffsetY: SharedValue<number>;
}

function MirroredLeftPlate({
  item,
  removingId,
  removingOffsetY,
}: MirroredLeftPlateProps) {
  const animatedStyle = useAnimatedStyle(() => {
    const active = removingId.get() === item.id;
    const y = active ? removingOffsetY.get() : 0;
    const fade = active
      ? interpolate(
          y,
          [0, REMOVE_THRESHOLD_LOCAL, REMOVE_THRESHOLD_LOCAL * 2.2],
          [1, 0.78, 0.2],
          Extrapolation.CLAMP
        )
      : 1;
    return {
      opacity: fade,
      transform: [{ translateY: y }],
    };
  });

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.loadedPlate,
        {
          left: item.leftX,
          top: item.topY,
          width: item.width,
          height: item.height,
          backgroundColor: item.spec.color.bg,
          borderColor: item.spec.color.border,
        },
        animatedStyle,
      ]}
    />
  );
}

interface RackPlateItemProps {
  spec: PlateVisualSpec;
  rackScale: number;
  unit: WeightUnit;
  enabled: boolean;
  rootOriginX: SharedValue<number>;
  rootOriginY: SharedValue<number>;
  stageLeft: SharedValue<number>;
  stageRight: SharedValue<number>;
  stageTop: SharedValue<number>;
  stageBottom: SharedValue<number>;
  dragActive: SharedValue<number>;
  dragX: SharedValue<number>;
  dragY: SharedValue<number>;
  dragOverBar: SharedValue<boolean>;
  onStartDrag: (plate: number) => void;
  onEndDrag: () => void;
  onDropPlate: (plate: number) => void;
  onTapPlate: (plate: number) => void;
  onTapDisabled: () => void;
}

function RackPlateItem({
  spec,
  rackScale,
  unit,
  enabled,
  rootOriginX,
  rootOriginY,
  stageLeft,
  stageRight,
  stageTop,
  stageBottom,
  dragActive,
  dragX,
  dragY,
  dragOverBar,
  onStartDrag,
  onEndDrag,
  onDropPlate,
  onTapPlate,
  onTapDisabled,
}: RackPlateItemProps) {
  const pressed = useSharedValue(0);
  const isThisDragging = useSharedValue(0);

  const pan = usePanGesture({
    enabled,
    minDistance: 8,
    onBegin: () => {
      pressed.set(withTiming(1, { duration: 100, easing: EASE_OUT }));
    },
    onActivate: (e) => {
      isThisDragging.set(1);
      dragX.set(e.absoluteX - rootOriginX.get());
      dragY.set(e.absoluteY - rootOriginY.get());
      dragOverBar.set(false);
      dragActive.set(1);
      scheduleOnRN(onStartDrag, spec.weight);
    },
    onUpdate: (e) => {
      dragX.set(e.absoluteX - rootOriginX.get());
      dragY.set(e.absoluteY - rootOriginY.get());
      const bottom = stageBottom.get();
      const top = stageTop.get();
      const left = stageLeft.get();
      const right = stageRight.get();
      if (bottom > top && right > left) {
        const insideX = e.absoluteX >= left - 16 && e.absoluteX <= right + 16;
        const insideY = e.absoluteY >= top - 24 && e.absoluteY <= bottom + 24;
        dragOverBar.set(insideX && insideY);
      } else {
        // Fallback only before stage window bounds are measured.
        dragOverBar.set(e.translationY <= -76 && Math.abs(e.translationX) <= 140);
      }
    },
    onDeactivate: (e) => {
      const bottom = stageBottom.get();
      const top = stageTop.get();
      const left = stageLeft.get();
      const right = stageRight.get();
      const insideX =
        right > left
          ? e.absoluteX >= left - 16 && e.absoluteX <= right + 16
          : Math.abs(e.translationX) <= 140;
      const upwardFlickToBar =
        insideX &&
        e.translationY <= -48 &&
        e.velocityY <= -420 &&
        (bottom <= top || e.absoluteY >= top - 24);
      const committed = !e.canceled && (dragOverBar.get() || upwardFlickToBar);
      dragOverBar.set(false);
      dragActive.set(0);
      isThisDragging.set(0);
      if (committed) {
        scheduleOnRN(onDropPlate, spec.weight);
      }
      scheduleOnRN(onEndDrag);
    },
    onFinalize: () => {
      pressed.set(withTiming(0, { duration: 130, easing: EASE_OUT }));
      if (isThisDragging.get() === 1) {
        dragOverBar.set(false);
        dragActive.set(0);
        isThisDragging.set(0);
        scheduleOnRN(onEndDrag);
      }
    },
  });

  const tap = useTapGesture({
    maxDistance: 10,
    onBegin: () => {
      pressed.set(withTiming(1, { duration: 90, easing: EASE_OUT }));
    },
    onDeactivate: (e) => {
      if (e.canceled) return;
      if (enabled) {
        scheduleOnRN(onTapPlate, spec.weight);
      } else {
        scheduleOnRN(onTapDisabled);
      }
    },
    onFinalize: () => {
      pressed.set(withTiming(0, { duration: 130, easing: EASE_OUT }));
    },
  });

  const gesture = useExclusiveGestures(pan, tap);

  const animatedStyle = useAnimatedStyle(() => {
    const scale = interpolate(pressed.get(), [0, 1], [1, 0.95]);
    const draggingDim = isThisDragging.get() === 1 ? 0.35 : 1;
    return {
      opacity: (enabled ? 1 : 0.24) * draggingDim,
      transform: [{ scale }],
    };
  });

  return (
    <GestureDetector gesture={gesture}>
      <Animated.View
        accessible
        accessibilityRole="button"
        accessibilityLabel={
          enabled
            ? `Add ${spec.label} ${unit} plate pair. Tap or drag up onto barbell.`
            : `${spec.label} ${unit} plate disabled. Tap to configure Gym Plates.`
        }
        accessibilityState={{ disabled: !enabled }}
        accessibilityActions={[
          {
            name: 'activate',
            label: enabled ? `Add ${spec.label} ${unit} pair` : 'Open Gym Plates',
          },
        ]}
        onAccessibilityAction={(event) => {
          if (event.nativeEvent.actionName === 'activate') {
            if (enabled) {
              onTapPlate(spec.weight);
            } else {
              onTapDisabled();
            }
          }
        }}
        style={[
          styles.rackPlate,
          {
            height: Math.max(44, Math.round(spec.rackHeight * rackScale)),
            backgroundColor: enabled ? spec.color.bg : colors.surfaceRecessed,
            borderColor: enabled ? spec.color.border : colors.borderSubtle,
          },
          animatedStyle,
        ]}
      >
        <View
          pointerEvents="none"
          style={[
            styles.rackGrip,
            {
              backgroundColor: enabled
                ? spec.color.grip
                : colors.borderStrong,
            },
          ]}
        />
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.7}
          style={[
            styles.rackPlateWeight,
            { color: enabled ? spec.color.ink : colors.inkMuted },
          ]}
        >
          {spec.label}
        </Text>
        <View
          pointerEvents="none"
          style={[
            styles.rackGrip,
            {
              backgroundColor: enabled
                ? spec.color.grip
                : colors.borderStrong,
            },
          ]}
        />
      </Animated.View>
    </GestureDetector>
  );
}

export interface InteractivePlateCalculatorProps {
  unit: WeightUnit;
  hapticsEnabled: boolean;
  enabledPlates: readonly number[];
  barWeight: number;
  stack: readonly LoadedPlate[];
  totalWeightOverride?: number;
  perSideWeightOverride?: number;
  totalPlateCountOverride?: number;
  targetInput: string;
  notice: string | null;
  isErrorNotice?: boolean;
  onChangeBarWeight: (preset: number) => void;
  onChangeTargetInput: (text: string) => void;
  onAddPlate: (plate: number) => void;
  onRemovePlateById: (id: string) => void;
  onClear: () => void;
  onOpenGymPlates: () => void;
}

export function InteractivePlateCalculator({
  unit,
  hapticsEnabled,
  enabledPlates,
  barWeight,
  stack,
  totalWeightOverride,
  perSideWeightOverride,
  totalPlateCountOverride,
  targetInput,
  notice,
  isErrorNotice = false,
  onChangeBarWeight,
  onChangeTargetInput,
  onAddPlate,
  onRemovePlateById,
  onClear,
  onOpenGymPlates,
}: InteractivePlateCalculatorProps) {
  const { height: windowHeight } = useWindowDimensions();
  const rackScale = windowHeight < 680 ? 0.78 : windowHeight < 760 ? 0.88 : 1;
  const reducedMotion = useReducedMotion();
  const rootRef = useRef<ComponentRef<typeof View>>(null);
  const stageRef = useRef<ComponentRef<typeof View>>(null);

  const [stageSize, setStageSize] = useState({ width: 326, height: 196 });
  const [isZoomedOut, setIsZoomedOut] = useState(false);
  const [draggingPlate, setDraggingPlate] = useState<number | null>(null);

  // Shared values kept 100% on the UI thread for 60/120fps motion.
  const zoomProgress = useSharedValue(0);
  const rootOriginX = useSharedValue(0);
  const rootOriginY = useSharedValue(0);
  const stageLeft = useSharedValue(0);
  const stageRight = useSharedValue(0);
  const stageTop = useSharedValue(0);
  const stageBottom = useSharedValue(0);
  const dragActive = useSharedValue(0);
  const dragX = useSharedValue(0);
  const dragY = useSharedValue(0);
  const dragOverBar = useSharedValue(false);
  const removingId = useSharedValue('');
  const removingOffsetY = useSharedValue(0);

  useEffect(() => {
    removingId.set('');
    removingOffsetY.set(0);
  }, [removingId, removingOffsetY, stack]);

  const remeasureBounds = useCallback(() => {
    rootRef.current?.measureInWindow((x, y) => {
      if (Number.isFinite(x) && Number.isFinite(y)) {
        rootOriginX.set(x);
        rootOriginY.set(y);
      }
    });
    stageRef.current?.measureInWindow((x, y, w, h) => {
      if (
        Number.isFinite(x) &&
        Number.isFinite(y) &&
        Number.isFinite(w) &&
        Number.isFinite(h) &&
        w > 0 &&
        h > 0
      ) {
        stageLeft.set(x);
        stageRight.set(x + w);
        stageTop.set(y);
        stageBottom.set(y + h);
      }
    });
  }, [rootOriginX, rootOriginY, stageBottom, stageLeft, stageRight, stageTop]);

  const handleRootLayout = useCallback(() => {
    remeasureBounds();
  }, [remeasureBounds]);

  const handleStageLayout = useCallback(
    (e: LayoutChangeEvent) => {
      const { width, height } = e.nativeEvent.layout;
      if (width > 0 && height > 0) {
        setStageSize((prev) =>
          Math.abs(prev.width - width) < 1 && Math.abs(prev.height - height) < 1
            ? prev
            : { width, height }
        );
      }
      remeasureBounds();
    },
    [remeasureBounds]
  );

  // Fire one crisp detent haptic the instant a dragged plate enters the barbell drop zone.
  const fireDropZoneHaptic = useCallback(() => {
    triggerLightHaptic(hapticsEnabled);
  }, [hapticsEnabled]);

  useAnimatedReaction(
    () => dragOverBar.get(),
    (over, wasOver) => {
      if (over && !wasOver) {
        scheduleOnRN(fireDropZoneHaptic);
      }
    },
    [fireDropZoneHaptic]
  );

  const setZoom = useCallback(
    (nextZoomedOut: boolean, withFeedback = true) => {
      setIsZoomedOut(nextZoomedOut);
      if (withFeedback) {
        triggerLightHaptic(hapticsEnabled);
      }
      zoomProgress.set(
        withSpring(nextZoomedOut ? 1 : 0, {
          duration: 380,
          dampingRatio: 0.92,
          reduceMotion: ReduceMotion.System,
        })
      );
    },
    [hapticsEnabled, zoomProgress]
  );

  const toggleZoom = useCallback(() => {
    Keyboard.dismiss();
    setZoom(!isZoomedOut, true);
  }, [isZoomedOut, setZoom]);

  const handleStartDrag = useCallback(
    (plate: number) => {
      Keyboard.dismiss();
      remeasureBounds();
      setDraggingPlate(plate);
      triggerLightHaptic(hapticsEnabled);
      if (isZoomedOut) {
        setZoom(false, false);
      }
    },
    [hapticsEnabled, isZoomedOut, remeasureBounds, setZoom]
  );

  const handleEndDrag = useCallback(() => {
    setDraggingPlate(null);
  }, []);

  const handleDropPlate = useCallback(
    (plate: number) => {
      triggerSetCompleteHaptic(hapticsEnabled);
      onAddPlate(plate);
    },
    [hapticsEnabled, onAddPlate]
  );

  const handleTapPlate = useCallback(
    (plate: number) => {
      Keyboard.dismiss();
      if (isZoomedOut) {
        setZoom(false, false);
      }
      triggerLightHaptic(hapticsEnabled);
      onAddPlate(plate);
    },
    [hapticsEnabled, isZoomedOut, onAddPlate, setZoom]
  );

  const stageTap = useTapGesture({
    maxDistance: 10,
    onDeactivate: (e) => {
      if (e.canceled) return;
      scheduleOnRN(toggleZoom);
    },
  });

  const standardPlates = STANDARD_PLATES[unit];
  const barPresets = BAR_WEIGHT_PRESETS[unit];
  const enabledSet = useMemo(() => new Set(enabledPlates), [enabledPlates]);
  const rackSpecs = useMemo(
    () => standardPlates.map((w) => getPlateVisualSpec(w, unit)),
    [standardPlates, unit]
  );

  const stackWeights = useMemo(() => stack.map((item) => item.weight), [stack]);
  const totalWeight =
    totalWeightOverride ?? totalWeightFromStack(stackWeights, barWeight);
  const perSideWeight =
    perSideWeightOverride ?? perSideWeightFromStack(stackWeights);
  const visibleStack = useMemo(
    () => stack.slice(0, MAX_VISUAL_PLATES_PER_SIDE),
    [stack]
  );
  const effectiveTotalPlates = totalPlateCountOverride ?? stack.length;
  const hiddenExtraCount = Math.max(0, effectiveTotalPlates - visibleStack.length);
  const stackSummaryLabel = useMemo(() => {
    const summary = summarizePlateStack(stackWeights);
    if (summary.length === 0) return 'Empty bar';
    return summary.map(({ plate, count }) => `${plate} times ${count}`).join(', ');
  }, [stackWeights]);

  // Compute exact unified barbell geometry in Full-Bar (1x) coordinates + Close-Up camera transform.
  const geom = useMemo(() => {
    const width = Math.max(240, stageSize.width);
    const height = Math.max(150, stageSize.height);
    const cx = width / 2;
    const cy = height / 2;
    const shaftWidth = Math.round(width * 0.28);
    const collarWidth = 8;
    const outerMargin = 8;
    const sleeveLength = Math.max(
      70,
      Math.floor((width - shaftWidth) / 2 - collarWidth - outerMargin)
    );
    const leftCollarX = cx - shaftWidth / 2 - collarWidth;
    const rightCollarX = cx + shaftWidth / 2;
    const leftSleeveStart = leftCollarX - sleeveLength;
    const rightSleeveStart = rightCollarX + collarWidth;

    // Close-up framing: show a knurled shaft stub + right collar + full right loading sleeve.
    const shaftStub = barWeight > 0 ? 22 : 10;
    const focusLeft = rightCollarX - shaftStub;
    const focusRight = rightSleeveStart + sleeveLength + 4;
    const focusW = focusRight - focusLeft;
    const focusCenterX = (focusLeft + focusRight) / 2;

    const zoomScale = Math.max(1.35, Math.min(1.92, (width - 14) / focusW));
    const zoomTx = -(focusCenterX - cx) * zoomScale;

    // Size plates so the tallest bumper fits comfortably inside the stage at close-up zoom.
    const maxCloseUpPlateHeight = Math.min(164, Math.max(112, height - 34));
    const fullMaxPlateHeight = maxCloseUpPlateHeight / zoomScale;

    const clipWidth = 5;
    const clipGap = 2.5;
    const usableSleeve = Math.max(46, sleeveLength - clipWidth - clipGap - 6);
    const baseGap = 2.2;

    const specs = visibleStack.map((item) => ({
      id: item.id,
      spec: getPlateVisualSpec(item.weight, unit),
    }));
    const rawStackW = specs.reduce(
      (sum, entry, i) => sum + entry.spec.baseWidth + (i > 0 ? baseGap : 0),
      0
    );
    const fitScale = rawStackW > usableSleeve ? usableSleeve / rawStackW : 1;
    const gap = Math.max(1.2, baseGap * fitScale);

    const positioned: PositionedPlate[] = [];
    let rx = rightSleeveStart + 2;
    let lx = leftCollarX - 2;

    specs.forEach(({ id, spec }, index) => {
      const pw = Math.max(5.5, spec.baseWidth * fitScale);
      const ph = Math.max(26, fullMaxPlateHeight * spec.heightRatio);
      lx -= pw;
      positioned.push({
        id,
        index,
        weight: spec.weight,
        spec,
        width: pw,
        height: ph,
        rightX: rx,
        leftX: lx,
        topY: cy - ph / 2,
      });
      rx += pw + gap;
      lx -= gap;
    });

    const rightClipX =
      positioned.length > 0 ? rx + 1.5 : rightSleeveStart + 4;
    const leftClipX =
      positioned.length > 0 ? lx - clipWidth + gap - 1.5 : leftCollarX - 9;

    const dropCueLeft = Math.min(
      rightSleeveStart + sleeveLength - 32,
      positioned.length > 0 ? rightClipX + clipWidth + 6 : rightSleeveStart + 10
    );
    const dropCueWidth = Math.max(0, rightSleeveStart + sleeveLength - dropCueLeft - 2);

    return {
      width,
      height,
      cx,
      cy,
      shaftWidth,
      collarWidth,
      sleeveLength,
      leftCollarX,
      rightCollarX,
      leftSleeveStart,
      rightSleeveStart,
      zoomScale,
      zoomTx,
      positioned,
      clipWidth,
      rightClipX,
      leftClipX,
      dropCueLeft,
      dropCueWidth,
    };
  }, [barWeight, stageSize.height, stageSize.width, unit, visibleStack]);

  const barbellCameraStyle = useAnimatedStyle(() => {
    const p = zoomProgress.get();
    const scale = interpolate(p, [0, 1], [geom.zoomScale, 1]);
    const translateX = interpolate(p, [0, 1], [geom.zoomTx, 0]);
    return {
      transform: [{ translateX }, { scale }],
    };
  }, [geom.zoomScale, geom.zoomTx]);

  const dropHaloStyle = useAnimatedStyle(() => {
    const over = dragOverBar.get();
    const p = zoomProgress.get();
    return {
      borderColor: over ? colors.crimsonPrimary : colors.borderSubtle,
      opacity: interpolate(p, [0, 0.35], [1, 0], Extrapolation.CLAMP),
    };
  });

  const closeUpOnlyStyle = useAnimatedStyle(() => ({
    opacity: interpolate(
      zoomProgress.get(),
      [0, 0.3],
      [1, 0],
      Extrapolation.CLAMP
    ),
  }));

  const fullBarHintStyle = useAnimatedStyle(() => {
    const p = zoomProgress.get();
    return {
      opacity: interpolate(p, [0.55, 1], [0, 1], Extrapolation.CLAMP),
      transform: [
        {
          translateY: interpolate(p, [0.55, 1], [4, 0], Extrapolation.CLAMP),
        },
      ],
    };
  });

  const closeUpHintStyle = useAnimatedStyle(() => {
    const p = zoomProgress.get();
    return {
      opacity: interpolate(p, [0, 0.45], [1, 0], Extrapolation.CLAMP),
    };
  });

  const removeGuideStyle = useAnimatedStyle(() => {
    const p = zoomProgress.get();
    const isRemoving = removingId.get() !== '';
    return {
      opacity: isRemoving
        ? 0
        : interpolate(p, [0, 0.35], [1, 0], Extrapolation.CLAMP),
    };
  });

  const releaseRemovePillStyle = useAnimatedStyle(() => {
    const active = removingId.get() !== '';
    const armed = active && removingOffsetY.get() >= REMOVE_THRESHOLD_LOCAL;
    return {
      opacity: withTiming(armed ? 1 : 0, {
        duration: reducedMotion ? 0 : 120,
        easing: EASE_OUT,
      }),
      transform: [
        {
          translateY: withTiming(armed ? 0 : 4, {
            duration: reducedMotion ? 0 : 120,
            easing: EASE_OUT,
          }),
        },
      ],
    };
  }, [reducedMotion]);

  const dockRecedeStyle = useAnimatedStyle(() => {
    const p = zoomProgress.get();
    return {
      opacity: interpolate(p, [0, 1], [1, 0.62]),
      transform: [{ scale: interpolate(p, [0, 1], [1, 0.985]) }],
    };
  });

  const ghostSpec =
    draggingPlate !== null ? getPlateVisualSpec(draggingPlate, unit) : null;

  const ghostStyle = useAnimatedStyle(() => {
    const active = dragActive.get();
    const over = dragOverBar.get();
    const scale = active === 1 ? (over ? 1.08 : 1.02) : 0.92;
    return {
      opacity: active,
      transform: [
        { translateX: dragX.get() - 28 },
        { translateY: dragY.get() - 56 },
        { scale },
      ],
    };
  });

  const hasAnythingToClear = stack.length > 0 || targetInput.length > 0;

  return (
    <View ref={rootRef} onLayout={handleRootLayout} style={styles.workbench}>
      {/* Main Recessed Barbell Canvas */}
      <View style={styles.canvas}>
        {/* Top Readout + Inline Target Input */}
        <View style={styles.readoutRow}>
          <View style={styles.readoutLeft}>
            <Text numberOfLines={1} style={styles.microLabel}>
              {barWeight > 0 ? 'BARBELL LOAD' : 'MACHINE LOAD'} ·{' '}
              {formatWeightNum(perSideWeight)} {unit.toUpperCase()} / SIDE
            </Text>
            <View style={styles.totalRow}>
              <Text
                accessibilityLiveRegion="polite"
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.7}
                style={styles.totalValue}
              >
                {formatWeightNum(totalWeight)}
              </Text>
              <Text style={styles.totalUnit}>{unit.toUpperCase()}</Text>
              {hiddenExtraCount > 0 ? (
                <Text style={styles.extraBadge}>+{hiddenExtraCount}</Text>
              ) : null}
            </View>
          </View>

          <View style={styles.targetBox}>
            <Text style={styles.targetLabel}>TARGET ({unit.toUpperCase()})</Text>
            <TextInput
              value={targetInput}
              onChangeText={onChangeTargetInput}
              keyboardType="decimal-pad"
              inputMode="decimal"
              placeholder={formatWeightNum(barWeight)}
              placeholderTextColor={colors.inkMuted}
              accessibilityLabel={`Target total weight in ${unit}`}
              selectTextOnFocus
              style={styles.targetInput}
            />
          </View>
        </View>

        {notice ? (
          <Text
            accessibilityLiveRegion="polite"
            numberOfLines={1}
            style={[
              styles.noticeText,
              isErrorNotice ? styles.noticeError : styles.noticeWarning,
            ]}
          >
            {notice}
          </Text>
        ) : null}

        {/* Interactive Zoomable Barbell Stage */}
        <GestureDetector gesture={stageTap}>
          <View
            ref={stageRef}
            onLayout={handleStageLayout}
            style={styles.stage}
          >
            {/* Dashed drop-zone ring (fades out in full-bar view, lights up crimson when hovering a dragged plate) */}
            <Animated.View
              pointerEvents="none"
              style={[styles.dropHalo, dropHaloStyle]}
            />

            {/* Single continuous barbell layer transformed on UI thread */}
            <Animated.View
              style={[
                styles.barbellLayer,
                { width: geom.width, height: geom.height },
                barbellCameraStyle,
              ]}
            >
              {/* Barbell Metal (Shaft, Knurling, Collars, Sleeves, Spring Clips) */}
              <Svg
                pointerEvents="none"
                width={geom.width}
                height={geom.height}
                style={StyleSheet.absoluteFill}
              >
                {barWeight > 0 ? (
                  <>
                    {/* Center shaft */}
                    <Rect
                      x={geom.leftCollarX + geom.collarWidth}
                      y={geom.cy - 3.5}
                      width={geom.shaftWidth}
                      height={7}
                      fill={platePalette.barSteel}
                    />
                    {/* Knurling bands near each collar */}
                    {[0.12, 0.18, 0.24, 0.76, 0.82, 0.88].map((ratio) => {
                      const kx =
                        geom.leftCollarX +
                        geom.collarWidth +
                        geom.shaftWidth * ratio;
                      return (
                        <Line
                          key={ratio}
                          x1={kx}
                          y1={geom.cy - 3}
                          x2={kx}
                          y2={geom.cy + 3}
                          stroke={platePalette.barKnurl}
                          strokeWidth={1.6}
                        />
                      );
                    })}
                  </>
                ) : (
                  <Line
                    x1={geom.cx}
                    y1={geom.cy - 18}
                    x2={geom.cx}
                    y2={geom.cy + 18}
                    stroke={colors.borderSubtle}
                    strokeWidth={1}
                    strokeDasharray="3 3"
                  />
                )}

                {/* Left & Right Collars */}
                <Rect
                  x={geom.leftCollarX}
                  y={geom.cy - 11}
                  width={geom.collarWidth}
                  height={22}
                  rx={2}
                  fill={platePalette.barCollar}
                  stroke={platePalette.barCollarStroke}
                  strokeWidth={0.8}
                />
                <Rect
                  x={geom.rightCollarX}
                  y={geom.cy - 11}
                  width={geom.collarWidth}
                  height={22}
                  rx={2}
                  fill={platePalette.barCollar}
                  stroke={platePalette.barCollarStroke}
                  strokeWidth={0.8}
                />

                {/* Left & Right Loading Sleeves */}
                <Rect
                  x={geom.leftSleeveStart}
                  y={geom.cy - 6}
                  width={geom.sleeveLength}
                  height={12}
                  rx={2.5}
                  fill={platePalette.barSleeve}
                  stroke={platePalette.barSleeveStroke}
                  strokeWidth={0.8}
                />
                <Rect
                  x={geom.rightSleeveStart}
                  y={geom.cy - 6}
                  width={geom.sleeveLength}
                  height={12}
                  rx={2.5}
                  fill={platePalette.barSleeve}
                  stroke={platePalette.barSleeveStroke}
                  strokeWidth={0.8}
                />

                {/* Crimson spring collar clips when plates are loaded */}
                {geom.positioned.length > 0 ? (
                  <>
                    <Rect
                      x={Math.max(geom.leftSleeveStart + 1, geom.leftClipX)}
                      y={geom.cy - 12}
                      width={geom.clipWidth}
                      height={24}
                      rx={2}
                      fill={colors.crimsonPrimary}
                    />
                    <Rect
                      x={Math.min(
                        geom.rightSleeveStart + geom.sleeveLength - geom.clipWidth - 1,
                        geom.rightClipX
                      )}
                      y={geom.cy - 12}
                      width={geom.clipWidth}
                      height={24}
                      rx={2}
                      fill={colors.crimsonPrimary}
                    />
                  </>
                ) : null}
              </Svg>

              {/* Mirrored Left Sleeve Plates (glides smoothly into frame on zoom-out) */}
              {geom.positioned.map((item) => (
                <MirroredLeftPlate
                  key={`left-${item.id}`}
                  item={item}
                  removingId={removingId}
                  removingOffsetY={removingOffsetY}
                />
              ))}

              {/* Interactive Right Sleeve Plates (drag down to remove pair) */}
              {geom.positioned.map((item) => (
                <LoadedPlateItem
                  key={`right-${item.id}`}
                  item={item}
                  zoomScale={geom.zoomScale}
                  isZoomedOut={isZoomedOut}
                  zoomProgress={zoomProgress}
                  removingId={removingId}
                  removingOffsetY={removingOffsetY}
                  reducedMotion={reducedMotion}
                  hapticsEnabled={hapticsEnabled}
                  onRemoveById={onRemovePlateById}
                />
              ))}

              {/* Empty-bar prompt only — disappears once any plate is loaded */}
              {geom.positioned.length === 0 && geom.dropCueWidth >= 44 ? (
                <Animated.View
                  pointerEvents="none"
                  style={[
                    styles.dropPromptWrap,
                    {
                      left: geom.dropCueLeft,
                      width: geom.dropCueWidth,
                      top: geom.cy - 28,
                    },
                    closeUpOnlyStyle,
                  ]}
                >
                  <Text
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.7}
                    style={styles.dropPromptText}
                  >
                    DROP PLATES HERE
                  </Text>
                </Animated.View>
              ) : null}
            </Animated.View>

            {/* On-stage Remove Guide (shown in close-up edit mode whenever plates are loaded) */}
            {geom.positioned.length > 0 ? (
              <Animated.View
                pointerEvents="none"
                style={[styles.removeGuidePill, removeGuideStyle]}
              >
                <ArrowDown
                  size={11}
                  color={colors.inkSecondary}
                  strokeWidth={2.2}
                />
                <Text style={styles.removeGuideText}>
                  Drag down to remove
                </Text>
              </Animated.View>
            ) : null}

            {/* Live Release-to-Remove Confirmation Pill while dragging a plate off */}
            <Animated.View
              pointerEvents="none"
              style={[styles.releaseRemovePill, releaseRemovePillStyle]}
            >
              <Text style={styles.releaseRemoveText}>Release to remove</Text>
            </Animated.View>

            {/* Accessible Zoom Toggle Pill (crossfades cleanly between close-up and full-bar labels) */}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                isZoomedOut
                  ? `Full barbell preview, ${formatWeightNum(totalWeight)} ${unit}. ${stackSummaryLabel} per side. Activate to zoom in and edit.`
                  : `Close-up sleeve, ${formatWeightNum(totalWeight)} ${unit}. ${stackSummaryLabel} per side. Activate to zoom out and see full barbell.`
              }
              onPress={toggleZoom}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              style={styles.zoomHintAnchor}
            >
              <Animated.View
                pointerEvents="none"
                style={[styles.zoomHintPill, closeUpHintStyle]}
              >
                <Maximize2 size={11} color={colors.inkMuted} strokeWidth={2.2} />
                <Text style={styles.zoomHintText}>Tap bar for full view</Text>
              </Animated.View>

              <Animated.View
                pointerEvents="none"
                style={[styles.zoomHintPill, fullBarHintStyle]}
              >
                <Minimize2
                  size={11}
                  color={colors.inkSecondary}
                  strokeWidth={2.2}
                />
                <Text style={[styles.zoomHintText, styles.zoomHintActiveText]}>
                  Full bar · tap to edit
                </Text>
              </Animated.View>
            </Pressable>
          </View>
        </GestureDetector>

        {/* Canvas Footer: Bar Presets + Clear */}
        <View style={styles.barFooter}>
          <View style={styles.barPresetRow}>
            {barPresets.map((preset) => {
              const selected = barWeight === preset;
              return (
                <Pressable
                  key={preset}
                  accessibilityRole="button"
                  accessibilityLabel={
                    preset === 0
                      ? 'No bar weight (plate-loaded machine)'
                      : `Set bar weight to ${preset} ${unit}`
                  }
                  accessibilityState={{ selected }}
                  hitSlop={{ top: 4, bottom: 4, left: 2, right: 2 }}
                  onPress={() => {
                    triggerLightHaptic(hapticsEnabled);
                    onChangeBarWeight(preset);
                  }}
                  style={({ pressed }) => [
                    styles.barChip,
                    selected && styles.barChipSelected,
                    pressed && !selected && styles.barChipPressed,
                  ]}
                >
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.barChipText,
                      selected && styles.barChipTextSelected,
                    ]}
                  >
                    {selected
                      ? preset === 0
                        ? 'No bar'
                        : `${preset} ${unit} bar`
                      : preset}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Clear barbell plates"
            disabled={!hasAnythingToClear}
            onPress={() => {
              triggerLightHaptic(hapticsEnabled);
              onClear();
            }}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            style={({ pressed }) => [
              styles.clearButton,
              !hasAnythingToClear && styles.clearDisabled,
              pressed && styles.clearPressed,
            ]}
          >
            <Text style={styles.clearText}>Clear</Text>
          </Pressable>
        </View>
      </View>

      {/* Bottom Thumb-Zone Bumper Dock (No Header, Single-Row Footer Text) */}
      <Animated.View style={[styles.thumbDock, dockRecedeStyle]}>
        <View
          style={[
            styles.bumperRow,
            { height: Math.round(112 * rackScale) },
          ]}
        >
          {rackSpecs.map((spec) => (
            <RackPlateItem
              key={spec.weight}
              spec={spec}
              rackScale={rackScale}
              unit={unit}
              enabled={enabledSet.has(spec.weight)}
              rootOriginX={rootOriginX}
              rootOriginY={rootOriginY}
              stageLeft={stageLeft}
              stageRight={stageRight}
              stageTop={stageTop}
              stageBottom={stageBottom}
              dragActive={dragActive}
              dragX={dragX}
              dragY={dragY}
              dragOverBar={dragOverBar}
              onStartDrag={handleStartDrag}
              onEndDrag={handleEndDrag}
              onDropPlate={handleDropPlate}
              onTapPlate={handleTapPlate}
              onTapDisabled={onOpenGymPlates}
            />
          ))}
        </View>

        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.75}
          style={styles.dockHint}
        >
          Drag up or tap to add · Drag plate down to remove
        </Text>
      </Animated.View>

      {/* Floating UI-Thread Drag Ghost Overlay */}
      {ghostSpec ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.dragGhost,
            {
              backgroundColor: ghostSpec.color.bg,
              borderColor: ghostSpec.color.border,
            },
            ghostStyle,
          ]}
        >
          <View
            style={[styles.rackGrip, { backgroundColor: ghostSpec.color.grip }]}
          />
          <Text
            style={[styles.dragGhostText, { color: ghostSpec.color.ink }]}
          >
            {ghostSpec.label}
          </Text>
          <View
            style={[styles.rackGrip, { backgroundColor: ghostSpec.color.grip }]}
          />
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  workbench: {
    flex: 1,
    gap: spacing.md,
  },
  canvas: {
    flex: 1,
    backgroundColor: colors.surfaceRecessed,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    borderRadius: radii.card + 4,
    padding: spacing.md + 2,
    gap: spacing.sm,
  },
  readoutRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  readoutLeft: {
    flex: 1,
    minWidth: 0,
  },
  microLabel: {
    ...typography.micro,
    fontSize: 10,
    lineHeight: 13,
    letterSpacing: 0.7,
    color: colors.inkSecondary,
    textTransform: 'uppercase',
    fontVariant: ['tabular-nums'],
  },
  totalRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 5,
    marginTop: 2,
  },
  totalValue: {
    fontFamily: fonts.displayBold,
    fontSize: 54,
    lineHeight: 54,
    letterSpacing: 0.5,
    color: colors.inkPrimary,
    fontVariant: ['tabular-nums'],
  },
  totalUnit: {
    fontFamily: fonts.displaySemiBold,
    fontSize: 20,
    lineHeight: 24,
    color: colors.inkSecondary,
  },
  extraBadge: {
    ...typography.micro,
    color: colors.warmupAmber,
    fontVariant: ['tabular-nums'],
    marginLeft: 2,
  },
  targetBox: {
    width: 112,
    backgroundColor: colors.surfaceCard,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radii.input,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 6,
    gap: 2,
  },
  targetLabel: {
    ...typography.micro,
    fontSize: 9,
    lineHeight: 11,
    letterSpacing: 0.6,
    color: colors.inkSecondary,
    textAlign: 'right',
  },
  targetInput: {
    ...typography.numericInput,
    fontSize: 17,
    lineHeight: 21,
    color: colors.inkPrimary,
    textAlign: 'right',
    paddingVertical: 2,
    minHeight: 26,
  },
  noticeText: {
    ...typography.meta,
    fontSize: 11,
    lineHeight: 15,
    fontVariant: ['tabular-nums'],
  },
  noticeWarning: {
    color: colors.warmupAmber,
  },
  noticeError: {
    color: colors.danger,
  },
  stage: {
    flex: 1,
    minHeight: 124,
    position: 'relative',
    overflow: 'hidden',
    borderRadius: radii.control + 2,
    justifyContent: 'center',
    alignItems: 'center',
  },
  dropHalo: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    borderRadius: radii.control + 2,
    borderWidth: 1.5,
    borderStyle: 'dashed',
  },
  barbellLayer: {
    position: 'relative',
  },
  loadedPlate: {
    position: 'absolute',
    borderRadius: 4,
    borderWidth: 1.25,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  plateHighlightEdge: {
    position: 'absolute',
    left: 1.5,
    top: 4,
    bottom: 4,
    width: 1.5,
    borderRadius: 1,
  },
  loadedPlateLabel: {
    fontFamily: fonts.displayBold,
    fontVariant: ['tabular-nums'],
    letterSpacing: 0.1,
    includeFontPadding: false,
  },
  dropPromptWrap: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dropPromptText: {
    ...typography.micro,
    fontSize: 8,
    letterSpacing: 0.6,
    color: colors.inkMuted,
    textTransform: 'uppercase',
  },
  removeGuidePill: {
    position: 'absolute',
    bottom: 6,
    left: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  removeGuideText: {
    ...typography.micro,
    fontSize: 10,
    lineHeight: 13,
    color: colors.inkSecondary,
  },
  releaseRemovePill: {
    position: 'absolute',
    bottom: 8,
    alignSelf: 'center',
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radii.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  releaseRemoveText: {
    ...typography.micro,
    fontSize: 10,
    lineHeight: 13,
    color: colors.danger,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  zoomHintAnchor: {
    position: 'absolute',
    bottom: 6,
    right: 8,
    minWidth: 120,
    minHeight: 22,
    justifyContent: 'flex-end',
    alignItems: 'flex-end',
  },
  zoomHintPill: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  zoomHintText: {
    ...typography.micro,
    fontSize: 10,
    lineHeight: 13,
    color: colors.inkMuted,
  },
  zoomHintActiveText: {
    color: colors.inkSecondary,
  },
  barFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: colors.borderSubtle,
    paddingTop: spacing.sm + 2,
    gap: spacing.sm,
  },
  barPresetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
  },
  barChip: {
    minWidth: 40,
    height: 40,
    paddingHorizontal: 10,
    borderRadius: radii.badge + 2,
    backgroundColor: colors.surfaceCard,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  barChipSelected: {
    backgroundColor: colors.inkPrimary,
    borderColor: colors.inkPrimary,
    paddingHorizontal: 12,
  },
  barChipPressed: {
    backgroundColor: colors.surfaceInteractive,
    borderColor: colors.borderStrong,
  },
  barChipText: {
    ...typography.micro,
    fontSize: 12,
    color: colors.inkSecondary,
    fontVariant: ['tabular-nums'],
  },
  barChipTextSelected: {
    color: colors.obsidianGround,
  },
  clearButton: {
    minHeight: 36,
    minWidth: touchTargets.minimum,
    alignItems: 'flex-end',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  clearDisabled: {
    opacity: 0.35,
  },
  clearPressed: {
    opacity: 0.7,
  },
  clearText: {
    ...typography.micro,
    fontSize: 11,
    color: colors.crimsonPrimary,
    textTransform: 'uppercase',
    letterSpacing: 0.7,
  },
  thumbDock: {
    backgroundColor: colors.surfaceCard,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    borderRadius: radii.card + 2,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm + 2,
    gap: spacing.sm + 2,
  },
  bumperRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 6,
    height: 112,
  },
  rackPlate: {
    flex: 1,
    borderRadius: radii.input - 1,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
    paddingHorizontal: 2,
  },
  rackGrip: {
    width: 14,
    height: 3,
    borderRadius: 2,
  },
  rackPlateWeight: {
    fontFamily: fonts.displayBold,
    fontSize: 20,
    lineHeight: 22,
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
  dockHint: {
    ...typography.meta,
    fontSize: 11,
    lineHeight: 15,
    color: colors.inkMuted,
    textAlign: 'center',
  },
  dragGhost: {
    position: 'absolute',
    left: 0,
    top: 0,
    width: 56,
    height: 112,
    borderRadius: radii.control,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    zIndex: 40,
    elevation: 8,
  },
  dragGhostText: {
    fontFamily: fonts.displayBold,
    fontSize: 24,
    lineHeight: 26,
    fontVariant: ['tabular-nums'],
  },
});
