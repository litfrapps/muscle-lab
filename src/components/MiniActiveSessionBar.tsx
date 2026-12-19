import { useActiveSession } from '@/data/ActiveSessionProvider';
import { useRemaining } from '@/data/useRest';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ChevronRight } from 'lucide-react-native';
import { formatElapsedDuration, getElapsedSeconds } from '@/domain/sessions';
import type { Session } from '@/domain/types';
import {
  colors,
  radii,
  spacing,
  touchTargets,
  typography,
} from '@/theme/tokens';

interface MiniActiveSessionBarProps {
  session: Session;
  onPress: () => void;
}

export function MiniActiveSessionBar({
  session,
  onPress,
}: MiniActiveSessionBarProps) {
  const { rest } = useActiveSession();
  const left = useRemaining(rest.timer);
  const [elapsedSeconds, setElapsedSeconds] = useState(() =>
    getElapsedSeconds(session.startedAt)
  );

  useEffect(() => {
    const tick = () => setElapsedSeconds(getElapsedSeconds(session.startedAt));
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [session.startedAt]);

  const completedSets = session.entries.reduce(
    (sum, entry) => sum + entry.sets.filter((set) => set.completed).length,
    0
  );

  return (
    <View style={styles.outer}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Resume Active Session"
        onPress={onPress}
        style={({ pressed }) => [styles.bar, pressed && styles.barPressed]}
      >
        <View style={styles.left}>
          <View style={styles.liveDot} />
          <View style={styles.copy}>
            <Text style={styles.title} numberOfLines={1}>
              {rest.timer
                ? 'Rest ' + formatElapsedDuration(left)
                : 'ACTIVE SESSION'}
            </Text>
            <Text style={styles.meta} numberOfLines={1}>
              {session.entries.length}{' '}
              {session.entries.length === 1 ? 'Exercise' : 'Exercises'} ·{' '}
              {completedSets} {completedSets === 1 ? 'Set' : 'Sets'} done
            </Text>
          </View>
        </View>

        <View style={styles.right}>
          <Text style={styles.timer}>
            {formatElapsedDuration(elapsedSeconds)}
          </Text>
          <ChevronRight color={colors.inkPrimary} size={18} strokeWidth={2.2} />
        </View>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  outer: {
    backgroundColor: colors.surfaceRecessed,
    borderTopWidth: 1,
    borderTopColor: colors.crimsonBorder,
    paddingHorizontal: spacing.screen,
    paddingVertical: spacing.sm,
  },
  bar: {
    maxWidth: 720,
    width: '100%',
    alignSelf: 'center',
    minHeight: touchTargets.primaryCta,
    borderRadius: radii.control,
    backgroundColor: colors.crimsonWell,
    borderWidth: 1,
    borderColor: colors.crimsonPrimary,
    paddingHorizontal: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  barPressed: {
    backgroundColor: colors.surfaceInteractive,
  },
  left: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  liveDot: {
    width: 10,
    height: 10,
    borderRadius: radii.pill,
    backgroundColor: colors.crimsonPrimary,
  },
  copy: {
    flex: 1,
    gap: 2,
  },
  title: {
    ...typography.sectionHeader,
    fontVariant: ['tabular-nums'],
    color: colors.inkPrimary,
  },
  meta: {
    ...typography.meta,
    color: colors.inkSecondary,
    fontVariant: ['tabular-nums'],
  },
  right: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  timer: {
    ...typography.numericInput,
    color: colors.inkPrimary,
  },
});
