import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Tabs, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Activity, Dumbbell, Home, Library } from 'lucide-react-native';
import { MiniActiveSessionBar } from '@/components/MiniActiveSessionBar';
import { useActiveSession } from '@/data/ActiveSessionProvider';
import { colors, spacing, touchTargets, typography } from '@/theme/tokens';

const TAB_ITEMS = [
  { name: 'index', href: '/', label: 'Home', Icon: Home },
  { name: 'workout', href: '/workout', label: 'Workout', Icon: Dumbbell },
  { name: 'exercises', href: '/exercises', label: 'Exercises', Icon: Library },
  { name: 'progress', href: '/progress', label: 'Analytics', Icon: Activity },
] as const;

export default function TabsLayout() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { activeSession } = useActiveSession();
  const bottomPadding = Math.max(insets.bottom, spacing.sm);

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: colors.obsidianGround },
      }}
      tabBar={({ state }) => {
        const currentRouteName = state.routes[state.index]?.name;
        const showMiniBar =
          activeSession !== null &&
          (currentRouteName === 'index' ||
            currentRouteName === 'exercises' ||
            currentRouteName === 'progress');

        return (
          <View style={styles.dockWrapper}>
            {showMiniBar ? (
              <MiniActiveSessionBar
                session={activeSession}
                onPress={() => router.navigate('/workout')}
              />
            ) : null}

            <View style={[styles.tabBar, { paddingBottom: bottomPadding }]}>
              {TAB_ITEMS.map(({ name, href, label, Icon }) => {
                const routeIndex = state.routes.findIndex(
                  (route) => route.name === name
                );
                const isFocused = state.index === routeIndex;
                const tint = isFocused
                  ? colors.crimsonPrimary
                  : colors.inkSecondary;

                return (
                  <Pressable
                    key={name}
                    accessibilityRole="tab"
                    accessibilityLabel={label}
                    accessibilityState={{ selected: isFocused }}
                    onPress={() => {
                      if (!isFocused) {
                        router.navigate(href);
                      }
                    }}
                    style={styles.tabItem}
                  >
                    {isFocused ? <View style={styles.activeIndicator} /> : null}
                    <Icon color={tint} size={22} strokeWidth={2} />
                    <Text style={[styles.tabLabel, { color: tint }]}>
                      {label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        );
      }}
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
    backgroundColor: colors.surfaceRecessed,
    borderTopColor: colors.borderSubtle,
    borderTopWidth: 1,
  },
  tabItem: {
    flex: 1,
    minHeight: touchTargets.primaryCta,
    paddingTop: spacing.xs,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  activeIndicator: {
    position: 'absolute',
    top: -1,
    width: '60%',
    height: 2,
    backgroundColor: colors.crimsonPrimary,
  },
  tabLabel: {
    ...typography.micro,
  },
});
