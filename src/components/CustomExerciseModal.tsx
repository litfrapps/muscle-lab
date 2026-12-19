import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Archive, X } from 'lucide-react-native';
import { MUSCLE_GROUPS } from '@/domain/exercises';
import type { CustomExerciseInput, Exercise, MuscleGroup } from '@/domain/types';
import { colors, radii, spacing, touchTargets, typography } from '@/theme/tokens';

const EQUIPMENT_PRESETS = [
  'Barbell',
  'Dumbbells',
  'Cable Machine',
  'Machine',
  'Bodyweight',
  'Kettlebell',
] as const;

interface CustomExerciseModalProps {
  visible: boolean;
  editingExercise: Exercise | null;
  initialName?: string;
  onClose: () => void;
  onSave: (input: CustomExerciseInput, existingId?: string) => Promise<void>;
  onArchive?: (exercise: Exercise) => Promise<void>;
}

export function CustomExerciseModal({
  visible,
  editingExercise,
  initialName = '',
  onClose,
  onSave,
  onArchive,
}: CustomExerciseModalProps) {
  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={onClose}
    >
      {visible ? (
        <CustomExerciseForm
          key={editingExercise?.id ?? `new:${initialName}`}
          editingExercise={editingExercise}
          initialName={initialName}
          onClose={onClose}
          onSave={onSave}
          onArchive={onArchive}
        />
      ) : null}
    </Modal>
  );
}

type CustomExerciseFormProps = Omit<CustomExerciseModalProps, 'visible'>;

function CustomExerciseForm({
  editingExercise,
  initialName = '',
  onClose,
  onSave,
  onArchive,
}: CustomExerciseFormProps) {
  const [name, setName] = useState(editingExercise?.name ?? initialName);
  const [primaryMuscle, setPrimaryMuscle] = useState<MuscleGroup>(
    editingExercise?.primaryMuscle ?? 'Chest'
  );
  const [secondaryMuscles, setSecondaryMuscles] = useState<MuscleGroup[]>(
    editingExercise?.secondaryMuscles ?? []
  );
  const [equipment, setEquipment] = useState(
    editingExercise?.equipment ?? 'Machine'
  );
  const [isBodyweight, setIsBodyweight] = useState(
    editingExercise?.isBodyweight ?? false
  );
  const [errorText, setErrorText] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmingArchive, setConfirmingArchive] = useState(false);

  function handleSelectPrimary(muscle: MuscleGroup) {
    setPrimaryMuscle(muscle);
    setSecondaryMuscles((prev) => prev.filter((item) => item !== muscle));
  }

  function handleToggleSecondary(muscle: MuscleGroup) {
    if (muscle === primaryMuscle) return;
    setSecondaryMuscles((prev) =>
      prev.includes(muscle)
        ? prev.filter((item) => item !== muscle)
        : [...prev, muscle]
    );
  }

  async function handleSubmit() {
    if (!name.trim()) {
      setErrorText('Enter an Exercise name before saving.');
      return;
    }
    setSaving(true);
    setErrorText(null);
    try {
      await onSave(
        {
          name: name.trim(),
          primaryMuscle,
          secondaryMuscles,
          equipment: equipment.trim() || (isBodyweight ? 'Bodyweight' : 'Other'),
          isBodyweight,
        },
        editingExercise?.id
      );
      onClose();
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : 'Unable to save Exercise.');
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmArchive() {
    if (!editingExercise || !onArchive) return;
    setSaving(true);
    setErrorText(null);
    try {
      await onArchive(editingExercise);
      onClose();
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : 'Unable to archive Exercise.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <KeyboardAvoidingView
      style={styles.backdrop}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
        <View style={styles.sheet}>
          <View style={styles.sheetHeader}>
            <Text style={styles.sheetTitle}>
              {editingExercise ? 'EDIT CUSTOM EXERCISE' : 'NEW CUSTOM EXERCISE'}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close Custom Exercise Form"
              onPress={onClose}
              style={({ pressed }) => [
                styles.closeButton,
                pressed && styles.pressedSurface,
              ]}
            >
              <X color={colors.inkPrimary} size={20} strokeWidth={2} />
            </Pressable>
          </View>

          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {errorText ? (
              <View style={styles.errorBanner}>
                <Text style={styles.errorText}>{errorText}</Text>
              </View>
            ) : null}

            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>Exercise Name</Text>
              <TextInput
                value={name}
                onChangeText={setName}
                placeholder="e.g. Pendulum Squat Machine"
                placeholderTextColor={colors.inkSecondary}
                style={styles.textInput}
                autoFocus={!editingExercise}
                returnKeyType="done"
                accessibilityLabel="Exercise Name"
              />
            </View>

            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>Primary Muscle (1.0 set credit)</Text>
              <View style={styles.chipWrap}>
                {MUSCLE_GROUPS.map((muscle) => {
                  const selected = primaryMuscle === muscle;
                  return (
                    <Pressable
                      key={muscle}
                      accessibilityRole="button"
                      accessibilityState={{ selected }}
                      onPress={() => handleSelectPrimary(muscle)}
                      style={[
                        styles.chip,
                        selected && styles.chipSelectedPrimary,
                      ]}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          selected && styles.chipTextSelected,
                        ]}
                      >
                        {muscle}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>
                Secondary Muscles (optional, 0.5 set credit)
              </Text>
              <View style={styles.chipWrap}>
                {MUSCLE_GROUPS.filter((m) => m !== primaryMuscle).map((muscle) => {
                  const selected = secondaryMuscles.includes(muscle);
                  return (
                    <Pressable
                      key={muscle}
                      accessibilityRole="button"
                      accessibilityState={{ selected }}
                      onPress={() => handleToggleSecondary(muscle)}
                      style={[
                        styles.chip,
                        selected && styles.chipSelectedSecondary,
                      ]}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          selected && styles.chipTextSelected,
                        ]}
                      >
                        {muscle}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>Equipment</Text>
              <TextInput
                value={equipment}
                onChangeText={setEquipment}
                placeholder="e.g. Cable Machine, Dumbbells"
                placeholderTextColor={colors.inkSecondary}
                style={styles.textInput}
                accessibilityLabel="Equipment"
              />
              <View style={styles.chipWrap}>
                {EQUIPMENT_PRESETS.map((preset) => {
                  const selected =
                    equipment.trim().toLowerCase() === preset.toLowerCase();
                  return (
                    <Pressable
                      key={preset}
                      accessibilityRole="button"
                      onPress={() => {
                        setEquipment(preset);
                        if (preset === 'Bodyweight') setIsBodyweight(true);
                      }}
                      style={[
                        styles.presetChip,
                        selected && styles.chipSelectedSecondary,
                      ]}
                    >
                      <Text
                        style={[
                          styles.presetChipText,
                          selected && styles.chipTextSelected,
                        ]}
                      >
                        {preset}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View style={styles.switchRow}>
              <View style={styles.switchCopy}>
                <Text style={styles.switchLabel}>Bodyweight Exercise</Text>
                <Text style={styles.switchHint}>
                  Tracks Personal Records by rep count instead of added load
                </Text>
              </View>
              <Switch
                value={isBodyweight}
                onValueChange={setIsBodyweight}
                trackColor={{
                  false: colors.surfaceInteractive,
                  true: colors.crimsonPrimary,
                }}
                thumbColor={colors.inkPrimary}
                accessibilityLabel="Bodyweight Exercise"
              />
            </View>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                editingExercise ? 'Save Exercise Changes' : 'Create Custom Exercise'
              }
              disabled={saving}
              onPress={() => void handleSubmit()}
              style={({ pressed }) => [
                styles.saveButton,
                pressed && styles.saveButtonPressed,
                saving && styles.disabledButton,
              ]}
            >
              <Text style={styles.saveButtonText}>
                {saving
                  ? 'SAVING...'
                  : editingExercise
                    ? 'SAVE CHANGES'
                    : 'CREATE EXERCISE'}
              </Text>
            </Pressable>

            {editingExercise && onArchive ? (
              confirmingArchive ? (
                <View style={styles.archiveConfirmBox}>
                  <Text style={styles.archiveConfirmTitle}>
                    Archive “{editingExercise.name}”?
                  </Text>
                  <Text style={styles.archiveConfirmCopy}>
                    It will be hidden from Exercise pickers, while past Sessions, Progress charts, and Effective Volume remain intact.
                  </Text>
                  <View style={styles.archiveConfirmActions}>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => setConfirmingArchive(false)}
                      style={({ pressed }) => [
                        styles.secondaryAction,
                        pressed && styles.pressedSurface,
                      ]}
                    >
                      <Text style={styles.secondaryActionText}>Cancel</Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Confirm Archive Exercise"
                      disabled={saving}
                      onPress={() => void handleConfirmArchive()}
                      style={({ pressed }) => [
                        styles.dangerAction,
                        pressed && styles.saveButtonPressed,
                      ]}
                    >
                      <Text style={styles.dangerActionText}>Archive</Text>
                    </Pressable>
                  </View>
                </View>
              ) : (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Archive Exercise"
                  onPress={() => setConfirmingArchive(true)}
                  style={({ pressed }) => [
                    styles.archiveTrigger,
                    pressed && styles.pressedSurface,
                  ]}
                >
                  <Archive color={colors.danger} size={18} strokeWidth={2} />
                  <Text style={styles.archiveTriggerText}>Archive Exercise</Text>
                </Pressable>
              )
            ) : null}
      </ScrollView>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: colors.obsidianGround,
    justifyContent: 'flex-end',
  },
  sheet: {
    flex: 1,
    maxWidth: 720,
    width: '100%',
    alignSelf: 'center',
    backgroundColor: colors.surfaceCard,
    borderTopLeftRadius: radii.sheet,
    borderTopRightRadius: radii.sheet,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    marginTop: spacing.section,
    overflow: 'hidden',
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.card,
    paddingVertical: spacing.md,
    backgroundColor: colors.surfaceRecessed,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle,
  },
  sheetTitle: {
    ...typography.screenTitle,
    color: colors.inkPrimary,
  },
  closeButton: {
    width: touchTargets.minimum,
    height: touchTargets.minimum,
    borderRadius: radii.control,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
  },
  pressedSurface: {
    backgroundColor: colors.surfaceInteractive,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: spacing.card,
    paddingBottom: spacing.bottomSafe,
    gap: spacing.card,
  },
  errorBanner: {
    backgroundColor: colors.crimsonWell,
    borderWidth: 1,
    borderColor: colors.crimsonBorder,
    borderRadius: radii.input,
    padding: spacing.md,
  },
  errorText: {
    ...typography.body,
    color: colors.inkPrimary,
  },
  fieldGroup: {
    gap: spacing.sm,
  },
  fieldLabel: {
    ...typography.sectionHeader,
    color: colors.inkSecondary,
  },
  textInput: {
    minHeight: touchTargets.minimum,
    borderRadius: radii.input,
    backgroundColor: colors.surfaceRecessed,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    ...typography.bodyStrong,
    color: colors.inkPrimary,
    fontVariant: ['tabular-nums'],
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  chip: {
    minHeight: touchTargets.minimum,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.control,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    justifyContent: 'center',
  },
  chipSelectedPrimary: {
    backgroundColor: colors.crimsonWell,
    borderColor: colors.crimsonPrimary,
  },
  chipSelectedSecondary: {
    backgroundColor: colors.crimsonWell,
    borderColor: colors.crimsonBorder,
  },
  chipText: {
    ...typography.meta,
    color: colors.inkSecondary,
  },
  chipTextSelected: {
    color: colors.inkPrimary,
  },
  presetChip: {
    minHeight: touchTargets.minimum,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radii.badge,
    backgroundColor: colors.surfaceRecessed,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    justifyContent: 'center',
  },
  presetChipText: {
    ...typography.micro,
    color: colors.inkSecondary,
  },
  switchRow: {
    minHeight: touchTargets.primaryCta,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radii.control,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
  },
  switchCopy: {
    flex: 1,
    gap: spacing.xs,
  },
  switchLabel: {
    ...typography.bodyStrong,
    color: colors.inkPrimary,
  },
  switchHint: {
    ...typography.meta,
    color: colors.inkSecondary,
  },
  saveButton: {
    minHeight: touchTargets.primaryCta,
    borderRadius: radii.control,
    backgroundColor: colors.crimsonPrimary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.card,
  },
  saveButtonPressed: {
    borderColor: colors.inkPrimary,
    borderWidth: 1,
  },
  disabledButton: {
    opacity: 0.6,
  },
  saveButtonText: {
    ...typography.ctaLabel,
    color: colors.obsidianGround,
  },
  archiveTrigger: {
    minHeight: touchTargets.minimum,
    borderRadius: radii.control,
    borderWidth: 1,
    borderColor: colors.crimsonBorder,
    backgroundColor: colors.crimsonWell,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.card,
  },
  archiveTriggerText: {
    ...typography.bodyStrong,
    color: colors.danger,
  },
  archiveConfirmBox: {
    borderRadius: radii.control,
    borderWidth: 1,
    borderColor: colors.crimsonBorder,
    backgroundColor: colors.crimsonWell,
    padding: spacing.card,
    gap: spacing.sm,
  },
  archiveConfirmTitle: {
    ...typography.bodyStrong,
    color: colors.inkPrimary,
  },
  archiveConfirmCopy: {
    ...typography.body,
    color: colors.inkSecondary,
  },
  archiveConfirmActions: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  secondaryAction: {
    flex: 1,
    minHeight: touchTargets.minimum,
    borderRadius: radii.control,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryActionText: {
    ...typography.bodyStrong,
    color: colors.inkPrimary,
  },
  dangerAction: {
    flex: 1,
    minHeight: touchTargets.minimum,
    borderRadius: radii.control,
    backgroundColor: colors.crimsonWell,
    borderWidth: 1,
    borderColor: colors.danger,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dangerActionText: {
    ...typography.bodyStrong,
    color: colors.inkPrimary,
  },
});
