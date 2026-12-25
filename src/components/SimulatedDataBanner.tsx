import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  FadeIn,
  FadeInUp,
  FadeOut,
  FadeOutUp,
  useReducedMotion,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FlaskConical, LogOut } from 'lucide-react-native';
import { ConfirmDialog } from '@/components/Controls';
import { PressScale } from '@/components/Motion';
import { useActiveSession } from '@/data/ActiveSessionProvider';
import { MOTION_DURATION, MOTION_EASING } from '@/theme/motion';
import { colors, radii, spacing, typography } from '@/theme/tokens';
import { triggerLightHaptic, triggerWarningHaptic } from '@/utils/haptics';

const BANNER_ENTER = FadeInUp.duration(MOTION_DURATION.bannerIn).easing(
  MOTION_EASING.easeOut
);
const BANNER_EXIT = FadeOutUp.duration(MOTION_DURATION.bannerOut).easing(
  MOTION_EASING.easeOut
);
const BANNER_REDUCED_ENTER = FadeIn.duration(MOTION_DURATION.reducedFade);
const BANNER_REDUCED_EXIT = FadeOut.duration(MOTION_DURATION.reducedFade);

export function SimulatedDataBanner() {
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const { isSimulated, activeSession, settings, exitSimulatedData } =
    useActiveSession();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [exiting, setExiting] = useState(false);

  if (!isSimulated) return null;

  async function performExit() {
    if (exiting) return;
    setExiting(true);
    try {
      triggerLightHaptic(settings.hapticsEnabled);
      await exitSimulatedData();
      setConfirmOpen(false);
    } finally {
      setExiting(false);
    }
  }

  function handleExitPress() {
    if (exiting) return;
    if (activeSession) {
      triggerWarningHaptic(settings.hapticsEnabled);
      setConfirmOpen(true);
      return;
    }
    void performExit();
  }

  return (
    <>
      <Animated.View
        entering={reduced ? BANNER_REDUCED_ENTER : BANNER_ENTER}
        exiting={reduced ? BANNER_REDUCED_EXIT : BANNER_EXIT}
        accessibilityRole="header"
        style={[styles.outer, { paddingTop: insets.top }]}
      >
        <View style={styles.inner}>
          <View style={styles.left}>
            <FlaskConical
              color={colors.warmupAmber}
              size={15}
              strokeWidth={2.2}
            />
            <Text style={styles.badgeText} numberOfLines={1}>
              SIMULATED DATA
            </Text>
            <Text style={styles.subText} numberOfLines={1}>
              · Real logs safe
            </Text>
          </View>

          <PressScale
            scaleDown={0.95}
            accessibilityRole="button"
            accessibilityLabel="Exit simulated data and return to your logs"
            disabled={exiting}
            hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
            onPress={handleExitPress}
            style={({ pressed }) => [
              styles.exitButton,
              pressed && !exiting && styles.exitButtonPressed,
              exiting && styles.disabled,
            ]}
          >
            <LogOut color={colors.inkPrimary} size={13} strokeWidth={2.2} />
            <Text style={styles.exitLabel}>
              {exiting ? 'Exiting…' : 'Exit'}
            </Text>
          </PressScale>
        </View>
      </Animated.View>

      <ConfirmDialog
        visible={confirmOpen}
        title="Exit simulated data?"
        message="Your simulated Active Session will be discarded and your real logs will be restored."
        confirmLabel="Exit"
        cancelLabel="Keep exploring"
        disabled={exiting}
        onCancel={() => setConfirmOpen(false)}
        onConfirm={() => void performExit()}
      />
    </>
  );
}

const styles = StyleSheet.create({
  outer: {
    backgroundColor: colors.surfaceElevated,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderStrong,
  },
  inner: {
    maxWidth: 720,
    width: '100%',
    alignSelf: 'center',
    minHeight: 42,
    paddingHorizontal: spacing.screen,
    paddingVertical: spacing.xs,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  left: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  badgeText: {
    ...typography.micro,
    color: colors.inkPrimary,
    letterSpacing: 0.6,
    flexShrink: 0,
  },
  subText: {
    ...typography.meta,
    color: colors.inkSecondary,
    flexShrink: 1,
  },
  exitButton: {
    minHeight: 32,
    paddingHorizontal: spacing.md,
    borderRadius: radii.pill,
    backgroundColor: colors.surfaceInteractive,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    flexShrink: 0,
  },
  exitButtonPressed: {
    backgroundColor: colors.surfaceCard,
  },
  exitLabel: {
    ...typography.micro,
    color: colors.inkPrimary,
  },
  disabled: {
    opacity: 0.45,
  },
});
