import { useEffect, type ReactNode } from 'react';
import { Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Polygon } from 'react-native-svg';
import { useActiveSession } from '@/data/ActiveSessionProvider';
import { MOTION_EASING } from '@/theme/motion';
import { colors, radii, spacing, typography } from '@/theme/tokens';

interface ScreenShellProps {
  title?: string;
  subtitle?: string;
  headerLeft?: ReactNode;
  headerRight?: ReactNode;
  bottomSafeArea?: boolean;
  children: ReactNode;
}

export function ScreenShell({
  title,
  subtitle,
  headerLeft,
  headerRight,
  bottomSafeArea = false,
  children,
}: ScreenShellProps) {
  const { hasTopBanner } = useActiveSession();
  const insets = useSafeAreaInsets();
  const showHeader = Boolean(title || subtitle || headerLeft || headerRight);
  const webStackBottomInset =
    Platform.OS === 'web' && bottomSafeArea ? insets.bottom : 0;
  return (
    <SafeAreaView
      style={styles.safeArea}
      edges={showHeader && !hasTopBanner ? ['top'] : []}
    >
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.content,
          !showHeader && styles.contentCompactTop,
          webStackBottomInset > 0 && {
            paddingBottom: spacing.bottomSafe + webStackBottomInset,
          },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {showHeader ? (
          <View style={styles.header}>
            {headerLeft ? (
              <View style={styles.headerLeft}>{headerLeft}</View>
            ) : null}
            {title || subtitle ? (
              <View style={styles.headerText}>
                {title ? <Text style={styles.title}>{title}</Text> : null}
                {subtitle ? (
                  <Text style={styles.subtitle}>{subtitle}</Text>
                ) : null}
              </View>
            ) : null}
            {headerRight ? (
              <View style={styles.headerRight}>{headerRight}</View>
            ) : null}
          </View>
        ) : null}
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}

interface SurfaceCardProps {
  label?: string;
  children: ReactNode;
}

export function SurfaceCard({ label, children }: SurfaceCardProps) {
  return (
    <View style={styles.card}>
      {label ? <Text style={styles.cardLabel}>{label}</Text> : null}
      {children}
    </View>
  );
}

export function SectionRail({ title }: { title: string }) {
  const reduced = useReducedMotion();
  const railScale = useSharedValue(reduced ? 1 : 0);
  const slash1 = useSharedValue(reduced ? 1 : 0);
  const slash2 = useSharedValue(reduced ? 1 : 0);
  const slash3 = useSharedValue(reduced ? 1 : 0);

  useEffect(() => {
    if (reduced) {
      railScale.set(1);
      slash1.set(1);
      slash2.set(1);
      slash3.set(1);
      return;
    }
    railScale.set(
      withTiming(1, { duration: 240, easing: MOTION_EASING.easeOut })
    );
    slash1.set(
      withDelay(60, withTiming(1, { duration: 180, easing: MOTION_EASING.easeOut }))
    );
    slash2.set(
      withDelay(105, withTiming(1, { duration: 180, easing: MOTION_EASING.easeOut }))
    );
    slash3.set(
      withDelay(145, withTiming(1, { duration: 180, easing: MOTION_EASING.easeOut }))
    );
  }, [railScale, reduced, slash1, slash2, slash3]);

  const crimsonLineStyle = useAnimatedStyle(() => ({
    transform: [{ scaleX: railScale.get() }],
  }));
  const slash1Style = useAnimatedStyle(() => ({
    opacity: slash1.get(),
    transform: [{ translateX: (1 - slash1.get()) * -4 }],
  }));
  const slash2Style = useAnimatedStyle(() => ({
    opacity: slash2.get(),
    transform: [{ translateX: (1 - slash2.get()) * -4 }],
  }));
  const slash3Style = useAnimatedStyle(() => ({
    opacity: slash3.get(),
    transform: [{ translateX: (1 - slash3.get()) * -4 }],
  }));

  return (
    <View style={styles.sectionRail}>
      <Text accessibilityRole="header" style={styles.sectionRailTitle}>
        {title}
      </Text>
      <View
        style={styles.railDecor}
        aria-hidden
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <View style={styles.railLine}>
          <View style={styles.railLineBase} />
          <Animated.View
            style={[styles.railLineCrimson, crimsonLineStyle]}
          />
        </View>
        <View style={styles.slashRow}>
          <Animated.View style={slash1Style}>
            <Svg width={6} height={11} viewBox="0 0 6 11">
              <Polygon points="2.5,0 5.5,0 3,11 0,11" fill={colors.crimsonPrimary} />
            </Svg>
          </Animated.View>
          <Animated.View style={[styles.slashOverlap, slash2Style]}>
            <Svg width={6} height={11} viewBox="0 0 6 11">
              <Polygon points="2.5,0 5.5,0 3,11 0,11" fill={colors.crimsonPrimary} />
            </Svg>
          </Animated.View>
          <Animated.View style={[styles.slashOverlap, slash3Style]}>
            <Svg width={6} height={11} viewBox="0 0 6 11">
              <Polygon points="2.5,0 5.5,0 3,11 0,11" fill={colors.crimsonPrimary} />
            </Svg>
          </Animated.View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.obsidianGround,
  },
  scroll: {
    flex: 1,
  },
  content: {
    paddingHorizontal: spacing.screen,
    paddingTop: spacing.sm,
    paddingBottom: spacing.bottomSafe,
    gap: spacing.card,
    maxWidth: 720,
    width: '100%',
    alignSelf: 'center',
  },
  contentCompactTop: {
    paddingTop: spacing.sm,
    gap: spacing.md,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    marginBottom: -spacing.xs,
  },
  headerText: {
    flex: 1,
    gap: 2,
  },
  headerLeft: {
    flexShrink: 0,
  },
  headerRight: {
    flexShrink: 0,
  },
  title: {
    ...typography.displayHero,
    fontSize: 26,
    lineHeight: 28,
    includeFontPadding: false,
    color: colors.inkPrimary,
  },
  subtitle: {
    ...typography.meta,
    color: colors.inkSecondary,
  },
  card: {
    backgroundColor: colors.surfaceCard,
    borderColor: colors.borderSubtle,
    borderWidth: 1,
    borderRadius: radii.card,
    padding: spacing.card,
    gap: spacing.md,
  },
  cardLabel: {
    ...typography.sectionHeader,
    fontVariant: ['tabular-nums'],
    color: colors.inkSecondary,
  },
  sectionRail: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: -spacing.sm,
  },
  sectionRailTitle: {
    ...typography.sectionHeader,
    fontVariant: ['tabular-nums'],
    color: colors.inkPrimary,
  },
  railDecor: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  railLine: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    height: 1,
  },
  railLineBase: {
    flex: 1,
    height: 1,
    backgroundColor: colors.borderStrong,
  },
  railLineCrimson: {
    width: 28,
    height: 1,
    backgroundColor: colors.crimsonPrimary,
    transformOrigin: 'left',
  },
  slashRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  slashOverlap: {
    marginLeft: -0.5,
  },
});
