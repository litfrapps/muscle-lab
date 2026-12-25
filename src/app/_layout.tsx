import { useEffect } from 'react';
import { StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { DarkTheme, ThemeProvider } from '@react-navigation/native';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import { appFontAssets } from '@/theme/fonts';
import { colors, typography } from '@/theme/tokens';
import { SimulatedDataBanner } from '@/components/SimulatedDataBanner';
import { ActiveSessionProvider } from '@/data/ActiveSessionProvider';
import { RepositoryProvider } from '@/data/RepositoryProvider';

void SplashScreen.preventAutoHideAsync();

const navigationTheme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    primary: colors.crimsonPrimary,
    background: colors.obsidianGround,
    card: colors.surfaceRecessed,
    text: colors.inkPrimary,
    border: colors.borderSubtle,
    notification: colors.crimsonPrimary,
  },
};

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts(appFontAssets);

  useEffect(() => {
    if (fontsLoaded || fontError) {
      void SplashScreen.hideAsync();
    }
  }, [fontsLoaded, fontError]);

  if (!fontsLoaded && !fontError) {
    return null;
  }

  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <RepositoryProvider>
          <ActiveSessionProvider>
            <ThemeProvider value={navigationTheme}>
              <StatusBar style="light" />
              <SimulatedDataBanner />
              <Stack
                screenOptions={{
                  headerShown: false,
                  contentStyle: { backgroundColor: colors.obsidianGround },
                  animation: 'fade_from_bottom',
                }}
              >
                <Stack.Screen name="(tabs)" />
                <Stack.Screen
                  name="settings"
                  options={{
                    headerShown: true,
                    title: 'Settings',
                    headerStyle: { backgroundColor: colors.surfaceRecessed },
                    headerTintColor: colors.inkPrimary,
                    headerShadowVisible: false,
                    headerTitleStyle: {
                      fontFamily: typography.screenTitle.fontFamily,
                      fontSize: typography.screenTitle.fontSize,
                    },
                  }}
                />
                <Stack.Screen
                  name="measurements"
                  options={{
                    headerShown: true,
                    title: 'Body Measurements',
                    headerStyle: { backgroundColor: colors.surfaceRecessed },
                    headerTintColor: colors.inkPrimary,
                    headerShadowVisible: false,
                    headerTitleStyle: {
                      fontFamily: typography.screenTitle.fontFamily,
                      fontSize: typography.screenTitle.fontSize,
                    },
                  }}
                />
                <Stack.Screen
                  name="calculators"
                  options={{
                    headerShown: false,
                  }}
                />
              </Stack>
            </ThemeProvider>
          </ActiveSessionProvider>
        </RepositoryProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.obsidianGround,
  },
});
