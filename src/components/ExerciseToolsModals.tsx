import { type MutableRefObject, useMemo, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  Calculator,
  Check,
  Flame,
  Trash2,
  X,
} from 'lucide-react-native';
import { SegmentedBar, ui } from '@/components/Controls';
import {
  AnimatedDialogCard,
  AnimatedScrim,
  PressScale,
} from '@/components/Motion';
import { BAR_WEIGHT_PRESETS } from '@/domain/plates';
import { parseWeightInput } from '@/domain/sessions';
import type {
  ExerciseEntry,
  WarmupSetInput,
  WeightUnit,
} from '@/domain/types';
import {
  generateWarmupSets,
  type WarmupScheme,
} from '@/domain/warmups';
import {
  colors,
  radii,
  spacing,
  touchTargets,
  typography,
} from '@/theme/tokens';
import {
  triggerLightHaptic,
  triggerWarningHaptic,
} from '@/utils/haptics';

const WARMUP_SCHEMES: readonly { value: WarmupScheme; label: string }[] = [
  { value: 'standard', label: 'Standard (4)' },
  { value: 'quick', label: 'Quick (3)' },
];

export interface ExerciseActionsModalProps {
  visible: boolean;
  entry: ExerciseEntry | null;
  primaryMuscle?: string;
  isBodyweight: boolean;
  suggestedWeight: number | null;
  canMoveUp: boolean;
  canMoveDown: boolean;
  hapticsEnabled: boolean;
  onClose: () => void;
  onOpenPlateCalculator: () => void;
  onOpenWarmupGenerator: () => void;
  onOpenSwapExercise: () => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onRemoveEntry: () => void;
}

export function ExerciseActionsModal({
  visible,
  entry,
  primaryMuscle,
  isBodyweight,
  suggestedWeight,
  canMoveUp,
  canMoveDown,
  hapticsEnabled,
  onClose,
  onOpenPlateCalculator,
  onOpenWarmupGenerator,
  onOpenSwapExercise,
  onMoveUp,
  onMoveDown,
  onRemoveEntry,
}: ExerciseActionsModalProps) {
  if (!visible || !entry) return null;

  return (
    <Modal
      visible
      transparent
      statusBarTranslucent
      animationType="none"
      onRequestClose={onClose}
    >
      <View style={ui.dialogOverlayAnimated}>
        <AnimatedScrim accessibilityLabel="Close Exercise menu" onPress={onClose} />
        <AnimatedDialogCard style={[ui.dialog, styles.menuCard]}>
          <View style={styles.headerRow}>
            <View style={styles.headerCopy}>
              <Text numberOfLines={2} style={styles.dialogTitle}>
                {entry.exerciseName}
              </Text>
              {primaryMuscle ? (
                <Text numberOfLines={1} style={styles.headerSub}>
                  {primaryMuscle}
                  {isBodyweight ? ' · Bodyweight' : ` · ${entry.unit.toUpperCase()}`}
                </Text>
              ) : null}
            </View>
            <PressScale
              scaleDown={0.93}
              accessibilityRole="button"
              accessibilityLabel="Close menu"
              onPress={onClose}
              style={({ pressed }) => [
                styles.closeButton,
                pressed && styles.pressedSurface,
              ]}
            >
              <X size={20} color={colors.inkSecondary} strokeWidth={2} />
            </PressScale>
          </View>

          <ScrollView
            style={ui.dialogBody}
            contentContainerStyle={styles.menuBody}
            bounces={false}
          >
            <View style={styles.actionGroup}>
              {!isBodyweight ? (
                <>
                  <PressScale
                    scaleDown={0.98}
                    accessibilityRole="button"
                    accessibilityLabel={`Open Plate Calculator for ${entry.exerciseName}`}
                    onPress={() => {
                      triggerLightHaptic(hapticsEnabled);
                      onOpenPlateCalculator();
                    }}
                    style={({ pressed }) => [
                      styles.actionRow,
                      pressed && styles.pressedSurface,
                    ]}
                  >
                    <View style={styles.actionIconBox}>
                      <Calculator
                        size={18}
                        color={colors.inkPrimary}
                        strokeWidth={2}
                      />
                    </View>
                    <View style={styles.actionCopy}>
                      <Text style={styles.actionLabel}>Plate Calculator</Text>
                      <Text style={styles.actionMeta}>
                        {suggestedWeight
                          ? `Pre-load ${suggestedWeight} ${entry.unit} & apply to Set`
                          : 'Build barbell load & apply to Set'}
                      </Text>
                    </View>
                  </PressScale>

                  <PressScale
                    scaleDown={0.98}
                    accessibilityRole="button"
                    accessibilityLabel={`Generate Warm-up Sets for ${entry.exerciseName}`}
                    onPress={() => {
                      triggerLightHaptic(hapticsEnabled);
                      onOpenWarmupGenerator();
                    }}
                    style={({ pressed }) => [
                      styles.actionRow,
                      pressed && styles.pressedSurface,
                    ]}
                  >
                    <View style={styles.actionIconBox}>
                      <Flame
                        size={18}
                        color={colors.warmupAmber}
                        strokeWidth={2}
                      />
                    </View>
                    <View style={styles.actionCopy}>
                      <Text style={styles.actionLabel}>Generate Warm-up Sets</Text>
                      <Text style={styles.actionMeta}>
                        Ramp up to working weight using your gym plates
                      </Text>
                    </View>
                  </PressScale>
                </>
              ) : null}

              <PressScale
                scaleDown={0.98}
                accessibilityRole="button"
                accessibilityLabel={`Swap ${entry.exerciseName}`}
                onPress={() => {
                  triggerLightHaptic(hapticsEnabled);
                  onOpenSwapExercise();
                }}
                style={({ pressed }) => [
                  styles.actionRow,
                  pressed && styles.pressedSurface,
                ]}
              >
                <View style={styles.actionIconBox}>
                  <ArrowLeftRight
                    size={18}
                    color={colors.inkPrimary}
                    strokeWidth={2}
                  />
                </View>
                <View style={styles.actionCopy}>
                  <Text style={styles.actionLabel}>Swap Exercise</Text>
                  <Text style={styles.actionMeta}>
                    Replace in-place with a similar movement
                  </Text>
                </View>
              </PressScale>
            </View>

            <View style={styles.divider} />

            <View style={styles.orderRow}>
              <PressScale
                scaleDown={0.96}
                accessibilityRole="button"
                accessibilityLabel={`Move ${entry.exerciseName} up`}
                disabled={!canMoveUp}
                onPress={() => {
                  onMoveUp();
                  onClose();
                }}
                style={({ pressed }) => [
                  styles.orderButton,
                  !canMoveUp && styles.disabledControl,
                  pressed && canMoveUp && styles.pressedSurface,
                ]}
              >
                <ArrowUp size={16} color={colors.inkPrimary} strokeWidth={2} />
                <Text style={styles.orderLabel}>Move Up</Text>
              </PressScale>

              <PressScale
                scaleDown={0.96}
                accessibilityRole="button"
                accessibilityLabel={`Move ${entry.exerciseName} down`}
                disabled={!canMoveDown}
                onPress={() => {
                  onMoveDown();
                  onClose();
                }}
                style={({ pressed }) => [
                  styles.orderButton,
                  !canMoveDown && styles.disabledControl,
                  pressed && canMoveDown && styles.pressedSurface,
                ]}
              >
                <ArrowDown size={16} color={colors.inkPrimary} strokeWidth={2} />
                <Text style={styles.orderLabel}>Move Down</Text>
              </PressScale>
            </View>

            <PressScale
              scaleDown={0.98}
              accessibilityRole="button"
              accessibilityLabel={`Remove ${entry.exerciseName} from Session`}
              onPress={() => {
                onRemoveEntry();
                onClose();
              }}
              style={({ pressed }) => [
                styles.removeRow,
                pressed && styles.pressedSurface,
              ]}
            >
              <Trash2 size={17} color={colors.danger} strokeWidth={2} />
              <Text style={styles.removeLabel}>Remove Exercise</Text>
            </PressScale>
          </ScrollView>
        </AnimatedDialogCard>
      </View>
    </Modal>
  );
}

export interface WarmupGeneratorModalProps {
  visible: boolean;
  entry: ExerciseEntry | null;
  initialWorkingWeight: number | null;
  initialBarWeight: number;
  availablePlates: readonly number[];
  hapticsEnabled: boolean;
  onClose: () => void;
  onInsert: (
    warmups: readonly WarmupSetInput[],
    replaceExistingWarmups: boolean
  ) => Promise<void>;
}

export function WarmupGeneratorModal({
  visible,
  entry,
  initialWorkingWeight,
  initialBarWeight,
  availablePlates,
  hapticsEnabled,
  onClose,
  onInsert,
}: WarmupGeneratorModalProps) {
  const savingRef = useRef(false);

  if (!visible || !entry) return null;

  return (
    <Modal
      visible
      transparent
      statusBarTranslucent
      animationType="none"
      onRequestClose={() => {
        if (!savingRef.current) onClose();
      }}
    >
      <WarmupGeneratorContent
        key={`${entry.id}:${initialWorkingWeight ?? ''}:${initialBarWeight}`}
        entry={entry}
        initialWorkingWeight={initialWorkingWeight}
        initialBarWeight={initialBarWeight}
        availablePlates={availablePlates}
        hapticsEnabled={hapticsEnabled}
        savingRef={savingRef}
        onClose={onClose}
        onInsert={onInsert}
      />
    </Modal>
  );
}

type WarmupGeneratorContentProps = Omit<WarmupGeneratorModalProps, 'visible'> & {
  entry: ExerciseEntry;
  savingRef: MutableRefObject<boolean>;
};

function WarmupGeneratorContent({
  entry,
  initialWorkingWeight,
  initialBarWeight,
  availablePlates,
  hapticsEnabled,
  savingRef,
  onClose,
  onInsert,
}: WarmupGeneratorContentProps) {
  const unit: WeightUnit = entry.unit;
  const barPresets = BAR_WEIGHT_PRESETS[unit];
  const existingUncompletedWarmups = useMemo(
    () =>
      entry.sets.filter((set) => set.category === 'warmup' && !set.completed)
        .length,
    [entry.sets]
  );

  const [weightText, setWeightText] = useState(
    initialWorkingWeight !== null ? String(initialWorkingWeight) : ''
  );
  const [scheme, setScheme] = useState<WarmupScheme>('standard');
  const [barWeight, setBarWeight] = useState<number>(() =>
    barPresets.includes(initialBarWeight) ? initialBarWeight : barPresets[0]
  );
  const [replaceExisting, setReplaceExisting] = useState(
    existingUncompletedWarmups > 0
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const parsedWeight = parseWeightInput(weightText);
  const workingWeight =
    parsedWeight.kind === 'valid' ? parsedWeight.value : 0;

  const previewSteps = useMemo(
    () =>
      generateWarmupSets({
        workingWeight,
        unit,
        barWeight,
        availablePlates,
        scheme,
      }),
    [availablePlates, barWeight, scheme, unit, workingWeight]
  );

  const hintMessage = useMemo(() => {
    if (parsedWeight.kind === 'invalid') {
      return 'Enter a valid working weight.';
    }
    if (workingWeight <= 0) {
      return 'Enter your target working weight to preview warm-up sets.';
    }
    if (barWeight > 0 && workingWeight <= barWeight) {
      return `Working weight is at or below the ${barWeight} ${unit} bar — choose No bar for dumbbells or machines.`;
    }
    if (previewSteps.length === 0) {
      return 'No lighter warm-up increments available with the current settings.';
    }
    return null;
  }, [barWeight, parsedWeight.kind, previewSteps.length, unit, workingWeight]);

  async function handleConfirm() {
    if (savingRef.current || previewSteps.length === 0) return;
    savingRef.current = true;
    setSaving(true);
    setError(null);
    try {
      await onInsert(
        previewSteps.map(({ weight, reps }) => ({ weight, reps })),
        existingUncompletedWarmups > 0 && replaceExisting
      );
    } catch (err) {
      triggerWarningHaptic(hapticsEnabled);
      setError(
        err instanceof Error ? err.message : 'Unable to insert Warm-up Sets.'
      );
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  return (
    <KeyboardAvoidingView
      style={ui.dialogOverlayAnimated}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <AnimatedScrim
        accessibilityLabel="Close Warm-up Generator"
        disabled={saving}
        onPress={onClose}
      />
      <AnimatedDialogCard style={[ui.dialog, styles.warmupCard]}>
        <View style={styles.headerRow}>
          <View style={styles.headerCopy}>
            <Text style={styles.dialogTitle}>WARM-UP SETS</Text>
            <Text numberOfLines={1} style={styles.headerSub}>
              {entry.exerciseName}
            </Text>
          </View>
          <PressScale
            scaleDown={0.93}
            accessibilityRole="button"
            accessibilityLabel="Close Warm-up Generator"
            disabled={saving}
            onPress={onClose}
            style={({ pressed }) => [
              styles.closeButton,
              pressed && styles.pressedSurface,
            ]}
          >
            <X size={20} color={colors.inkSecondary} strokeWidth={2} />
          </PressScale>
        </View>

        <ScrollView
          style={ui.dialogBody}
          contentContainerStyle={styles.warmupBody}
          keyboardShouldPersistTaps="handled"
          bounces={false}
        >
          <View style={styles.fieldGroup}>
            <Text style={styles.fieldLabel}>
              TARGET WORKING WEIGHT ({unit.toUpperCase()})
            </Text>
            <TextInput
              value={weightText}
              onChangeText={(next) => {
                setWeightText(next);
                setError(null);
              }}
              keyboardType="decimal-pad"
              inputMode="decimal"
              placeholder={unit === 'kg' ? '100' : '225'}
              placeholderTextColor={colors.inkMuted}
              selectTextOnFocus
              accessibilityLabel={`Target working weight in ${unit}`}
              style={styles.weightInput}
            />
          </View>

          <SegmentedBar
            compact
            value={scheme}
            onChange={(next) => {
              setScheme(next);
            }}
            options={WARMUP_SCHEMES}
          />

          <View style={styles.fieldGroup}>
            <Text style={styles.fieldLabel}>BAR / EQUIPMENT ROUNDING</Text>
            <View style={styles.presetRow}>
              {barPresets.map((preset) => {
                const selected = barWeight === preset;
                return (
                  <Pressable
                    key={preset}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    accessibilityLabel={
                      preset === 0
                        ? 'No bar (dumbbells or machines)'
                        : `${preset} ${unit} bar`
                    }
                    onPress={() => {
                      triggerLightHaptic(hapticsEnabled);
                      setBarWeight(preset);
                    }}
                    style={({ pressed }) => [
                      styles.presetChip,
                      selected && styles.presetChipSelected,
                      pressed && !selected && styles.pressedSurface,
                    ]}
                  >
                    <Text
                      style={[
                        styles.presetChipText,
                        selected && styles.presetChipTextSelected,
                      ]}
                    >
                      {preset === 0 ? 'No bar' : `${preset} ${unit}`}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={styles.previewBox}>
            {previewSteps.length > 0 ? (
              previewSteps.map((step, index) => (
                <View
                  key={`${step.weight}-${index}`}
                  style={[
                    styles.previewRow,
                    index > 0 && styles.previewRowBorder,
                  ]}
                >
                  <View style={styles.warmupBadge}>
                    <Text style={styles.warmupBadgeText}>W</Text>
                  </View>
                  <Text style={styles.previewLoad}>
                    {step.weight} {unit} × {step.reps}
                  </Text>
                  <Text style={styles.previewPct}>{step.label}</Text>
                </View>
              ))
            ) : (
              <Text style={styles.hintText}>{hintMessage}</Text>
            )}
          </View>

          {existingUncompletedWarmups > 0 ? (
            <Pressable
              accessibilityRole="checkbox"
              accessibilityState={{ checked: replaceExisting }}
              onPress={() => {
                triggerLightHaptic(hapticsEnabled);
                setReplaceExisting((prev) => !prev);
              }}
              style={({ pressed }) => [
                styles.replaceToggle,
                pressed && styles.pressedSurface,
              ]}
            >
              <View
                style={[
                  styles.checkbox,
                  replaceExisting && styles.checkboxChecked,
                ]}
              >
                {replaceExisting ? (
                  <Check
                    size={13}
                    color={colors.obsidianGround}
                    strokeWidth={3}
                  />
                ) : null}
              </View>
              <Text style={styles.replaceToggleText}>
                Replace {existingUncompletedWarmups} existing uncompleted
                warm-up {existingUncompletedWarmups === 1 ? 'Set' : 'Sets'}
              </Text>
            </Pressable>
          ) : null}

          {error ? (
            <Text accessibilityRole="alert" style={ui.error}>
              {error}
            </Text>
          ) : null}
        </ScrollView>

        <PressScale
          scaleDown={0.97}
          accessibilityRole="button"
          accessibilityLabel={
            previewSteps.length > 0
              ? `Insert ${previewSteps.length} warm-up Sets`
              : 'Insert warm-up Sets'
          }
          disabled={saving || previewSteps.length === 0}
          onPress={() => void handleConfirm()}
          style={({ pressed }) => [
            styles.primaryCta,
            (saving || previewSteps.length === 0) && styles.disabledControl,
            pressed && !saving && previewSteps.length > 0 && styles.primaryCtaPressed,
          ]}
        >
          <Text style={styles.primaryCtaText}>
            {saving
              ? 'ADDING...'
              : existingUncompletedWarmups > 0 && replaceExisting
                ? `REPLACE WITH ${previewSteps.length} WARM-UP ${previewSteps.length === 1 ? 'SET' : 'SETS'}`
                : `INSERT ${previewSteps.length} WARM-UP ${previewSteps.length === 1 ? 'SET' : 'SETS'}`}
          </Text>
        </PressScale>
      </AnimatedDialogCard>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  menuCard: {
    backgroundColor: colors.surfaceCard,
    gap: spacing.md,
  },
  menuBody: {
    gap: spacing.md,
  },
  warmupCard: {
    backgroundColor: colors.surfaceCard,
    maxWidth: 420,
    gap: spacing.md,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  headerCopy: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  dialogTitle: {
    ...typography.screenTitle,
    color: colors.inkPrimary,
  },
  headerSub: {
    ...typography.meta,
    color: colors.inkSecondary,
  },
  closeButton: {
    width: touchTargets.minimum,
    height: touchTargets.minimum,
    borderRadius: radii.control,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionGroup: {
    gap: spacing.sm,
  },
  actionRow: {
    minHeight: touchTargets.primaryCta,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    borderRadius: radii.control,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  actionIconBox: {
    width: 34,
    height: 34,
    borderRadius: radii.input,
    backgroundColor: colors.surfaceRecessed,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionCopy: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  actionLabel: {
    ...typography.bodyStrong,
    color: colors.inkPrimary,
  },
  actionMeta: {
    ...typography.meta,
    color: colors.inkSecondary,
  },
  divider: {
    height: 1,
    backgroundColor: colors.borderSubtle,
  },
  orderRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  orderButton: {
    flex: 1,
    minHeight: touchTargets.minimum,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    borderRadius: radii.control,
    paddingHorizontal: spacing.sm,
  },
  orderLabel: {
    ...typography.bodyStrong,
    fontSize: 13,
    color: colors.inkPrimary,
  },
  removeRow: {
    minHeight: touchTargets.minimum,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    borderRadius: radii.control,
    paddingHorizontal: spacing.md,
  },
  removeLabel: {
    ...typography.bodyStrong,
    color: colors.danger,
  },
  warmupBody: {
    gap: spacing.md,
  },
  fieldGroup: {
    gap: spacing.xs,
  },
  fieldLabel: {
    ...typography.micro,
    color: colors.inkSecondary,
  },
  weightInput: {
    ...typography.metricLarge,
    fontSize: 24,
    lineHeight: 28,
    color: colors.inkPrimary,
    backgroundColor: colors.surfaceRecessed,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radii.input,
    minHeight: 48,
    paddingHorizontal: spacing.md,
  },
  presetRow: {
    flexDirection: 'row',
    gap: spacing.xs,
  },
  presetChip: {
    flex: 1,
    minHeight: touchTargets.minimum,
    borderRadius: radii.input,
    backgroundColor: colors.surfaceRecessed,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xs,
  },
  presetChipSelected: {
    backgroundColor: colors.inkPrimary,
    borderColor: colors.inkPrimary,
  },
  presetChipText: {
    ...typography.micro,
    color: colors.inkSecondary,
    fontVariant: ['tabular-nums'],
  },
  presetChipTextSelected: {
    color: colors.obsidianGround,
  },
  previewBox: {
    backgroundColor: colors.surfaceRecessed,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    borderRadius: radii.control,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  previewRow: {
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  previewRowBorder: {
    borderTopWidth: 1,
    borderTopColor: colors.borderSubtle,
  },
  warmupBadge: {
    width: 24,
    height: 24,
    borderRadius: radii.badge,
    backgroundColor: colors.warmupAmber,
    alignItems: 'center',
    justifyContent: 'center',
  },
  warmupBadgeText: {
    ...typography.micro,
    color: colors.obsidianGround,
  },
  previewLoad: {
    flex: 1,
    ...typography.bodyStrong,
    color: colors.inkPrimary,
    fontVariant: ['tabular-nums'],
  },
  previewPct: {
    ...typography.meta,
    color: colors.inkSecondary,
    fontVariant: ['tabular-nums'],
  },
  hintText: {
    ...typography.meta,
    color: colors.inkSecondary,
    paddingVertical: spacing.sm,
  },
  replaceToggle: {
    minHeight: touchTargets.minimum,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.sm,
    borderRadius: radii.input,
    backgroundColor: colors.surfaceRecessed,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
  },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: radii.badge,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxChecked: {
    backgroundColor: colors.inkPrimary,
    borderColor: colors.inkPrimary,
  },
  replaceToggleText: {
    flex: 1,
    ...typography.meta,
    color: colors.inkPrimary,
  },
  primaryCta: {
    minHeight: touchTargets.primaryCta,
    borderRadius: radii.control,
    backgroundColor: colors.crimsonPrimary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.card,
  },
  primaryCtaPressed: {
    backgroundColor: colors.crimsonPressed,
  },
  primaryCtaText: {
    ...typography.ctaLabel,
    color: colors.obsidianGround,
  },
  pressedSurface: {
    backgroundColor: colors.surfaceInteractive,
  },
  disabledControl: {
    opacity: 0.42,
  },
});
