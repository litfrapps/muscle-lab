import { StyleSheet, Text } from 'react-native';
import { ScreenShell, SurfaceCard } from '@/components/ScreenShell';
import { colors, typography } from '@/theme/tokens';

export default function WorkoutScreen() {
  return (
    <ScreenShell
      title="WORKOUT"
      subtitle="Active Session, Routines, and Starter Templates"
    >
      <SurfaceCard label="Ready to Train">
        <Text style={styles.body}>
          Start an empty Active Session or launch from a saved Routine or Starter Template once the logging slice is wired in.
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
