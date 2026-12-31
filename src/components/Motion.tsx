import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type GestureResponderEvent,
  type LayoutChangeEvent,
  type PressableProps,
  type StyleProp,
  type TextProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import { scheduleOnRN } from 'react-native-worklets';
import {
  isPointWithinHoldBounds,
  type HoldBounds,
} from '@/domain/web-safeguards';
import {
  MOTION_DURATION,
  MOTION_EASING,
  MOTION_SPRING,
  projectMomentum,
  rubberband,
} from '@/theme/motion';
import { colors, radii, spacing } from '@/theme/tokens';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);
const NOOP = () => {};
const HOLD_RETENTION_PX = 16;

export interface PressScaleProps extends Omit<PressableProps, 'style'> {
  /** Scale factor while pressed (default 0.97 per Emil Kowalski press feedback) */
  scaleDown?: number;
  style?:
    | StyleProp<ViewStyle>
    | ((state: { pressed: boolean }) => StyleProp<ViewStyle>);
  children:
    | ReactNode
    | ((state: { pressed: boolean }) => ReactNode);
}

/**
 * Tactile Pressable with UI-thread 120ms ease-out scale feedback.
 * Scales children (text + icons) proportionally and preserves slight finger drift.
 */
export function PressScale({
  scaleDown = 0.97,
  disabled,
  onPressIn,
  onPressOut,
  pressRetentionOffset = 16,
  style,
  children,
  ...rest
}: PressScaleProps) {
  const reduced = useReducedMotion();
  const [pressed, setPressed] = useState(false);
  const scale = useSharedValue(1);

  if (disabled && pressed) {
    setPressed(false);
  }

  useEffect(() => {
    if (disabled) {
      scale.set(1);
    }
  }, [disabled, scale]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.get() }],
  }));

  const handlePressIn = useCallback(
    (e: GestureResponderEvent) => {
      if (!disabled) {
        setPressed(true);
        if (!reduced) {
          scale.set(
            withTiming(scaleDown, {
              duration: MOTION_DURATION.press,
              easing: MOTION_EASING.easeOut,
            })
          );
        }
      }
      onPressIn?.(e);
    },
    [disabled, onPressIn, reduced, scale, scaleDown]
  );

  const handlePressOut = useCallback(
    (e: GestureResponderEvent) => {
      setPressed(false);
      if (!reduced) {
        scale.set(
          withTiming(1, {
            duration: MOTION_DURATION.press,
            easing: MOTION_EASING.easeOut,
          })
        );
      } else if (scale.get() !== 1) {
        scale.set(1);
      }
      onPressOut?.(e);
    },
    [onPressOut, reduced, scale]
  );

  const isPressed = Boolean(!disabled && pressed);
  const resolvedStyle =
    typeof style === 'function' ? style({ pressed: isPressed }) : style;
  const resolvedChildren =
    typeof children === 'function'
      ? children({ pressed: isPressed })
      : children;

  return (
    <AnimatedPressable
      {...rest}
      disabled={disabled}
      pressRetentionOffset={pressRetentionOffset}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      style={[resolvedStyle, animatedStyle]}
    >
      {resolvedChildren}
    </AnimatedPressable>
  );
}

/**
 * Centered dialog surface with tactile scale-from-0.95 + fade entrance.
 * Reduced motion switches to a pure opacity fade with zero scale/translation.
 */
export function AnimatedDialogCard({
  style,
  children,
}: {
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  const reduced = useReducedMotion();
  const opacity = useSharedValue(0);
  const scale = useSharedValue(reduced ? 1 : 0.95);

  useEffect(() => {
    opacity.set(
      withTiming(1, {
        duration: reduced
          ? MOTION_DURATION.reducedFade
          : MOTION_DURATION.scrimIn,
        easing: MOTION_EASING.easeOut,
      })
    );
    if (!reduced) {
      scale.set(withSpring(1, MOTION_SPRING.tactile));
    } else {
      scale.set(1);
    }
  }, [opacity, reduced, scale]);

  const animStyle = useAnimatedStyle(() => ({
    opacity: opacity.get(),
    transform: [{ scale: scale.get() }],
  }));

  return (
    <Animated.View accessibilityViewIsModal style={[style, animStyle]}>
      {children}
    </Animated.View>
  );
}

/**
 * Synchronized scrim backdrop for centered dialogs and popovers.
 */
export function AnimatedScrim({
  onPress,
  disabled,
  accessibilityLabel,
  accessible = true,
  backgroundColor = colors.scrim,
}: {
  onPress?: () => void;
  disabled?: boolean;
  accessibilityLabel?: string;
  accessible?: boolean;
  backgroundColor?: string;
}) {
  const reduced = useReducedMotion();
  const opacity = useSharedValue(0);

  useEffect(() => {
    opacity.set(
      withTiming(1, {
        duration: reduced
          ? MOTION_DURATION.reducedFade
          : MOTION_DURATION.scrimIn,
        easing: MOTION_EASING.easeOut,
      })
    );
  }, [opacity, reduced]);

  const scrimStyle = useAnimatedStyle(() => ({
    opacity: opacity.get(),
  }));

  return (
    <Animated.View
      style={[StyleSheet.absoluteFill, { backgroundColor }, scrimStyle]}
    >
      {onPress ? (
        <Pressable
          accessible={accessible}
          accessibilityRole={accessible ? 'button' : undefined}
          accessibilityLabel={accessible ? accessibilityLabel : undefined}
          disabled={disabled}
          onPress={onPress}
          style={StyleSheet.absoluteFill}
        />
      ) : null}
    </Animated.View>
  );
}

/**
 * Origin-aware popover entrance (scales from top-left or bottom-left trigger).
 */
export function AnimatedPopoverCard({
  openAbove = false,
  style,
  children,
}: {
  openAbove?: boolean;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  const reduced = useReducedMotion();
  const opacity = useSharedValue(0);
  const scale = useSharedValue(reduced ? 1 : 0.95);
  const offsetY = useSharedValue(reduced ? 0 : openAbove ? 6 : -6);

  useEffect(() => {
    opacity.set(
      withTiming(1, {
        duration: reduced
          ? MOTION_DURATION.reducedFade
          : MOTION_DURATION.popoverIn,
        easing: MOTION_EASING.easeOut,
      })
    );
    if (!reduced) {
      scale.set(
        withTiming(1, {
          duration: MOTION_DURATION.popoverIn,
          easing: MOTION_EASING.easeOut,
        })
      );
      offsetY.set(
        withTiming(0, {
          duration: MOTION_DURATION.popoverIn,
          easing: MOTION_EASING.easeOut,
        })
      );
    } else {
      scale.set(1);
      offsetY.set(0);
    }
  }, [offsetY, opacity, reduced, scale]);

  const animStyle = useAnimatedStyle(() => ({
    opacity: opacity.get(),
    transform: [{ translateY: offsetY.get() }, { scale: scale.get() }],
    transformOrigin: openAbove ? 'bottom left' : 'top left',
  }));

  return (
    <Animated.View accessibilityViewIsModal style={[style, animStyle]}>
      {children}
    </Animated.View>
  );
}

/**
 * Drag-to-dismiss sheet wrapper with velocity projection, upward rubber-banding,
 * and UI-thread synchronized scrim. Drag handle attaches to the header zone so
 * inner ScrollView / FlatList scrolling never fights dismissal.
 */
export function DraggableSheetContainer({
  onClose,
  onSnapBack,
  panelStyle,
  containerStyle,
  header,
  children,
}: {
  onClose: () => void;
  onSnapBack?: () => void;
  panelStyle?: StyleProp<ViewStyle>;
  containerStyle?: StyleProp<ViewStyle>;
  header: ReactNode;
  children: ReactNode;
}) {
  const reduced = useReducedMotion();
  const sheetHeight = useSharedValue(480);
  const translateY = useSharedValue(reduced ? 0 : 64);
  const enterScale = useSharedValue(reduced ? 1 : 0.965);
  const enterOpacity = useSharedValue(0);
  const contextY = useSharedValue(0);
  const dismissing = useSharedValue(false);

  useEffect(() => {
    enterOpacity.set(
      withTiming(1, {
        duration: reduced
          ? MOTION_DURATION.reducedFade
          : MOTION_DURATION.scrimIn,
        easing: MOTION_EASING.easeOut,
      })
    );
    if (!reduced) {
      translateY.set(withSpring(0, MOTION_SPRING.sheet));
      enterScale.set(withSpring(1, MOTION_SPRING.sheet));
    } else {
      translateY.set(0);
      enterScale.set(1);
    }
  }, [enterOpacity, enterScale, reduced, translateY]);

  const mountedRef = useRef(true);
  const snapBackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (snapBackTimerRef.current !== null) {
        clearTimeout(snapBackTimerRef.current);
      }
    };
  }, []);

  const handleDismiss = useCallback(() => {
    onClose();
    if (snapBackTimerRef.current !== null) {
      clearTimeout(snapBackTimerRef.current);
    }
    snapBackTimerRef.current = setTimeout(() => {
      snapBackTimerRef.current = null;
      if (mountedRef.current && dismissing.get()) {
        dismissing.set(false);
        translateY.set(
          reduced ? 0 : withSpring(0, MOTION_SPRING.sheet)
        );
      }
    }, 150);
  }, [dismissing, onClose, reduced, translateY]);

  const handleSnapHaptic = useCallback(() => {
    onSnapBack?.();
  }, [onSnapBack]);

  const pan = usePanGesture({
    activeOffsetY: [-8, 8],
    failOffsetX: [-24, 24],
    onActivate: () => {
      if (dismissing.get()) return;
      cancelAnimation(translateY);
      contextY.set(translateY.get());
    },
    onUpdate: (e) => {
      if (dismissing.get()) return;
      const next = contextY.get() + e.translationY;
      translateY.set(
        next >= 0 ? next : rubberband(next, Math.max(sheetHeight.get(), 240))
      );
    },
    onDeactivate: (e) => {
      if (dismissing.get()) return;
      const h = Math.max(sheetHeight.get(), 260);
      const current = translateY.get();
      const projected = current + projectMomentum(e.velocityY);
      const shouldDismiss =
        !e.canceled && (projected > h * 0.36 || current > h * 0.35);

      if (shouldDismiss) {
        dismissing.set(true);
        if (reduced) {
          scheduleOnRN(handleDismiss);
          return;
        }
        translateY.set(
          withSpring(
            h + 48,
            { ...MOTION_SPRING.sheetDismiss, velocity: e.velocityY },
            () => {
              scheduleOnRN(handleDismiss);
            }
          )
        );
      } else {
        translateY.set(
          withSpring(0, { ...MOTION_SPRING.sheet, velocity: e.velocityY })
        );
        if (Math.abs(current) > 12) {
          scheduleOnRN(handleSnapHaptic);
        }
      }
    },
  });

  const scrimStyle = useAnimatedStyle(() => {
    const h = Math.max(sheetHeight.get(), 260);
    const dragFade = interpolate(
      translateY.get(),
      [0, h],
      [1, 0],
      Extrapolation.CLAMP
    );
    return {
      opacity: enterOpacity.get() * dragFade,
    };
  });

  const animatedPanelStyle = useAnimatedStyle(() => {
    const h = Math.max(sheetHeight.get(), 260);
    const y = translateY.get();
    const dragScale = reduced
      ? 1
      : y >= 0
        ? interpolate(y, [0, h], [1, 0.955], Extrapolation.CLAMP)
        : interpolate(y, [-80, 0], [1.012, 1], Extrapolation.CLAMP);
    return {
      opacity: enterOpacity.get(),
      transform: [{ translateY: y }, { scale: enterScale.get() * dragScale }],
    };
  });

  return (
    <View style={[styles.sheetRoot, containerStyle]}>
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          { backgroundColor: colors.scrim },
          scrimStyle,
        ]}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Dismiss sheet"
          onPress={handleDismiss}
          style={StyleSheet.absoluteFill}
        />
      </Animated.View>
      <Animated.View
        accessibilityViewIsModal
        onLayout={(e) => {
          if (e.nativeEvent.layout.height > 0) {
            sheetHeight.set(e.nativeEvent.layout.height);
          }
        }}
        style={[panelStyle, animatedPanelStyle]}
      >
        <GestureDetector gesture={pan}>
          <View style={styles.dragZone}>
            <View style={styles.grabberRow} aria-hidden>
              <View style={styles.grabber} />
            </View>
            {header}
          </View>
        </GestureDetector>
        {children}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  sheetRoot: {
    flex: 1,
  },
  dragZone: {
    gap: spacing.xs,
    ...(Platform.OS === 'web'
      ? ({
          touchAction: 'none',
        } as ViewStyle)
      : null),
  },
  grabberRow: {
    alignItems: 'center',
    paddingTop: 2,
    paddingBottom: 4,
  },
  grabber: {
    width: 36,
    height: 4,
    borderRadius: radii.pill,
    backgroundColor: colors.borderStrong,
  },
});

/**
 * Shared UI-thread sliding indicator for segmented controls and underline tabs.
 * Measures each option once via onLayout, snaps on initial mount or Reduced Motion,
 * and glides with ease-in-out on selection changes.
 */
export function useSlidingIndicator(activeKey: string) {
  const reduced = useReducedMotion();
  const [layouts, setLayouts] = useState<
    Record<string, { x: number; width: number }>
  >({});
  const x = useSharedValue(0);
  const w = useSharedValue(0);
  const ready = useSharedValue(false);

  const onItemLayout = useCallback(
    (key: string) => (event: LayoutChangeEvent) => {
      const { x: nextX, width: nextW } = event.nativeEvent.layout;
      if (nextW <= 0) return;
      setLayouts((prev) => {
        const cur = prev[key];
        if (
          cur &&
          Math.abs(cur.x - nextX) < 0.5 &&
          Math.abs(cur.width - nextW) < 0.5
        ) {
          return prev;
        }
        return { ...prev, [key]: { x: nextX, width: nextW } };
      });
    },
    []
  );

  const activeLayout = layouts[activeKey];
  const hasLayout = Boolean(activeLayout && activeLayout.width > 0);

  useEffect(() => {
    if (!activeLayout || activeLayout.width <= 0) return;
    if (!ready.get() || reduced) {
      ready.set(true);
      x.set(activeLayout.x);
      w.set(activeLayout.width);
      return;
    }
    x.set(
      withTiming(activeLayout.x, {
        duration: MOTION_DURATION.segment,
        easing: MOTION_EASING.easeInOut,
      })
    );
    w.set(
      withTiming(activeLayout.width, {
        duration: MOTION_DURATION.segment,
        easing: MOTION_EASING.easeInOut,
      })
    );
  }, [activeLayout, ready, reduced, w, x]);

  const indicatorStyle = useAnimatedStyle(() => ({
    opacity: ready.get() ? 1 : 0,
    width: w.get(),
    transform: [{ translateX: x.get() }],
  }));

  return { onItemLayout, indicatorStyle, hasLayout };
}

/**
 * Rolling athletic numeral for hero readouts (E1RM, Plate total, Session Complete).
 * Counts smoothly on value change with cubic ease-out; snaps immediately under Reduced Motion.
 */
export function AnimatedNumber({
  value,
  duration = 340,
  fromZero = false,
  format = (n) => String(Math.round(n)),
  style,
  ...rest
}: Omit<TextProps, 'children'> & {
  value: number;
  duration?: number;
  fromZero?: boolean;
  format?: (n: number) => string;
  style?: StyleProp<TextStyle>;
}) {
  const reduced = useReducedMotion();
  const [display, setDisplay] = useState(fromZero && !reduced ? 0 : value);
  const currentRef = useRef(fromZero && !reduced ? 0 : value);

  useEffect(() => {
    if (reduced || !Number.isFinite(value) || duration <= 0) {
      currentRef.current = value;
      return;
    }
    const startVal = currentRef.current;
    if (Math.abs(value - startVal) < 0.001) {
      currentRef.current = value;
      const frame = requestAnimationFrame(() => setDisplay(value));
      return () => cancelAnimationFrame(frame);
    }
    let frameId = 0;
    const startTime = Date.now();
    const tick = () => {
      const t = Math.min(1, (Date.now() - startTime) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const next = startVal + (value - startVal) * eased;
      currentRef.current = next;
      setDisplay(next);
      if (t < 1) {
        frameId = requestAnimationFrame(tick);
      } else {
        currentRef.current = value;
        setDisplay(value);
      }
    };
    frameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameId);
  }, [duration, reduced, value]);

  const shown = reduced || !Number.isFinite(value) ? value : display;

  return (
    <Text {...rest} style={style}>
      {format(shown)}
    </Text>
  );
}

/**
 * Non-uniform staggered cockpit entrance for Analytics panels and summary blocks.
 * Runs once on mount (or when re-keyed), GPU-only transform + opacity.
 */
export function ChoreoBlock({
  delayMs = 0,
  offsetY = 10,
  style,
  children,
}: {
  delayMs?: number;
  offsetY?: number;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  const reduced = useReducedMotion();
  const opacity = useSharedValue(0);
  const translateY = useSharedValue(reduced ? 0 : offsetY);
  const scale = useSharedValue(reduced ? 1 : 0.985);

  useEffect(() => {
    if (reduced) {
      opacity.set(withTiming(1, { duration: MOTION_DURATION.reducedFade }));
      translateY.set(0);
      scale.set(1);
      return;
    }
    opacity.set(
      withDelay(
        delayMs,
        withTiming(1, { duration: 240, easing: MOTION_EASING.easeOut })
      )
    );
    translateY.set(
      withDelay(
        delayMs,
        withTiming(0, { duration: 260, easing: MOTION_EASING.easeOut })
      )
    );
    scale.set(
      withDelay(
        delayMs,
        withTiming(1, { duration: 260, easing: MOTION_EASING.easeOut })
      )
    );
  }, [delayMs, opacity, reduced, scale, translateY]);

  const animStyle = useAnimatedStyle(() => ({
    opacity: opacity.get(),
    transform: [{ translateY: translateY.get() }, { scale: scale.get() }],
  }));

  return <Animated.View style={[style, animStyle]}>{children}</Animated.View>;
}

/**
 * Emil Kowalski asymmetric hold-to-confirm button:
 * Deliberate linear sweep fill while held (1.1s), snappy 200ms ease-out snap-back if released early.
 * Supports TalkBack activate action so assistive tech users can confirm cleanly.
 */
export function HoldToConfirmButton({
  label,
  holdingLabel,
  holdDurationMs = 1100,
  disabled = false,
  accessibilityLabel,
  fillColor = colors.crimsonPrimary,
  style,
  labelStyle,
  onHoldStart,
  onConfirm,
}: {
  label: string;
  holdingLabel?: string;
  holdDurationMs?: number;
  disabled?: boolean;
  accessibilityLabel?: string;
  fillColor?: string;
  style?: StyleProp<ViewStyle>;
  labelStyle?: StyleProp<TextStyle>;
  onHoldStart?: () => void;
  onConfirm: () => void;
}) {
  const reduced = useReducedMotion();
  const [holding, setHolding] = useState(false);
  const progress = useSharedValue(0);
  const pressScale = useSharedValue(1);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const webListenersCleanupRef = useRef<(() => void) | null>(null);
  const committedRef = useRef(false);

  const clearWebListeners = useCallback(() => {
    if (webListenersCleanupRef.current !== null) {
      webListenersCleanupRef.current();
      webListenersCleanupRef.current = null;
    }
  }, []);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    clearWebListeners();
  }, [clearWebListeners]);

  useEffect(() => clearTimer, [clearTimer]);

  if (disabled && holding) {
    setHolding(false);
  }

  useEffect(() => {
    if (!disabled) return;
    clearTimer();
    committedRef.current = false;
    cancelAnimation(progress);
    progress.set(0);
    pressScale.set(1);
  }, [clearTimer, disabled, pressScale, progress]);

  const handlePressOut = useCallback(() => {
    clearTimer();
    setHolding(false);
    pressScale.set(
      withTiming(1, {
        duration: MOTION_DURATION.press,
        easing: MOTION_EASING.easeOut,
      })
    );
    if (!committedRef.current) {
      cancelAnimation(progress);
      progress.set(
        withTiming(0, {
          duration: 200,
          easing: MOTION_EASING.easeOut,
        })
      );
    }
  }, [clearTimer, pressScale, progress]);

  const handlePressIn = useCallback(
    (e: GestureResponderEvent) => {
      if (disabled) return;
      committedRef.current = false;
      setHolding(true);
      onHoldStart?.();
      if (!reduced) {
        pressScale.set(
          withTiming(0.97, {
            duration: MOTION_DURATION.press,
            easing: MOTION_EASING.easeOut,
          })
        );
      }
      cancelAnimation(progress);
      progress.set(
        withTiming(1, {
          duration: holdDurationMs,
          easing: Easing.linear,
        })
      );
      clearTimer();

      // RNW does not enforce pressRetentionOffset during touch/pointer drags, so cancel
      // the hold timer if the pointer drifts outside the button or is canceled by the browser.
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        const targetEl = e.currentTarget as unknown as {
          getBoundingClientRect?: () => HoldBounds;
        } | null;
        const initialBounds = targetEl?.getBoundingClientRect?.() ?? null;
        const readBounds = () =>
          targetEl?.getBoundingClientRect?.() ?? initialBounds;
        const checkPoint = (x: number, y: number) => {
          const bounds = readBounds();
          if (
            bounds &&
            !isPointWithinHoldBounds({ x, y }, bounds, HOLD_RETENTION_PX)
          ) {
            handlePressOut();
          }
        };
        const onPointerMove = (ev: PointerEvent) => {
          checkPoint(ev.clientX, ev.clientY);
        };
        const onTouchMove = (ev: TouchEvent) => {
          const touch = ev.touches[0];
          if (touch) checkPoint(touch.clientX, touch.clientY);
        };
        const onCancel = () => {
          handlePressOut();
        };
        window.addEventListener('pointermove', onPointerMove);
        window.addEventListener('touchmove', onTouchMove, { passive: true });
        window.addEventListener('pointercancel', onCancel);
        window.addEventListener('touchcancel', onCancel);
        window.addEventListener('blur', onCancel);
        webListenersCleanupRef.current = () => {
          window.removeEventListener('pointermove', onPointerMove);
          window.removeEventListener('touchmove', onTouchMove);
          window.removeEventListener('pointercancel', onCancel);
          window.removeEventListener('touchcancel', onCancel);
          window.removeEventListener('blur', onCancel);
        };
      }

      timerRef.current = setTimeout(() => {
        committedRef.current = true;
        timerRef.current = null;
        clearWebListeners();
        setHolding(false);
        pressScale.set(
          withTiming(1, {
            duration: MOTION_DURATION.press,
            easing: MOTION_EASING.easeOut,
          })
        );
        onConfirm();
        progress.set(
          withTiming(0, {
            duration: 180,
            easing: MOTION_EASING.easeOut,
          })
        );
      }, holdDurationMs);
    },
    [
      clearTimer,
      clearWebListeners,
      disabled,
      handlePressOut,
      holdDurationMs,
      onConfirm,
      onHoldStart,
      pressScale,
      progress,
      reduced,
    ]
  );

  const buttonStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pressScale.get() }],
  }));

  const fillStyle = useAnimatedStyle(() => ({
    transform: [{ scaleX: progress.get() }],
    opacity: progress.get() > 0.01 ? 1 : 0,
  }));

  return (
    <AnimatedPressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint="Press and hold to confirm"
      accessibilityActions={[{ name: 'activate', label }]}
      onAccessibilityAction={(e) => {
        if (!disabled && e.nativeEvent.actionName === 'activate') {
          onConfirm();
        }
      }}
      disabled={disabled}
      pressRetentionOffset={HOLD_RETENTION_PX}
      // Keeps RNW PressResponder from delaying pressIn (50ms) or terminating on touch contextmenu.
      {...(Platform.OS === 'web'
        ? ({ delayPressIn: 0 } as Partial<PressableProps>)
        : null)}
      onLongPress={NOOP}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      style={[holdStyles.base, style, buttonStyle]}
    >
      <Animated.View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          holdStyles.fill,
          { backgroundColor: fillColor },
          fillStyle,
        ]}
      />
      <Text
        selectable={false}
        style={[
          labelStyle,
          holding && holdStyles.holdingLabel,
          holdStyles.label,
        ]}
      >
        {holding ? (holdingLabel ?? 'Hold…') : label}
      </Text>
    </AnimatedPressable>
  );
}

const holdStyles = StyleSheet.create({
  base: {
    overflow: 'hidden',
    position: 'relative',
    ...(Platform.OS === 'web'
      ? ({
          touchAction: 'none',
          userSelect: 'none',
          WebkitUserSelect: 'none',
          WebkitTouchCallout: 'none',
        } as ViewStyle)
      : null),
  },
  fill: {
    transformOrigin: 'left',
  },
  label:
    Platform.OS === 'web'
      ? ({
          pointerEvents: 'none',
          userSelect: 'none',
          WebkitUserSelect: 'none',
          WebkitTouchCallout: 'none',
        } as TextStyle)
      : {},
  holdingLabel: {
    color: colors.inkPrimary,
  },
});
