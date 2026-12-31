import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Tabs, useRouter } from 'expo-router';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  Activity,
  Dumbbell,
  Home,
  Library,
  Play,
  Plus,
} from 'lucide-react-native';
import { AlertDialog } from '@/components/Controls';
import { MiniActiveSessionBar } from '@/components/MiniActiveSessionBar';
import { PressScale } from '@/components/Motion';
import { useActiveSession } from '@/data/ActiveSessionProvider';
import { MOTION_DURATION, MOTION_EASING } from '@/theme/motion';
import { colors, radii, spacing, touchTargets, typography } from '@/theme/tokens';
import {
  triggerLightHaptic,
  triggerSelectionHaptic,
  triggerWarningHaptic,
} from '@/utils/haptics';

const LEFT_TABS = [
  { name: 'index', href: '/', label: 'Home', Icon: Home, slotIndex: 0 },
  { name: 'workout', href: '/workout', label: 'Workout', Icon: Dumbbell, slotIndex: 1 },
] as const;

const RIGHT_TABS = [
  { name: 'exercises', href: '/exercises', label: 'Exercises', Icon: Library, slotIndex: 3 },
  { name: 'progress', href: '/progress', label: 'Analytics', Icon: Activity, slotIndex: 4 },
] as const;

const ALL_TABS = [...LEFT_TABS, ...RIGHT_TABS] as const;
type TabHref = (typeof ALL_TABS)[number]['href'];

const SLOT_COUNT = 5;
const INDICATOR_RATIO = 0.65;
const INDICATOR_MAX_WIDTH = 72;
const FAB_SIZE = 54;
const FAB_RISE = 10;

function CustomTabBar({
  activeRouteName,
  bottomPadding,
  onNavigate,
}: {
  activeRouteName: string | undefined;
  bottomPadding: number;
  onNavigate: (href: TabHref) => void;
}) {
  const { activeSession, settings, startEmptySession } = useActiveSession();
  const reduced = useReducedMotion();
  const [barWidth, setBarWidth] = useState(0);
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);
  const startingRef = useRef(false);

  const activeTab = ALL_TABS.find((item) => item.name === activeRouteName);
  const activeSlotIndex = activeTab?.slotIndex ?? 0;
  const slotWidth = barWidth > 0 ? barWidth / SLOT_COUNT : 0;
  const indicatorWidth = Math.min(
    slotWidth * INDICATOR_RATIO,
    INDICATOR_MAX_WIDTH
  );
  const targetX =
    slotWidth * activeSlotIndex + (slotWidth - indicatorWidth) / 2;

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

  async function handleCenterAction() {
    if (startingRef.current) return;
    if (activeSession) {
      if (activeRouteName !== 'workout') {
        triggerSelectionHaptic(settings.hapticsEnabled);
        onNavigate('/workout');
      }
      return;
    }
    startingRef.current = true;
    setStarting(true);
    try {
      triggerLightHaptic(settings.hapticsEnabled);
      await startEmptySession();
      onNavigate('/workout');
    } catch (err) {
      triggerWarningHaptic(settings.hapticsEnabled);
      setStartError(
        err instanceof Error ? err.message : 'Unable to start Active Session.'
      );
    } finally {
      startingRef.current = false;
      setStarting(false);
    }
  }

  function renderTabButton({
    name,
    href,
    label,
    Icon,
  }: (typeof ALL_TABS)[number]) {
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
        <Text style={[styles.tabLabel, { color: tint }]} numberOfLines={1}>
          {label}
        </Text>
      </PressScale>
    );
  }

  const outerBg = showMiniBar ? colors.surfaceRecessed : colors.obsidianGround;

  return (
    <View style={[styles.dockWrapper, { backgroundColor: outerBg }]}>
      {showMiniBar ? (
        <MiniActiveSessionBar
          session={activeSession}
          onPress={() => onNavigate('/workout')}
        />
      ) : null}

      <View
        style={[
          styles.tabBarOuter,
          { paddingBottom: bottomPadding, backgroundColor: outerBg },
        ]}
        onLayout={(e) => {
          const next = e.nativeEvent.layout.width;
          if (next > 0 && next !== barWidth) setBarWidth(next);
        }}
      >
        <View pointerEvents="none" style={styles.tabBarSurface} />
        <Animated.View
          pointerEvents="none"
          style={[styles.activeIndicator, indicatorStyle]}
        />

        {LEFT_TABS.map(renderTabButton)}

        <View style={styles.fabSlot}>
          <PressScale
            scaleDown={0.92}
            accessibilityRole="button"
            accessibilityLabel={
              activeSession ? 'Resume Workout' : 'Start Workout'
            }
            accessibilityState={{ disabled: starting, busy: starting }}
            disabled={starting}
            onPress={() => void handleCenterAction()}
            style={({ pressed }) => [
              styles.fabButton,
              { borderColor: outerBg },
              pressed && styles.fabButtonPressed,
              starting && styles.fabButtonDisabled,
            ]}
          >
            {activeSession ? (
              <Play
                color={colors.obsidianGround}
                fill={colors.obsidianGround}
                size={20}
                strokeWidth={2.2}
                style={styles.playIconOptical}
              />
            ) : (
              <Plus
                color={colors.obsidianGround}
                size={24}
                strokeWidth={2.6}
              />
            )}
          </PressScale>
        </View>

        {RIGHT_TABS.map(renderTabButton)}
      </View>

      <AlertDialog
        visible={startError !== null}
        title="Unable to Start Workout"
        message={startError ?? ''}
        onDismiss={() => setStartError(null)}
      />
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
    backgroundColor: colors.obsidianGround,
  },
  // Keeps the raised circle's full 54x54 touch area inside parent bounds so Android never clips touches.
  tabBarOuter: {
    flexDirection: 'row',
    position: 'relative',
  },
  tabBarSurface: {
    position: 'absolute',
    top: FAB_RISE,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.surfaceRecessed,
    borderTopColor: colors.borderSubtle,
    borderTopWidth: 1,
  },
  tabItem: {
    flex: 1,
    marginTop: FAB_RISE,
    minHeight: touchTargets.minimum,
    paddingTop: spacing.xs,
    paddingBottom: 2,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 1,
  },
  fabSlot: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'flex-start',
  },
  fabButton: {
    width: FAB_SIZE,
    height: FAB_SIZE,
    borderRadius: radii.pill,
    borderWidth: 3,
    backgroundColor: colors.crimsonPrimary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fabButtonPressed: {
    backgroundColor: colors.crimsonPressed,
  },
  fabButtonDisabled: {
    opacity: 0.6,
  },
  playIconOptical: {
    marginLeft: 2,
  },
  activeIndicator: {
    position: 'absolute',
    top: FAB_RISE - 1,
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
