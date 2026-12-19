import { useEffect } from 'react';
import { Text, View } from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  Easing,
  useReducedMotion,
} from 'react-native-reanimated';
import { useActiveSession } from '@/data/ActiveSessionProvider';
import { useRemaining } from '@/data/useRest';
import { formatElapsedDuration } from '@/domain/sessions';
import type { ExerciseEntry } from '@/domain/types';
import { triggerLightHaptic } from '@/utils/haptics';
import { colors, spacing, radii } from '@/theme/tokens';
import { Action, ui } from './Controls';

export function RestControls({ entry }: { entry: ExerciseEntry }) {
  const { rest, settings } = useActiveSession();
  const timer = rest.timer?.entryId === entry.id ? rest.timer : null;
  const seconds =
    rest.durations[entry.exerciseId] ?? settings.defaultRestSeconds;
  const left = useRemaining(timer);
  const fraction = useSharedValue(0);
  const reduced = useReducedMotion();
  useEffect(() => {
    if (!timer || reduced) return;
    const duration = Math.max(0, timer.endTime - Date.now());
    fraction.value = duration / (timer.seconds * 1000);
    fraction.value = withTiming(0, { duration, easing: Easing.linear });
  }, [timer, reduced, fraction]);
  const progress = useAnimatedStyle(() => ({
    transform: [{ scaleX: fraction.value }],
  }));
  function adjust(value: number) {
    triggerLightHaptic(settings.hapticsEnabled);
    void rest.change({ type: 'reset', entryId: entry.id, seconds: value });
  }
  return (
    <View style={ui.stack}>
      {timer && (
        <View
          style={{
            backgroundColor: colors.surfaceInteractive,
            overflow: 'hidden',
            borderRadius: radii.bar,
          }}
        >
          <Animated.View
            style={[
              {
                height: spacing.xs,
                backgroundColor: colors.crimsonPrimary,
                transformOrigin: 'left',
              },
              reduced
                ? { transform: [{ scaleX: left / timer.seconds }] }
                : progress,
            ]}
          />
        </View>
      )}
      <View style={ui.line}>
        <Text style={[ui.label, { flexGrow: 1 }]}>
          Rest {formatElapsedDuration(timer ? left : seconds)}
        </Text>
        {timer && (
          <>
            <Action
              label="+15s"
              onPress={() => {
                triggerLightHaptic(settings.hapticsEnabled);
                void rest.change({ type: 'extend' });
              }}
            />
            <Action
              label="Skip"
              onPress={() => {
                triggerLightHaptic(settings.hapticsEnabled);
                void rest.change({ type: 'skip' });
              }}
            />
          </>
        )}
      </View>
      <View style={ui.line}>
        <Action
          label={timer ? 'Preset −15s' : '−15s'}
          hint="Reduce rest duration"
          disabled={seconds <= 15}
          onPress={() => adjust(seconds - 15)}
        />
        <Action
          label={timer ? 'Reset ' + seconds + 's' : 'Start rest'}
          onPress={() => adjust(seconds)}
        />
        <Action
          label={timer ? 'Preset +15s' : '+15s'}
          hint="Increase rest duration"
          onPress={() => adjust(seconds + 15)}
        />
      </View>
    </View>
  );
}
