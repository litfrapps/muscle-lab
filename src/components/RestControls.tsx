import { useEffect, useRef, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { Minus, Play, Plus, Timer, X } from 'lucide-react-native';
import {
  AnimatedDialogCard,
  AnimatedScrim,
  PressScale,
} from '@/components/Motion';
import { useActiveSession } from '@/data/ActiveSessionProvider';
import { useRemaining } from '@/data/useRest';
import { formatElapsedDuration } from '@/domain/sessions';
import type { ExerciseEntry } from '@/domain/types';
import { MOTION_EASING } from '@/theme/motion';
import { triggerLightHaptic, triggerSelectionHaptic } from '@/utils/haptics';
import {
  colors,
  radii,
  spacing,
  touchTargets,
  typography,
} from '@/theme/tokens';
import { ui } from './Controls';

const REST_PRESETS = [45, 60, 90, 120, 150, 180, 240] as const;
const MIN_REST_SECONDS = 15;
const MAX_REST_SECONDS = 3600;

export function RestProgressBar({ entryId }: { entryId: string }) {
  const { rest } = useActiveSession();
  const timer = rest.timer?.entryId === entryId ? rest.timer : null;
  const left = useRemaining(timer);
  const reduced = useReducedMotion();
  const fraction = useSharedValue(1);
  const prevTimerRef = useRef<typeof timer>(null);

  useEffect(() => {
    if (!timer) {
      prevTimerRef.current = null;
      return;
    }
    const target = Math.min(1, Math.max(0, left / timer.seconds));
    if (reduced || prevTimerRef.current !== timer) {
      prevTimerRef.current = timer;
      fraction.set(target);
      return;
    }
    fraction.set(
      withTiming(target, {
        duration: 450,
        easing: Easing.linear,
      })
    );
  }, [timer, left, reduced, fraction]);

  const fillStyle = useAnimatedStyle(() => ({
    transform: [{ scaleX: fraction.get() }],
  }));

  if (!timer) return null;

  return (
    <View style={styles.progressTrack}>
      <Animated.View style={[styles.progressFill, fillStyle]} />
    </View>
  );
}

export function RestControls({ entry }: { entry: ExerciseEntry }) {
  const { rest, settings } = useActiveSession();
  const timer = rest.timer?.entryId === entry.id ? rest.timer : null;
  const seconds =
    rest.durations[entry.exerciseId] ?? settings.defaultRestSeconds;
  const left = useRemaining(timer);
  const reduced = useReducedMotion();
  const urgencyScale = useSharedValue(1);
  const isFinalFive = timer !== null && left > 0 && left <= 5;
  const [pickerOpen, setPickerOpen] = useState(false);
  const [draftSeconds, setDraftSeconds] = useState(seconds);

  useEffect(() => {
    if (!isFinalFive || reduced) {
      urgencyScale.set(1);
      return;
    }
    urgencyScale.set(
      withSequence(
        withTiming(1.06, { duration: 110, easing: MOTION_EASING.easeOut }),
        withTiming(1, { duration: 220, easing: MOTION_EASING.easeOut })
      )
    );
  }, [isFinalFive, left, reduced, urgencyScale]);

  const activePillStyle = useAnimatedStyle(() => ({
    transform: [{ scale: urgencyScale.get() }],
  }));

  function openPicker() {
    setDraftSeconds(seconds);
    setPickerOpen(true);
  }

  function startRest(targetSeconds: number) {
    const clamped = Math.min(MAX_REST_SECONDS, Math.max(1, targetSeconds));
    triggerLightHaptic(settings.hapticsEnabled);
    void rest.change({ type: 'reset', entryId: entry.id, seconds: clamped });
  }

  function stepDraft(delta: number) {
    triggerLightHaptic(settings.hapticsEnabled);
    setDraftSeconds((prev) =>
      Math.min(MAX_REST_SECONDS, Math.max(MIN_REST_SECONDS, prev + delta))
    );
  }

  return (
    <>
      {timer ? (
        <Animated.View
          style={[
            styles.accessory,
            styles.accessoryActive,
            isFinalFive && styles.accessoryUrgent,
            activePillStyle,
          ]}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Rest countdown ${formatElapsedDuration(left)}. Tap to adjust rest duration`}
            hitSlop={6}
            onPress={openPicker}
            style={({ pressed }) => [
              styles.accessorySegment,
              pressed && styles.pressed,
            ]}
          >
            <Timer color={colors.crimsonPrimary} size={13} strokeWidth={2.2} />
            <Text
              style={[
                styles.activeTimeText,
                isFinalFive && styles.urgentTimeText,
              ]}
            >
              {formatElapsedDuration(left)}
            </Text>
          </Pressable>

          <View style={styles.divider} />

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Add 15 seconds to Rest Timer"
            hitSlop={6}
            onPress={() => {
              triggerLightHaptic(settings.hapticsEnabled);
              void rest.change({ type: 'extend' });
            }}
            style={({ pressed }) => [
              styles.accessoryAction,
              pressed && styles.pressed,
            ]}
          >
            <Text style={styles.extendText}>+15s</Text>
          </Pressable>

          <View style={styles.divider} />

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Skip Rest Timer"
            hitSlop={6}
            onPress={() => {
              triggerLightHaptic(settings.hapticsEnabled);
              void rest.change({ type: 'skip' });
            }}
            style={({ pressed }) => [
              styles.accessoryIconAction,
              pressed && styles.pressed,
            ]}
          >
            <X color={colors.inkSecondary} size={13} strokeWidth={2.2} />
          </Pressable>
        </Animated.View>
      ) : (
        <View style={styles.accessory}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Rest duration ${formatElapsedDuration(seconds)}. Tap to change`}
            hitSlop={6}
            onPress={openPicker}
            style={({ pressed }) => [
              styles.accessorySegment,
              pressed && styles.pressed,
            ]}
          >
            <Timer color={colors.inkSecondary} size={13} strokeWidth={2} />
            <Text style={styles.idleTimeText}>
              {formatElapsedDuration(seconds)}
            </Text>
          </Pressable>

          <View style={styles.divider} />

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Start ${formatElapsedDuration(seconds)} rest timer`}
            hitSlop={6}
            onPress={() => startRest(seconds)}
            style={({ pressed }) => [
              styles.accessoryIconAction,
              pressed && styles.pressed,
            ]}
          >
            <Play
              color={colors.inkPrimary}
              fill={colors.inkPrimary}
              size={11}
              strokeWidth={2}
            />
          </Pressable>
        </View>
      )}

      {pickerOpen && (
        <Modal
          visible
          transparent
          statusBarTranslucent
          animationType="none"
          onRequestClose={() => setPickerOpen(false)}
        >
          <View style={ui.dialogOverlayAnimated}>
            <AnimatedScrim
              accessibilityLabel="Close rest timer picker"
              onPress={() => setPickerOpen(false)}
            />
            <AnimatedDialogCard style={ui.dialog}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>REST TIMER</Text>
                <Text style={styles.modalSubtitle} numberOfLines={1}>
                  {entry.exerciseName}
                </Text>
              </View>

              <View style={styles.stepperRow}>
                <PressScale
                  scaleDown={0.95}
                  accessibilityRole="button"
                  accessibilityLabel="Decrease rest by 15 seconds"
                  disabled={draftSeconds <= MIN_REST_SECONDS}
                  onPress={() => stepDraft(-15)}
                  style={({ pressed }) => [
                    styles.stepButton,
                    draftSeconds <= MIN_REST_SECONDS && styles.disabled,
                    pressed && draftSeconds > MIN_REST_SECONDS && styles.pressed,
                  ]}
                >
                  <Minus color={colors.inkPrimary} size={16} strokeWidth={2.2} />
                  <Text style={styles.stepButtonText}>15s</Text>
                </PressScale>

                <Text style={styles.readout}>
                  {formatElapsedDuration(draftSeconds)}
                </Text>

                <PressScale
                  scaleDown={0.95}
                  accessibilityRole="button"
                  accessibilityLabel="Increase rest by 15 seconds"
                  disabled={draftSeconds >= MAX_REST_SECONDS}
                  onPress={() => stepDraft(15)}
                  style={({ pressed }) => [
                    styles.stepButton,
                    draftSeconds >= MAX_REST_SECONDS && styles.disabled,
                    pressed && draftSeconds < MAX_REST_SECONDS && styles.pressed,
                  ]}
                >
                  <Plus color={colors.inkPrimary} size={16} strokeWidth={2.2} />
                  <Text style={styles.stepButtonText}>15s</Text>
                </PressScale>
              </View>

              <View style={styles.presetGrid}>
                {REST_PRESETS.map((preset) => {
                  const selected = draftSeconds === preset;
                  return (
                    <PressScale
                      key={preset}
                      scaleDown={0.95}
                      accessibilityRole="button"
                      accessibilityState={{ selected }}
                      onPress={() => {
                        triggerSelectionHaptic(settings.hapticsEnabled);
                        setDraftSeconds(preset);
                      }}
                      style={({ pressed }) => [
                        styles.presetChip,
                        selected && ui.selectedChip,
                        pressed && !selected && styles.pressed,
                      ]}
                    >
                      <Text
                        style={[
                          styles.presetChipText,
                          selected && ui.selectedChipText,
                        ]}
                      >
                        {formatElapsedDuration(preset)}
                      </Text>
                    </PressScale>
                  );
                })}
              </View>

              <View style={ui.confirmationActions}>
                <PressScale
                  accessibilityRole="button"
                  onPress={() => setPickerOpen(false)}
                  style={({ pressed }) => [
                    ui.confirmationButton,
                    ui.cancel,
                    pressed && ui.cancelPressed,
                  ]}
                >
                  <Text style={ui.label}>Cancel</Text>
                </PressScale>
                <PressScale
                  accessibilityRole="button"
                  onPress={() => {
                    setPickerOpen(false);
                    startRest(draftSeconds);
                  }}
                  style={({ pressed }) => [
                    ui.confirmationButton,
                    styles.startRestButton,
                    pressed && styles.startRestButtonPressed,
                  ]}
                >
                  <Text style={styles.startRestButtonText}>
                    {timer ? 'Reset Rest' : 'Start Rest'}
                  </Text>
                </PressScale>
              </View>
            </AnimatedDialogCard>
          </View>
        </Modal>
      )}
    </>
  );
}

const ACCESSORY_HEIGHT = 32;

const styles = StyleSheet.create({
  progressTrack: {
    height: 3,
    backgroundColor: colors.surfaceInteractive,
    overflow: 'hidden',
    borderRadius: radii.bar,
  },
  progressFill: {
    height: 3,
    backgroundColor: colors.crimsonPrimary,
    transformOrigin: 'left',
  },
  accessory: {
    flexDirection: 'row',
    alignItems: 'center',
    height: ACCESSORY_HEIGHT,
    borderRadius: radii.input,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    overflow: 'hidden',
  },
  accessoryActive: {
    borderColor: colors.borderStrong,
  },
  accessoryUrgent: {
    borderColor: colors.crimsonPrimary,
  },
  accessorySegment: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: '100%',
    paddingHorizontal: spacing.sm,
  },
  accessoryAction: {
    height: '100%',
    paddingHorizontal: spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  accessoryIconAction: {
    width: 30,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  divider: {
    width: 1,
    height: 16,
    backgroundColor: colors.borderSubtle,
  },
  idleTimeText: {
    ...typography.micro,
    color: colors.inkSecondary,
    fontVariant: ['tabular-nums'],
  },
  activeTimeText: {
    ...typography.micro,
    color: colors.inkPrimary,
    fontVariant: ['tabular-nums'],
  },
  urgentTimeText: {
    color: colors.crimsonPrimary,
  },
  extendText: {
    ...typography.micro,
    color: colors.inkPrimary,
    fontVariant: ['tabular-nums'],
  },
  pressed: {
    backgroundColor: colors.surfaceInteractive,
  },
  disabled: {
    opacity: 0.35,
  },
  modalHeader: {
    gap: 2,
  },
  modalTitle: {
    ...typography.sectionHeader,
    color: colors.inkSecondary,
  },
  modalSubtitle: {
    ...typography.bodyStrong,
    color: colors.inkPrimary,
  },
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingVertical: spacing.xs,
  },
  stepButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    minHeight: touchTargets.minimum,
    paddingHorizontal: spacing.md,
    borderRadius: radii.control,
    backgroundColor: colors.surfaceCard,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  stepButtonText: {
    ...typography.bodyStrong,
    color: colors.inkPrimary,
    fontVariant: ['tabular-nums'],
  },
  readout: {
    ...typography.displayHero,
    color: colors.inkPrimary,
    textAlign: 'center',
  },
  presetGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  presetChip: {
    minHeight: 36,
    paddingHorizontal: spacing.md,
    borderRadius: radii.input,
    backgroundColor: colors.surfaceCard,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  presetChipText: {
    ...typography.meta,
    color: colors.inkPrimary,
    fontVariant: ['tabular-nums'],
  },
  startRestButton: {
    backgroundColor: colors.crimsonPrimary,
  },
  startRestButtonPressed: {
    backgroundColor: colors.crimsonPressed,
  },
  startRestButtonText: {
    ...typography.bodyStrong,
    color: colors.obsidianGround,
    textAlign: 'center',
  },
});
