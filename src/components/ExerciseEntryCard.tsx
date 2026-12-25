import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { ArrowDown, ArrowUp, FileText, Plus, Trash2 } from 'lucide-react-native';
import type { ExerciseEntry, SetUpdatePatch } from '@/domain/types';
import {
  colors,
  fonts,
  radii,
  spacing,
  touchTargets,
  typography,
} from '@/theme/tokens';
import { useActiveSession } from '@/data/ActiveSessionProvider';
import {
  exerciseHistory,
  ghostValue,
  personalRecords,
  previousBest,
} from '@/domain/progression';
import { RestControls, RestProgressBar } from './RestControls';
import { SetRow } from './SetRow';

interface ExerciseEntryCardProps {
  entry: ExerciseEntry;
  primaryMuscle?: string;
  isBodyweight: boolean;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onMoveUp: (entryId: string) => void;
  onMoveDown: (entryId: string) => void;
  onRemoveEntry: (entryId: string) => void;
  onAddSet: (entryId: string) => void;
  onUpdateSet: (
    setId: string,
    patch: SetUpdatePatch,
    achievedPR: boolean
  ) => Promise<void>;
  onDeleteSet: (setId: string) => Promise<void>;
  onNoteChange: (entryId: string, note: string) => void;
  onNoteBlur: (entryId: string) => void;
}

export function ExerciseEntryCard({
  entry,
  primaryMuscle,
  isBodyweight,
  canMoveUp,
  canMoveDown,
  onMoveUp,
  onMoveDown,
  onRemoveEntry,
  onAddSet,
  onUpdateSet,
  onDeleteSet,
  onNoteChange,
  onNoteBlur,
}: ExerciseEntryCardProps) {
  const { completedSessions, settings } = useActiveSession();
  const propNote = entry.note ?? '';
  const [noteExpanded, setNoteExpanded] = useState(false);
  const [noteText, setNoteText] = useState(propNote);
  const prevPropNoteRef = useRef(propNote);
  useEffect(() => {
    if (propNote !== prevPropNoteRef.current) {
      const prevProp = prevPropNoteRef.current;
      prevPropNoteRef.current = propNote;
      setNoteText((current) => (current === prevProp ? propNote : current));
    }
  }, [propNote]);
  const hasNote = noteText.trim().length > 0;
  const { exerciseId, unit, sets } = entry;
  const history = useMemo(
    () => exerciseHistory(completedSessions, exerciseId),
    [completedSessions, exerciseId]
  );
  const best = useMemo(() => previousBest(history, unit), [history, unit]);
  const records = personalRecords(sets, best, isBodyweight);

  function handleToggleNote() {
    if (noteExpanded) {
      onNoteBlur(entry.id);
    }
    setNoteExpanded((prev) => !prev);
  }

  function handleNoteTextChange(next: string) {
    setNoteText(next);
    onNoteChange(entry.id, next);
  }

  function update(id: string, patch: SetUpdatePatch) {
    const changed = sets.map((set) =>
      set.id === id ? { ...set, ...patch } : set
    );
    const record = personalRecords(changed, best, isBodyweight).get(id);
    return onUpdateSet(id, patch, !!record && record !== records.get(id));
  }

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <View style={styles.titleBlock}>
          <Text style={styles.exerciseName} numberOfLines={2}>
            {entry.exerciseName}
          </Text>
          {primaryMuscle ? (
            <Text style={styles.muscleMeta} numberOfLines={1}>
              {primaryMuscle}
              {isBodyweight ? ' · BW' : ''}
            </Text>
          ) : null}
        </View>

        <View style={styles.headerControls}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              hasNote
                ? `Edit note for ${entry.exerciseName}`
                : `Add note for ${entry.exerciseName}`
            }
            accessibilityState={{ expanded: noteExpanded }}
            hitSlop={6}
            onPress={handleToggleNote}
            style={({ pressed }) => [
              styles.iconButton,
              pressed && styles.pressedSurface,
            ]}
          >
            <FileText
              color={
                noteExpanded || hasNote
                  ? colors.inkPrimary
                  : colors.inkSecondary
              }
              size={15}
              strokeWidth={2}
            />
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Move ${entry.exerciseName} up`}
            disabled={!canMoveUp}
            hitSlop={6}
            onPress={() => onMoveUp(entry.id)}
            style={({ pressed }) => [
              styles.iconButton,
              !canMoveUp && styles.iconButtonDisabled,
              pressed && canMoveUp && styles.pressedSurface,
            ]}
          >
            <ArrowUp color={colors.inkSecondary} size={15} strokeWidth={2} />
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Move ${entry.exerciseName} down`}
            disabled={!canMoveDown}
            hitSlop={6}
            onPress={() => onMoveDown(entry.id)}
            style={({ pressed }) => [
              styles.iconButton,
              !canMoveDown && styles.iconButtonDisabled,
              pressed && canMoveDown && styles.pressedSurface,
            ]}
          >
            <ArrowDown color={colors.inkSecondary} size={15} strokeWidth={2} />
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Remove ${entry.exerciseName}`}
            hitSlop={6}
            onPress={() => onRemoveEntry(entry.id)}
            style={({ pressed }) => [
              styles.iconButton,
              pressed && styles.pressedSurface,
            ]}
          >
            <Trash2 color={colors.danger} size={15} strokeWidth={2} />
          </Pressable>
        </View>
      </View>

      <RestProgressBar entryId={entry.id} />

      {noteExpanded ? (
        <TextInput
          value={noteText}
          onChangeText={handleNoteTextChange}
          onBlur={() => onNoteBlur(entry.id)}
          placeholder="Add note (seat pin, grip, cues)..."
          placeholderTextColor={colors.inkMuted}
          multiline
          autoFocus
          accessibilityLabel={`${entry.exerciseName} note`}
          style={styles.noteInput}
        />
      ) : hasNote ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Edit note for ${entry.exerciseName}`}
          onPress={handleToggleNote}
          style={({ pressed }) => [
            styles.notePreview,
            pressed && styles.pressedSurface,
          ]}
        >
          <Text style={styles.notePreviewText} numberOfLines={2}>
            {noteText.trim()}
          </Text>
        </Pressable>
      ) : null}

      <View style={styles.columnHeader}>
        <Text style={[styles.colLabel, styles.colSet]}>SET</Text>
        <Text style={[styles.colLabel, styles.colInput]}>
          {entry.unit.toUpperCase()}
        </Text>
        <Text style={[styles.colLabel, styles.colInput]}>REPS</Text>
        <Text style={[styles.colLabel, styles.colCheck]}>DONE</Text>
        {settings.showSetDeleteButton && <View style={styles.colDelete} />}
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

      <View style={styles.footer}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Add Set to ${entry.exerciseName}`}
          hitSlop={6}
          onPress={() => onAddSet(entry.id)}
          style={({ pressed }) => [
            styles.addSetButton,
            pressed && styles.pressedSurface,
          ]}
        >
          <Plus color={colors.inkPrimary} size={14} strokeWidth={2.4} />
          <Text style={styles.addSetText}>ADD SET</Text>
        </Pressable>

        <RestControls entry={entry} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surfaceCard,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    borderRadius: radii.control,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    gap: 6,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  titleBlock: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  exerciseName: {
    fontFamily: fonts.displaySemiBold,
    fontSize: 19,
    lineHeight: 22,
    letterSpacing: 0.3,
    color: colors.inkPrimary,
  },
  muscleMeta: {
    ...typography.meta,
    fontSize: 11,
    lineHeight: 14,
    color: colors.inkSecondary,
  },
  headerControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  iconButton: {
    width: 30,
    height: 30,
    borderRadius: radii.badge,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconButtonDisabled: {
    opacity: 0.28,
  },
  pressedSurface: {
    backgroundColor: colors.surfaceInteractive,
  },
  notePreview: {
    backgroundColor: colors.surfaceRecessed,
    borderRadius: radii.badge,
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  notePreviewText: {
    ...typography.meta,
    color: colors.inkSecondary,
  },
  noteInput: {
    minHeight: 56,
    backgroundColor: colors.surfaceRecessed,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    borderRadius: radii.input,
    paddingHorizontal: 10,
    paddingVertical: 8,
    textAlignVertical: 'top',
    ...typography.meta,
    color: colors.inkPrimary,
    fontVariant: ['tabular-nums'],
  },
  columnHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingTop: 2,
  },
  colLabel: {
    ...typography.micro,
    fontSize: 10,
    lineHeight: 13,
    color: colors.inkMuted,
    textAlign: 'center',
  },
  colSet: {
    width: 38,
  },
  colInput: {
    flex: 1,
    minWidth: 0,
  },
  colCheck: {
    width: touchTargets.setCheck,
  },
  colDelete: {
    width: 36,
  },
  setList: {
    gap: 6,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingTop: 6,
    marginTop: 2,
    borderTopWidth: 1,
    borderTopColor: colors.borderSubtle,
  },
  addSetButton: {
    height: 32,
    paddingHorizontal: 10,
    borderRadius: radii.input,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  addSetText: {
    ...typography.micro,
    color: colors.inkPrimary,
  },
});
