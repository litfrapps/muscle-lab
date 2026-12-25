import { useActiveSession } from '@/data/ActiveSessionProvider';
import { useRemaining } from '@/data/useRest';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  FadeIn,
  FadeInDown,
  FadeOut,
  FadeOutDown,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { ChevronRight } from 'lucide-react-native';
import { PressScale } from '@/components/Motion';
import { formatElapsedDuration, getElapsedSeconds } from '@/domain/sessions';
import type { Session } from '@/domain/types';
import { MOTION_DURATION, MOTION_EASING } from '@/theme/motion';
import {
  colors,
  radii,
  spacing,
  touchTargets,
  typography,
} from '@/theme/tokens';

const BAR_ENTER = FadeInDown.duration(MOTION_DURATION.bannerIn).easing(
  MOTION_EASING.easeOut
);
const BAR_EXIT = FadeOutDown.duration(MOTION_DURATION.bannerOut).easing(
  MOTION_EASING.easeOut
);
const BAR_REDUCED_ENTER = FadeIn.duration(MOTION_DURATION.reducedFade);
const BAR_REDUCED_EXIT = FadeOut.duration(MOTION_DURATION.reducedFade);

interface MiniActiveSessionBarProps {
  session: Session;
  onPress: () => void;
}

export function MiniActiveSessionBar({
  session,
  onPress,
}: MiniActiveSessionBarProps) {
  const { rest } = useActiveSession();
  const left = useRemaining(rest.timer);
  const reduced = useReducedMotion();
  const pulse = useSharedValue(1);
  const [elapsedSeconds, setElapsedSeconds] = useState(() =>
    getElapsedSeconds(session.startedAt)
  );

  useEffect(() => {
    const tick = () => setElapsedSeconds(getElapsedSeconds(session.startedAt));
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [session.startedAt]);

  useEffect(() => {
    if (reduced) {
      pulse.set(1);
      return;
    }
    pulse.set(
      withRepeat(
        withSequence(
          withTiming(0.4, { duration: 900, easing: Easing.inOut(Easing.ease) }),
          withTiming(1, { duration: 900, easing: Easing.inOut(Easing.ease) })
        ),
        -1,
        false
      )
    );
    return () => cancelAnimation(pulse);
  }, [pulse, reduced]);

  const dotStyle = useAnimatedStyle(() => ({
    opacity: pulse.get(),
  }));

  const completedSets = session.entries.reduce(
    (sum, entry) => sum + entry.sets.filter((set) => set.completed).length,
    0
  );

  return (
    <Animated.View
      entering={reduced ? BAR_REDUCED_ENTER : BAR_ENTER}
      exiting={reduced ? BAR_REDUCED_EXIT : BAR_EXIT}
      style={styles.outer}
    >
      <PressScale
        scaleDown={0.98}
        accessibilityRole="button"
        accessibilityLabel="Resume Active Session"
        onPress={onPress}
        style={({ pressed }) => [styles.bar, pressed && styles.barPressed]}
      >
        <View style={styles.left}>
          <Animated.View style={[styles.liveDot, dotStyle]} />
          <View style={styles.copy}>
            <Text style={styles.title} numberOfLines={1}>
              {rest.timer
                ? 'Rest ' + formatElapsedDuration(left)
                : 'ACTIVE SESSION'}
            </Text>
            <Text style={styles.meta} numberOfLines={1}>
              {session.entries.length}{' '}
              {session.entries.length === 1 ? 'Exercise' : 'Exercises'} ·{' '}
              {completedSets} {completedSets === 1 ? 'Set' : 'Sets'} done
            </Text>
          </View>
        </View>

        <View style={styles.right}>
          <Text style={styles.timer}>
            {formatElapsedDuration(elapsedSeconds)}
          </Text>
          <ChevronRight color={colors.inkPrimary} size={18} strokeWidth={2.2} />
        </View>
      </PressScale>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  outer: {
    backgroundColor: colors.surfaceRecessed,
    borderTopWidth: 1,
    borderTopColor: colors.borderSubtle,
    paddingHorizontal: spacing.screen,
    paddingVertical: spacing.sm,
  },
  bar: {
    maxWidth: 720,
    width: '100%',
    alignSelf: 'center',
    minHeight: touchTargets.primaryCta,
    borderRadius: radii.control,
    backgroundColor: colors.surfaceElevated,
    paddingHorizontal: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  barPressed: {
    backgroundColor: colors.surfaceInteractive,
  },
  left: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  liveDot: {
    width: 10,
    height: 10,
    borderRadius: radii.pill,
    backgroundColor: colors.crimsonPrimary,
  },
  copy: {
    flex: 1,
    gap: 2,
  },
  title: {
    ...typography.sectionHeader,
    fontVariant: ['tabular-nums'],
    color: colors.inkPrimary,
  },
  meta: {
    ...typography.meta,
    color: colors.inkSecondary,
    fontVariant: ['tabular-nums'],
  },
  right: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  timer: {
    ...typography.numericInput,
    color: colors.inkPrimary,
  },
});
