import { useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Platform,
  Text,
  View,
} from 'react-native';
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
  const [fraction] = useState(() => new Animated.Value(0));
  const [reduced, setReduced] = useState(false);
  const prevTimerRef = useRef<typeof timer>(null);

  useEffect(() => {
    let active = true;
    void AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (active) setReduced(enabled);
      })
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener(
      'reduceMotionChanged',
      setReduced
    );
    return () => {
      active = false;
      sub.remove();
    };
  }, []);

  useEffect(() => {
    if (!timer || reduced) {
      prevTimerRef.current = timer;
      return;
    }
    const target = Math.min(1, left / timer.seconds);
    if (prevTimerRef.current !== timer) {
      prevTimerRef.current = timer;
      fraction.setValue(target);
      return;
    }
    const anim = Animated.timing(fraction, {
      toValue: target,
      duration: 450,
      easing: Easing.linear,
      useNativeDriver: Platform.OS !== 'web',
    });
    anim.start();
    return () => {
      anim.stop();
    };
  }, [timer, left, reduced, fraction]);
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
            style={{
              height: spacing.xs,
              backgroundColor: colors.crimsonPrimary,
              transformOrigin: 'left',
              transform: [
                {
                  scaleX: reduced
                    ? Math.min(1, left / timer.seconds)
                    : fraction,
                },
              ],
            }}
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
