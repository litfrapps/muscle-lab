import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  FadeIn,
  FadeInUp,
  FadeOut,
  FadeOutUp,
  useReducedMotion,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AlertCircle, CheckCircle2, X } from 'lucide-react-native';
import { PressScale } from '@/components/Motion';
import { MOTION_DURATION, MOTION_EASING } from '@/theme/motion';
import {
  colors,
  radii,
  spacing,
  touchTargets,
  typography,
} from '@/theme/tokens';

const TOAST_ENTER = FadeInUp.duration(MOTION_DURATION.bannerIn).easing(
  MOTION_EASING.easeOut
);
const TOAST_EXIT = FadeOutUp.duration(MOTION_DURATION.bannerOut).easing(
  MOTION_EASING.easeOut
);
const TOAST_REDUCED_ENTER = FadeIn.duration(MOTION_DURATION.reducedFade);
const TOAST_REDUCED_EXIT = FadeOut.duration(MOTION_DURATION.reducedFade);

// Clears SimulatedDataBanner or WebSafeguardBanner when active at top of viewport.
const TOP_BANNER_OFFSET = 56;

interface RestToastProps {
  message: string;
  hasTopBanner: boolean;
  onDismiss: () => void;
}

export function RestToast({ message, hasTopBanner, onDismiss }: RestToastProps) {
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const topOffset =
    insets.top + spacing.sm + (hasTopBanner ? TOP_BANNER_OFFSET : 0);
  const isComplete = message === 'Rest complete';

  return (
    <View
      pointerEvents="box-none"
      style={[styles.host, { top: topOffset }]}
    >
      {message ? (
        <Animated.View
          entering={reduced ? TOAST_REDUCED_ENTER : TOAST_ENTER}
          exiting={reduced ? TOAST_REDUCED_EXIT : TOAST_EXIT}
          accessibilityLiveRegion="polite"
          style={styles.toastWrap}
        >
          <PressScale
            scaleDown={0.97}
            accessibilityRole="button"
            accessibilityLabel={message}
            accessibilityHint="Tap to dismiss"
            onPress={onDismiss}
            style={({ pressed }) => [
              styles.toast,
              pressed && styles.toastPressed,
            ]}
          >
            {isComplete ? (
              <CheckCircle2
                color={colors.completeGreen}
                size={18}
                strokeWidth={2.2}
              />
            ) : (
              <AlertCircle color={colors.danger} size={18} strokeWidth={2.2} />
            )}
            <Text style={styles.label} numberOfLines={2}>
              {message}
            </Text>
            <X color={colors.inkSecondary} size={15} strokeWidth={2.2} />
          </PressScale>
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  host: {
    position: 'absolute',
    left: spacing.screen,
    right: spacing.screen,
    alignItems: 'center',
    zIndex: 100,
    elevation: 10,
  },
  toastWrap: {
    maxWidth: 360,
  },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: touchTargets.minimum,
    paddingHorizontal: spacing.card,
    paddingVertical: spacing.sm,
    borderRadius: radii.pill,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    shadowColor: colors.obsidianGround,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.45,
    shadowRadius: 12,
    elevation: 8,
  },
  toastPressed: {
    backgroundColor: colors.surfaceInteractive,
  },
  label: {
    ...typography.bodyStrong,
    color: colors.inkPrimary,
    flexShrink: 1,
  },
});
