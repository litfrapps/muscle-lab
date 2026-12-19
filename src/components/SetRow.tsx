import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Check, Trash2 } from 'lucide-react-native';
import {
  nextSetCategory,
  parseRepsInput,
  parseWeightInput,
} from '@/domain/sessions';
import type {
  SessionSet,
  SetCategory,
  SetUpdatePatch,
  WeightUnit,
} from '@/domain/types';
import {
  colors,
  radii,
  spacing,
  touchTargets,
  typography,
} from '@/theme/tokens';

import {
  calculateE1RM,
  qualifies,
  suspectReps,
  type PersonalRecord,
} from '@/domain/progression';
import { useActiveSession } from '@/data/ActiveSessionProvider';
import { triggerWarningHaptic } from '@/utils/haptics';
import { Action, Sheet, ui } from './Controls';

interface SetRowProps {
  set: SessionSet;
  sets: SessionSet[];
  ghost?: { weight: number; reps: number };
  record?: PersonalRecord;
  unit: WeightUnit;
  isBodyweight: boolean;
  onUpdate: (setId: string, patch: SetUpdatePatch) => Promise<void>;
  onDelete: (setId: string) => Promise<void>;
}

const CATEGORY_META: Record<
  SetCategory,
  { badge: string | null; label: string }
> = {
  working: { badge: null, label: 'Working Set' },
  warmup: { badge: 'W', label: 'Warmup Set' },
  failure: { badge: 'F', label: 'Failure Set' },
  dropset: { badge: 'D', label: 'Dropset' },
};

export function SetRow({
  set,
  sets,
  ghost,
  record,
  unit,
  isBodyweight,
  onUpdate,
  onDelete,
}: SetRowProps) {
  const [weightText, setWeightText] = useState(
    set.weight !== null ? String(set.weight) : ''
  );
  const [repsText, setRepsText] = useState(
    set.reps !== null ? String(set.reps) : ''
  );
  const [missingHighlight, setMissingHighlight] = useState(false);

  const { settings } = useActiveSession();
  const [pending, setPending] = useState<SetUpdatePatch | null>(null);
  const estimate =
    !isBodyweight && qualifies(set) ? calculateE1RM(set.weight, set.reps) : 0;

  function guardedUpdate(patch: SetUpdatePatch) {
    if (suspectReps({ ...set, ...patch }, sets)) {
      triggerWarningHaptic(settings.hapticsEnabled);
      setPending(patch);
    } else void onUpdate(set.id, patch);
  }

  function fix() {
    if (set.completed) setRepsText(String(set.reps));
    setPending(null);
  }

  function handleWeightChange(raw: string) {
    setWeightText(raw);
    setMissingHighlight(false);
    const parsed = parseWeightInput(raw);
    if (parsed.kind === 'valid') {
      void onUpdate(set.id, { weight: parsed.value });
    } else if (parsed.kind === 'empty' && !set.completed) {
      void onUpdate(set.id, { weight: null });
    }
    // Partial/invalid text like "62." stays in local state until valid without crashing or losing focus.
  }

  function handleRepsChange(raw: string) {
    setRepsText(raw);
    setMissingHighlight(false);
    const parsed = parseRepsInput(raw);
    if (parsed.kind === 'valid') {
      if (set.completed) guardedUpdate({ reps: parsed.value });
      else void onUpdate(set.id, { reps: parsed.value });
    } else if (parsed.kind === 'empty' && !set.completed) {
      void onUpdate(set.id, { reps: null });
    }
  }

  function handleCycleCategory() {
    const next = nextSetCategory(set.category);
    void onUpdate(set.id, { category: next });
  }

  function handleToggleComplete() {
    if (set.completed) {
      void onUpdate(set.id, { completed: false });
      return;
    }

    const parsedWeight = parseWeightInput(weightText);
    const parsedReps = parseRepsInput(repsText);

    const resolvedWeight =
      parsedWeight.kind === 'valid'
        ? parsedWeight.value
        : parsedWeight.kind === 'empty' && isBodyweight
          ? 0
          : null;
    const resolvedReps = parsedReps.kind === 'valid' ? parsedReps.value : null;

    if (resolvedWeight === null || resolvedReps === null) {
      setMissingHighlight(true);
      return;
    }

    if (parsedWeight.kind === 'empty' && isBodyweight) {
      setWeightText('0');
    }

    setMissingHighlight(false);
    guardedUpdate({
      weight: resolvedWeight,
      reps: resolvedReps,
      completed: true,
    });
  }

  const categoryInfo = CATEGORY_META[set.category];
  const categoryLabel = categoryInfo.badge ?? String(set.setOrder);

  return (
    <View
      style={
        record && {
          backgroundColor: colors.prGoldWell,
          borderRadius: radii.control,
        }
      }
    >
      {pending && (
        <Sheet title="Rep-Typo Guard" close={fix}>
          <Text style={ui.body}>
            {pending.reps} reps is unusually high for this Set. Keep this count?
          </Text>
          <View style={ui.line}>
            <Action label="Fix reps" onPress={fix} />
            <Action
              label="Keep reps"
              primary
              onPress={() => {
                void onUpdate(set.id, pending);
                setPending(null);
              }}
            />
          </View>
        </Sheet>
      )}
      <View
        style={[styles.row, set.completed && !record && styles.rowCompleted]}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Set ${set.setOrder} category: ${categoryInfo.label}. Tap to change`}
          onPress={handleCycleCategory}
          style={[
            styles.categoryPill,
            set.category === 'warmup' && styles.categoryWarmup,
            set.category === 'failure' && styles.categoryFailure,
            set.category === 'dropset' && styles.categoryDropset,
          ]}
        >
          <Text
            style={[
              styles.categoryText,
              set.category === 'warmup' && styles.categoryWarmupText,
              set.category === 'failure' && styles.categoryFailureText,
              set.category === 'dropset' && styles.categoryDropsetText,
            ]}
          >
            {categoryLabel}
          </Text>
        </Pressable>

        <TextInput
          value={weightText}
          onChangeText={handleWeightChange}
          keyboardType="decimal-pad"
          inputMode="decimal"
          placeholder={ghost ? String(ghost.weight) : isBodyweight ? '0' : unit}
          placeholderTextColor={colors.inkSecondary}
          accessibilityLabel={`Set ${set.setOrder} weight in ${unit}`}
          style={[
            styles.numericInput,
            missingHighlight &&
              parseWeightInput(weightText).kind !== 'valid' &&
              !isBodyweight &&
              styles.inputMissing,
          ]}
        />

        <TextInput
          value={repsText}
          onChangeText={handleRepsChange}
          keyboardType="number-pad"
          inputMode="numeric"
          placeholder={ghost ? String(ghost.reps) : 'reps'}
          placeholderTextColor={colors.inkSecondary}
          accessibilityLabel={`Set ${set.setOrder} reps`}
          style={[
            styles.numericInput,
            missingHighlight &&
              parseRepsInput(repsText).kind !== 'valid' &&
              styles.inputMissing,
          ]}
        />

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            set.completed
              ? `Uncomplete Set ${set.setOrder}`
              : `Complete Set ${set.setOrder}`
          }
          accessibilityState={{ selected: set.completed }}
          onPress={handleToggleComplete}
          style={({ pressed }) => [
            styles.checkButton,
            set.completed && styles.checkButtonCompleted,
            pressed && styles.pressedSurface,
          ]}
        >
          <Check
            color={
              record
                ? colors.prGold
                : set.completed
                  ? colors.completeGreen
                  : colors.inkSecondary
            }
            size={20}
            strokeWidth={2.6}
          />
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Delete Set ${set.setOrder}`}
          onPress={() => void onDelete(set.id)}
          style={({ pressed }) => [
            styles.deleteButton,
            pressed && styles.pressedSurface,
          ]}
        >
          <Trash2 color={colors.inkSecondary} size={16} strokeWidth={2} />
        </Pressable>
      </View>
      {!!(record || estimate) && (
        <Text
          accessibilityLiveRegion="polite"
          style={[
            ui.meta,
            { padding: spacing.xs, textAlign: 'center' },
            record && { color: colors.prGold },
          ]}
        >
          {[record, estimate ? 'E1RM ' + estimate + ' ' + unit : null]
            .filter(Boolean)
            .join(' · ')}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingVertical: spacing.xs,
    paddingHorizontal: 0,
    borderRadius: radii.control,
  },
  rowCompleted: {
    backgroundColor: colors.completeGreenWell,
  },
  categoryPill: {
    width: touchTargets.minimum,
    height: touchTargets.minimum,
    borderRadius: radii.badge,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  categoryWarmup: {
    backgroundColor: colors.surfaceRecessed,
    borderColor: colors.warmupAmber,
  },
  categoryFailure: {
    backgroundColor: colors.surfaceRecessed,
    borderColor: colors.failureOrange,
  },
  categoryDropset: {
    backgroundColor: colors.surfaceRecessed,
    borderColor: colors.dropsetViolet,
  },
  categoryText: {
    ...typography.numericInput,
    color: colors.inkPrimary,
  },
  categoryWarmupText: {
    color: colors.warmupAmber,
  },
  categoryFailureText: {
    color: colors.failureOrange,
  },
  categoryDropsetText: {
    color: colors.dropsetViolet,
  },
  numericInput: {
    flex: 1,
    minWidth: 0,
    height: touchTargets.minimum,
    borderRadius: radii.input,
    backgroundColor: colors.surfaceRecessed,
    borderWidth: 1,
    borderColor: colors.inkMuted,
    paddingHorizontal: spacing.xs,
    textAlign: 'center',
    ...typography.numericInput,
    color: colors.inkPrimary,
  },
  inputMissing: {
    borderColor: colors.crimsonPrimary,
    backgroundColor: colors.crimsonWell,
  },
  checkButton: {
    width: touchTargets.setCheck,
    height: touchTargets.setCheck,
    borderRadius: radii.control,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkButtonCompleted: {
    backgroundColor: colors.completeGreenWell,
    borderColor: colors.completeGreen,
  },
  deleteButton: {
    width: touchTargets.minimum,
    height: touchTargets.minimum,
    borderRadius: radii.control,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressedSurface: {
    backgroundColor: colors.surfaceInteractive,
  },
});
