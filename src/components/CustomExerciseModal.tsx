import { type MutableRefObject, useEffect, useRef, useState } from 'react';
import {
  Keyboard,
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
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AlertDialog, ConfirmDialog, ui } from './Controls';
import { Trash2, X } from 'lucide-react-native';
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
  initialPrimaryMuscle?: MuscleGroup;
  submitLabel?: string;
  onClose: () => void;
  onSave: (input: CustomExerciseInput, existingId?: string) => Promise<void>;
  onArchive?: (exercise: Exercise) => Promise<void>;
}

export function CustomExerciseModal({
  visible,
  editingExercise,
  initialName = '',
  initialPrimaryMuscle,
  submitLabel,
  onClose,
  onSave,
  onArchive,
}: CustomExerciseModalProps) {
  const formBackRef = useRef<(() => boolean) | null>(null);
  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={() => {
        if (formBackRef.current?.()) return;
        onClose();
      }}
    >
      {visible ? (
        <CustomExerciseForm
          key={editingExercise?.id ?? `new:${initialName}`}
          editingExercise={editingExercise}
          initialName={initialName}
          initialPrimaryMuscle={initialPrimaryMuscle}
          submitLabel={submitLabel}
          backHandlerRef={formBackRef}
          onClose={onClose}
          onSave={onSave}
          onArchive={onArchive}
        />
      ) : null}
    </Modal>
  );
}

type CustomExerciseFormProps = Omit<CustomExerciseModalProps, 'visible'> & {
  backHandlerRef?: MutableRefObject<(() => boolean) | null>;
};

export function CustomExerciseForm({
  editingExercise,
  initialName = '',
  initialPrimaryMuscle,
  submitLabel,
  backHandlerRef,
  onClose,
  onSave,
  onArchive,
}: CustomExerciseFormProps) {
  const insets = useSafeAreaInsets();
  const webTopMargin =
    Platform.OS === 'web'
      ? Math.max(spacing.section, insets.top + spacing.sm)
      : spacing.section;
  const webBottomPadding =
    Platform.OS === 'web' ? spacing.bottomSafe + insets.bottom : spacing.bottomSafe;
  const [name, setName] = useState(editingExercise?.name ?? initialName);
  const [primaryMuscle, setPrimaryMuscle] = useState<MuscleGroup>(
    editingExercise?.primaryMuscle ?? initialPrimaryMuscle ?? 'Chest'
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
  const savingRef = useRef(false);
  const [confirmingArchive, setConfirmingArchive] = useState(false);

  useEffect(() => {
    if (!backHandlerRef) return;
    backHandlerRef.current = () => {
      if (saving) return true;
      if (confirmingArchive) {
        setErrorText(null);
        setConfirmingArchive(false);
        return true;
      }
      if (errorText !== null) {
        setErrorText(null);
        return true;
      }
      return false;
    };
    return () => {
      backHandlerRef.current = null;
    };
  }, [backHandlerRef, confirmingArchive, errorText, saving]);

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
    if (savingRef.current) return;
    if (!name.trim()) {
      Keyboard.dismiss();
      setErrorText('Enter an Exercise name before saving.');
      return;
    }
    savingRef.current = true;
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
      Keyboard.dismiss();
      setErrorText(err instanceof Error ? err.message : 'Unable to save Exercise.');
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  async function handleConfirmArchive() {
    if (savingRef.current || !editingExercise || !onArchive) return;
    savingRef.current = true;
    setSaving(true);
    setErrorText(null);
    try {
      await onArchive(editingExercise);
      onClose();
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : 'Unable to delete Exercise.');
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  return (
    <KeyboardAvoidingView
      style={styles.backdrop}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
        <View style={[styles.sheet, { marginTop: webTopMargin }]}>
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
            contentContainerStyle={[
              styles.scrollContent,
              { paddingBottom: webBottomPadding },
            ]}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>Exercise Name</Text>
              <TextInput
                value={name}
                onChangeText={(text) => {
                  setName(text);
                  setErrorText(null);
                }}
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
                        selected && ui.selectedChip,
                      ]}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          selected && ui.selectedChipText,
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
                        selected && ui.selectedChip,
                      ]}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          selected && ui.selectedChipText,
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
                      accessibilityState={{ selected }}
                      accessibilityRole="button"
                      onPress={() => {
                        setEquipment(preset);
                        if (preset === 'Bodyweight') setIsBodyweight(true);
                      }}
                      style={[
                        styles.presetChip,
                        selected && ui.selectedChip,
                      ]}
                    >
                      <Text
                        style={[
                          styles.presetChipText,
                          selected && ui.selectedChipText,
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
                editingExercise
                  ? 'Save Exercise Changes'
                  : (submitLabel ?? 'Create Custom Exercise')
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
                    : (submitLabel ?? 'CREATE EXERCISE')}
              </Text>
            </Pressable>

            {editingExercise && onArchive ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Delete Exercise"
                onPress={() => {
                  Keyboard.dismiss();
                  setErrorText(null);
                  setConfirmingArchive(true);
                }}
                style={({ pressed }) => [
                  styles.archiveTrigger,
                  pressed && styles.pressedSurface,
                ]}
              >
                <Trash2 color={colors.danger} size={18} strokeWidth={2} />
                <Text style={ui.dangerLabel}>Delete Exercise</Text>
              </Pressable>
            ) : null}
      </ScrollView>
      </View>
      <ConfirmDialog
        withinModal
        visible={confirmingArchive && Boolean(editingExercise && onArchive)}
        title={editingExercise ? `Delete “${editingExercise.name}”?` : ''}
        message="It will be removed from your Exercises list and pickers. Past Sessions, Progress charts, and Effective Volume remain intact."
        confirmLabel={saving ? 'Deleting...' : 'Delete Exercise'}
        confirmAccessibilityLabel="Confirm Delete Exercise"
        error={errorText ?? undefined}
        disabled={saving}
        onCancel={() => {
          setErrorText(null);
          setConfirmingArchive(false);
        }}
        onConfirm={() => void handleConfirmArchive()}
      />
      <AlertDialog
        withinModal
        visible={!confirmingArchive && errorText !== null}
        title="Can't Save Exercise"
        message={errorText ?? ''}
        onDismiss={() => setErrorText(null)}
      />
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
  chipText: {
    ...typography.meta,
    color: colors.inkSecondary,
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
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.card,
  },
});
