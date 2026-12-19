import { StyleSheet, Text } from 'react-native';
import { ScreenShell, SurfaceCard } from '@/components/ScreenShell';
import { colors, typography } from '@/theme/tokens';

export default function ProgressScreen() {
  return (
    <ScreenShell
      title="PROGRESS"
      subtitle="Estimated 1RM trends, Personal Records & Session calendar"
    >
      <SurfaceCard label="Analytics">
        <Text style={styles.body}>
          Exercise progression charts, all-time Personal Records, and Completed Session history appear here once Sessions are logged.
        </Text>
      </SurfaceCard>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  body: {
    ...typography.body,
    color: colors.inkSecondary,
  },
});
