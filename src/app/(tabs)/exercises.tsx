import { StyleSheet, Text } from 'react-native';
import { ScreenShell, SurfaceCard } from '@/components/ScreenShell';
import { colors, typography } from '@/theme/tokens';

export default function ExercisesScreen() {
  return (
    <ScreenShell
      title="EXERCISES"
      subtitle="317 Built-in Exercises & Custom Exercises"
    >
      <SurfaceCard label="Exercise Catalog">
        <Text style={styles.body}>
          Instant fuzzy search, Muscle Group and equipment filters, favorites, and Custom Exercises will connect here next.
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
