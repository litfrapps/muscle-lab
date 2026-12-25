import { Easing, ReduceMotion } from 'react-native-reanimated';

/**
 * Emil Kowalski design-engineering motion tokens for Muscle Lab.
 * Keep UI transitions crisp (<260ms), never use ease-in, never animate from scale(0).
 */
export const MOTION_EASING = {
  /** Strong ease-out for entering/exiting UI and press feedback */
  easeOut: Easing.bezier(0.23, 1, 0.32, 1),
  /** Natural acceleration/deceleration for on-screen movement (sliding pills, tab bars) */
  easeInOut: Easing.bezier(0.77, 0, 0.175, 1),
} as const;

export const MOTION_DURATION = {
  press: 120,
  popoverIn: 160,
  scrimIn: 180,
  segment: 210,
  tabIndicator: 200,
  bannerIn: 220,
  bannerOut: 170,
  layout: 200,
  reducedFade: 140,
} as const;

/** Tactile & livelier spring presets (Apple duration + dampingRatio form) */
export const MOTION_SPRING = {
  /** Subtle tactile spring for dialogs, panels, and celebratory cards */
  tactile: {
    duration: 240,
    dampingRatio: 0.82,
    reduceMotion: ReduceMotion.System,
  },
  /** Crisp pop for gym-floor set completion & PR badge */
  check: {
    duration: 220,
    dampingRatio: 0.72,
    reduceMotion: ReduceMotion.System,
  },
  /** Sheet entrance and snap-back */
  sheet: {
    duration: 280,
    dampingRatio: 0.86,
    reduceMotion: ReduceMotion.System,
  },
  /** Sheet dismissal — clamped so it never flashes a gap past the edge */
  sheetDismiss: {
    duration: 240,
    dampingRatio: 1,
    overshootClamping: true,
    reduceMotion: ReduceMotion.System,
  },
} as const;

/** Apple exponential-decay momentum projection (worklet) */
export function projectMomentum(
  velocity: number,
  decelerationRate = 0.998
): number {
  'worklet';
  return ((velocity / 1000) * decelerationRate) / (1 - decelerationRate);
}

/** Rubber-band boundary resistance (worklet) */
export function rubberband(
  overshoot: number,
  dimension: number,
  constant = 0.55
): number {
  'worklet';
  if (dimension <= 0) return 0;
  return (
    (overshoot * dimension * constant) /
    (dimension + constant * Math.abs(overshoot))
  );
}
