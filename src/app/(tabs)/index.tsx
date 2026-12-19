import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Play, Settings } from 'lucide-react-native';
import { ScreenShell, SurfaceCard } from '@/components/ScreenShell';
import { colors, radii, spacing, touchTargets, typography } from '@/theme/tokens';

export default function HomeScreen() {
  const router = useRouter();

  return (
    <ScreenShell
      title="MUSCLE LAB"
      subtitle="Local-only hypertrophy tracker"
      headerRight={
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Open Settings"
          onPress={() => router.push('/settings')}
          style={({ pressed }) => [
            styles.iconButton,
            pressed && styles.iconButtonPressed,
          ]}
        >
          <Settings color={colors.inkPrimary} size={20} strokeWidth={2} />
        </Pressable>
      }
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Start Session"
        onPress={() => router.push('/workout')}
        style={({ pressed }) => [
          styles.primaryCta,
          pressed && styles.primaryCtaPressed,
        ]}
      >
        <Play color={colors.inkPrimary} size={18} strokeWidth={2.4} />
        <Text style={styles.primaryCtaText}>START SESSION</Text>
      </Pressable>

      <SurfaceCard label="Effective Volume (Mon–Sun)">
        <View style={styles.statRow}>
          <View style={styles.statBlock}>
            <Text style={styles.metricValue}>0.0</Text>
            <Text style={styles.statCaption}>Qualifying sets</Text>
          </View>
          <View style={styles.statBlock}>
            <Text style={styles.metricValue}>0</Text>
            <Text style={styles.statCaption}>Completed Sessions</Text>
          </View>
        </View>
        <Text style={styles.helperText}>
          Weekly Effective Volume and Muscle Group drill-downs activate as soon as you log your first Completed Session.
        </Text>
      </SurfaceCard>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  iconButton: {
    width: touchTargets.minimum,
    height: touchTargets.minimum,
    borderRadius: radii.control,
    backgroundColor: colors.surfaceCard,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconButtonPressed: {
    backgroundColor: colors.surfaceInteractive,
  },
  primaryCta: {
    minHeight: touchTargets.primaryCta,
    borderRadius: radii.control,
    backgroundColor: colors.crimsonPrimary,
    paddingHorizontal: spacing.card,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  primaryCtaPressed: {
    backgroundColor: colors.crimsonPressed,
  },
  primaryCtaText: {
    ...typography.ctaLabel,
    color: colors.inkPrimary,
  },
  statRow: {
    flexDirection: 'row',
    gap: spacing.card,
  },
  statBlock: {
    flex: 1,
    backgroundColor: colors.surfaceElevated,
    borderRadius: radii.control,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    padding: spacing.md,
    gap: spacing.xs,
  },
  metricValue: {
    ...typography.metricLarge,
    color: colors.inkPrimary,
  },
  statCaption: {
    ...typography.meta,
    color: colors.inkSecondary,
  },
  helperText: {
    ...typography.body,
    color: colors.inkSecondary,
  },
});
