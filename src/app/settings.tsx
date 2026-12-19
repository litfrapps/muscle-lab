import { StyleSheet, Text, View } from 'react-native';
import { ScreenShell, SurfaceCard } from '@/components/ScreenShell';
import { colors, radii, spacing, typography } from '@/theme/tokens';

const SETTING_DEFAULTS = [
  { label: 'Preferred Weight Unit', value: 'kg' },
  { label: 'Default Rest Timer', value: '120s' },
  { label: 'Audio Chimes & Haptics', value: 'Enabled' },
  { label: 'Storage Mode', value: 'Local-Only (On-Device)' },
] as const;

export default function SettingsScreen() {
  return (
    <ScreenShell
      title="SETTINGS"
      subtitle="Preferences, Native Backup & Legacy Import"
    >
      <SurfaceCard label="Defaults">
        {SETTING_DEFAULTS.map((item) => (
          <View key={item.label} style={styles.row}>
            <Text style={styles.label}>{item.label}</Text>
            <Text style={styles.value}>{item.value}</Text>
          </View>
        ))}
      </SurfaceCard>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radii.input,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
  },
  label: {
    ...typography.bodyStrong,
    color: colors.inkPrimary,
    flex: 1,
  },
  value: {
    ...typography.numericInput,
    color: colors.inkSecondary,
  },
});
