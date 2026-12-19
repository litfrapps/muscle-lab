import { RestControls } from './RestControls';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react-native';
import type { ExerciseEntry, SetUpdatePatch, WeightUnit } from '@/domain/types';
import {
  colors,
  radii,
  spacing,
  touchTargets,
  typography,
} from '@/theme/tokens';
import { useMemo } from 'react';
import { useActiveSession } from '@/data/ActiveSessionProvider';
import {
  exerciseHistory,
  ghostValue,
  personalRecords,
  previousBest,
} from '@/domain/progression';
import { SetRow } from './SetRow';

interface ExerciseEntryCardProps {
  entry: ExerciseEntry;
  primaryMuscle?: string;
  isBodyweight: boolean;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onMoveUp: (entryId: string) => void;
  onMoveDown: (entryId: string) => void;
  onToggleUnit: (entryId: string, nextUnit: WeightUnit) => void;
  onRemoveEntry: (entryId: string) => void;
  onAddSet: (entryId: string) => void;
  onUpdateSet: (
    setId: string,
    patch: SetUpdatePatch,
    achievedPR: boolean
  ) => Promise<void>;
  onDeleteSet: (setId: string) => Promise<void>;
}

export function ExerciseEntryCard({
  entry,
  primaryMuscle,
  isBodyweight,
  canMoveUp,
  canMoveDown,
  onMoveUp,
  onMoveDown,
  onToggleUnit,
  onRemoveEntry,
  onAddSet,
  onUpdateSet,
  onDeleteSet,
}: ExerciseEntryCardProps) {
  const { completedSessions } = useActiveSession();
  const { exerciseId, unit, sets } = entry;
  const history = useMemo(
    () => exerciseHistory(completedSessions, exerciseId),
    [completedSessions, exerciseId]
  );
  const best = useMemo(() => previousBest(history, unit), [history, unit]);
  const records = personalRecords(sets, best, isBodyweight);
  function update(id: string, patch: SetUpdatePatch) {
    const changed = sets.map((set) =>
      set.id === id ? { ...set, ...patch } : set
    );
    const record = personalRecords(changed, best, isBodyweight).get(id);
    return onUpdateSet(id, patch, !!record && record !== records.get(id));
  }
  const nextUnit: WeightUnit = entry.unit === 'kg' ? 'lbs' : 'kg';

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <View style={styles.titleBlock}>
          <Text style={styles.exerciseName} numberOfLines={2}>
            {entry.exerciseName}
          </Text>
          {primaryMuscle ? (
            <Text style={styles.muscleMeta}>
              {primaryMuscle}
              {isBodyweight ? ' · Bodyweight' : ''}
            </Text>
          ) : null}
        </View>

        <View style={styles.headerControls}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Switch ${entry.exerciseName} unit to ${nextUnit}`}
            onPress={() => onToggleUnit(entry.id, nextUnit)}
            style={({ pressed }) => [
              styles.unitToggle,
              pressed && styles.pressedSurface,
            ]}
          >
            <Text style={styles.unitToggleText}>
              {entry.unit.toUpperCase()}
            </Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Move ${entry.exerciseName} up`}
            disabled={!canMoveUp}
            onPress={() => onMoveUp(entry.id)}
            style={({ pressed }) => [
              styles.iconButton,
              !canMoveUp && styles.iconButtonDisabled,
              pressed && canMoveUp && styles.pressedSurface,
            ]}
          >
            <ArrowUp color={colors.inkPrimary} size={16} strokeWidth={2} />
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Move ${entry.exerciseName} down`}
            disabled={!canMoveDown}
            onPress={() => onMoveDown(entry.id)}
            style={({ pressed }) => [
              styles.iconButton,
              !canMoveDown && styles.iconButtonDisabled,
              pressed && canMoveDown && styles.pressedSurface,
            ]}
          >
            <ArrowDown color={colors.inkPrimary} size={16} strokeWidth={2} />
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Remove ${entry.exerciseName}`}
            onPress={() => onRemoveEntry(entry.id)}
            style={({ pressed }) => [
              styles.iconButton,
              pressed && styles.pressedSurface,
            ]}
          >
            <Trash2 color={colors.danger} size={16} strokeWidth={2} />
          </Pressable>
        </View>
      </View>

      <View style={styles.columnHeader}>
        <Text style={[styles.colLabel, styles.colSet]}>SET</Text>
        <Text style={[styles.colLabel, styles.colInput]}>
          {entry.unit.toUpperCase()}
        </Text>
        <Text style={[styles.colLabel, styles.colInput]}>REPS</Text>
        <Text style={[styles.colLabel, styles.colCheck]}>DONE</Text>
        <View style={styles.colDeleteSpacer} />
      </View>

      <View style={styles.setList}>
        {entry.sets.map((set, index) => (
          <SetRow
            key={set.id}
            set={set}
            unit={entry.unit}
            isBodyweight={isBodyweight}
            sets={sets}
            ghost={
              !set.completed ? ghostValue(history[0], index, unit) : undefined
            }
            record={records.get(set.id)}
            onUpdate={update}
            onDelete={onDeleteSet}
          />
        ))}
      </View>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Add Set to ${entry.exerciseName}`}
        onPress={() => onAddSet(entry.id)}
        style={({ pressed }) => [
          styles.addSetButton,
          pressed && styles.pressedSurface,
        ]}
      >
        <Plus color={colors.inkPrimary} size={16} strokeWidth={2.4} />
        <Text style={styles.addSetText}>ADD SET</Text>
      </Pressable>
      <RestControls entry={entry} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surfaceCard,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    borderRadius: radii.card,
    padding: spacing.md,
    gap: spacing.md,
  },
  header: {
    gap: spacing.sm,
  },
  titleBlock: {
    gap: 2,
  },
  exerciseName: {
    ...typography.screenTitle,
    color: colors.inkPrimary,
  },
  muscleMeta: {
    ...typography.meta,
    color: colors.inkSecondary,
  },
  headerControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  unitToggle: {
    minWidth: 52,
    height: touchTargets.minimum,
    paddingHorizontal: spacing.md,
    borderRadius: radii.control,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unitToggleText: {
    ...typography.micro,
    color: colors.inkPrimary,
    fontVariant: ['tabular-nums'],
  },
  iconButton: {
    width: touchTargets.minimum,
    height: touchTargets.minimum,
    borderRadius: radii.control,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconButtonDisabled: {
    opacity: 0.35,
  },
  pressedSurface: {
    backgroundColor: colors.surfaceInteractive,
  },
  columnHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: 0,
  },
  colLabel: {
    ...typography.micro,
    color: colors.inkSecondary,
    textAlign: 'center',
  },
  colSet: {
    width: touchTargets.minimum,
  },
  colInput: {
    flex: 1,
    minWidth: 0,
  },
  colCheck: {
    width: touchTargets.setCheck,
  },
  colDeleteSpacer: {
    width: touchTargets.minimum,
  },
  setList: {
    gap: spacing.xs,
  },
  addSetButton: {
    minHeight: touchTargets.minimum,
    borderRadius: radii.control,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
  },
  addSetText: {
    ...typography.sectionHeader,
    color: colors.inkPrimary,
  },
});
