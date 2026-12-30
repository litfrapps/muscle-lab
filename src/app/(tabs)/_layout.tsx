import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Tabs, useRouter } from 'expo-router';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Activity, Dumbbell, Home, Library } from 'lucide-react-native';
import { MiniActiveSessionBar } from '@/components/MiniActiveSessionBar';
import { PressScale } from '@/components/Motion';
import { useActiveSession } from '@/data/ActiveSessionProvider';
import { MOTION_DURATION, MOTION_EASING } from '@/theme/motion';
import { colors, spacing, touchTargets, typography } from '@/theme/tokens';
import { triggerSelectionHaptic } from '@/utils/haptics';

const TAB_ITEMS = [
  { name: 'index', href: '/', label: 'Home', Icon: Home },
  { name: 'workout', href: '/workout', label: 'Workout', Icon: Dumbbell },
  { name: 'exercises', href: '/exercises', label: 'Exercises', Icon: Library },
  { name: 'progress', href: '/progress', label: 'Analytics', Icon: Activity },
] as const;

const INDICATOR_RATIO = 0.6;

function CustomTabBar({
  activeRouteName,
  bottomPadding,
  onNavigate,
}: {
  activeRouteName: string | undefined;
  bottomPadding: number;
  onNavigate: (href: (typeof TAB_ITEMS)[number]['href']) => void;
}) {
  const { activeSession, settings } = useActiveSession();
  const reduced = useReducedMotion();
  const [barWidth, setBarWidth] = useState(0);

  const activeVisualIndex = Math.max(
    0,
    TAB_ITEMS.findIndex((item) => item.name === activeRouteName)
  );
  const slotWidth = barWidth > 0 ? barWidth / TAB_ITEMS.length : 0;
  const indicatorWidth = slotWidth * INDICATOR_RATIO;
  const targetX =
    slotWidth * activeVisualIndex + (slotWidth - indicatorWidth) / 2;

  const indicatorX = useSharedValue(0);
  const hasPositioned = useSharedValue(false);

  useEffect(() => {
    if (slotWidth <= 0) return;
    if (!hasPositioned.get() || reduced) {
      hasPositioned.set(true);
      indicatorX.set(targetX);
      return;
    }
    indicatorX.set(
      withTiming(targetX, {
        duration: MOTION_DURATION.tabIndicator,
        easing: MOTION_EASING.easeInOut,
      })
    );
  }, [hasPositioned, indicatorX, reduced, slotWidth, targetX]);

  const indicatorStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: indicatorX.get() }],
    width: indicatorWidth,
    opacity: slotWidth > 0 ? 1 : 0,
  }));

  const showMiniBar =
    activeSession !== null &&
    (activeRouteName === 'index' ||
      activeRouteName === 'exercises' ||
      activeRouteName === 'progress');

  return (
    <View style={styles.dockWrapper}>
      {showMiniBar ? (
        <MiniActiveSessionBar
          session={activeSession}
          onPress={() => onNavigate('/workout')}
        />
      ) : null}

      <View
        style={[styles.tabBar, { paddingBottom: bottomPadding }]}
        onLayout={(e) => {
          const next = e.nativeEvent.layout.width;
          if (next > 0 && next !== barWidth) setBarWidth(next);
        }}
      >
        <Animated.View
          pointerEvents="none"
          style={[styles.activeIndicator, indicatorStyle]}
        />
        {TAB_ITEMS.map(({ name, href, label, Icon }) => {
          const isFocused = activeRouteName === name;
          const tint = isFocused ? colors.crimsonPrimary : colors.inkSecondary;

          return (
            <PressScale
              key={name}
              scaleDown={0.94}
              accessibilityRole="tab"
              accessibilityLabel={label}
              accessibilityState={{ selected: isFocused }}
              onPress={() => {
                if (!isFocused) {
                  triggerSelectionHaptic(settings.hapticsEnabled);
                  onNavigate(href);
                }
              }}
              style={styles.tabItem}
            >
              <Icon color={tint} size={19} strokeWidth={2} />
              <Text style={[styles.tabLabel, { color: tint }]}>{label}</Text>
            </PressScale>
          );
        })}
      </View>
    </View>
  );
}

export default function TabsLayout() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const bottomPadding = Math.max(insets.bottom, 2);

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        animation: 'none',
        sceneStyle: { backgroundColor: colors.obsidianGround },
      }}
      tabBar={({ state }) => (
        <CustomTabBar
          activeRouteName={state.routes[state.index]?.name}
          bottomPadding={bottomPadding}
          onNavigate={(href) => router.navigate(href)}
        />
      )}
    >
      <Tabs.Screen name="index" options={{ title: 'Home' }} />
      <Tabs.Screen name="workout" options={{ title: 'Workout' }} />
      <Tabs.Screen name="exercises" options={{ title: 'Exercises' }} />
      <Tabs.Screen name="progress" options={{ title: 'Analytics' }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  dockWrapper: {
    backgroundColor: colors.surfaceRecessed,
  },
  tabBar: {
    flexDirection: 'row',
    position: 'relative',
    backgroundColor: colors.surfaceRecessed,
    borderTopColor: colors.borderSubtle,
    borderTopWidth: 1,
  },
  tabItem: {
    flex: 1,
    minHeight: touchTargets.minimum,
    paddingTop: spacing.xs,
    paddingBottom: 2,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 1,
  },
  activeIndicator: {
    position: 'absolute',
    top: -1,
    left: 0,
    height: 2,
    backgroundColor: colors.crimsonPrimary,
  },
  tabLabel: {
    ...typography.micro,
    fontSize: 10,
    lineHeight: 13,
  },
});
