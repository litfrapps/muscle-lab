import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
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
import { SafeAreaView } from 'react-native-safe-area-context';
import { ArrowLeft, Check, SlidersHorizontal, X } from 'lucide-react-native';
import { SegmentedBar, ui } from '@/components/Controls';
import {
  AnimatedDialogCard,
  AnimatedNumber,
  AnimatedScrim,
  PressScale,
} from '@/components/Motion';
import {
  InteractivePlateCalculator,
  getPlateVisualSpec,
  type LoadedPlate,
} from '@/components/InteractivePlateCalculator';
import { useActiveSession } from '@/data/ActiveSessionProvider';
import { useRepository } from '@/data/RepositoryProvider';
import {
  BAR_WEIGHT_PRESETS,
  MAX_INTERACTIVE_PLATES_PER_SIDE,
  STANDARD_PLATES,
  calculatePlates,
  countPlatesPerSide,
  defaultBarWeight,
  expandPlateBreakdown,
  totalWeightFromStack,
  type AvailablePlates,
} from '@/domain/plates';
import { calculateE1RM, convertWeight } from '@/domain/progression';
import { parseRepsInput, parseWeightInput } from '@/domain/sessions';
import { findTargetSetForCalculator } from '@/domain/warmups';
import type { WeightUnit } from '@/domain/types';
import { colors, radii, spacing, touchTargets, typography } from '@/theme/tokens';
import {
  triggerLightHaptic,
  triggerSetCompleteHaptic,
  triggerWarningHaptic,
} from '@/utils/haptics';

type CalculatorTab = 'e1rm' | 'plates';

const CALCULATOR_TABS: readonly { value: CalculatorTab; label: string }[] = [
  { value: 'e1rm', label: 'E1RM' },
  { value: 'plates', label: 'Plates' },
];
type PlateInputMode = 'manual' | 'target';

interface PlateWorkbenchState {
  mode: PlateInputMode;
  stack: LoadedPlate[];
  targetInput: string;
  sleeveFull: boolean;
}

const INITIAL_WORKBENCH: PlateWorkbenchState = {
  mode: 'manual',
  stack: [],
  targetInput: '',
  sleeveFull: false,
};

function insertPlateSorted(
  stack: readonly LoadedPlate[],
  plate: number,
  nextId: string
): LoadedPlate[] {
  const next = [...stack];
  let insertAt = next.length;
  for (let i = 0; i < next.length; i += 1) {
    if (plate > next[i].weight) {
      insertAt = i;
      break;
    }
  }
  next.splice(insertAt, 0, { id: nextId, weight: plate });
  return next;
}

const LOAD_SPLITS = [
  { pct: 0.9, label: '90%' },
  { pct: 0.85, label: '85%' },
  { pct: 0.8, label: '80%' },
  { pct: 0.75, label: '75%' },
] as const;

function firstParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default function CalculatorsScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{
    tab?: string | string[];
    weight?: string | string[];
    entryId?: string | string[];
    barWeight?: string | string[];
  }>();
  const { repository } = useRepository();
  const {
    activeSession,
    setActiveSession,
    settings,
    hasTopBanner,
    updateLocalSettings,
  } = useActiveSession();

  const paramEntryId = firstParam(params.entryId);
  const paramWeight = firstParam(params.weight);
  const paramBarWeight = firstParam(params.barWeight);
  const paramTab = firstParam(params.tab);

  const boundEntry = useMemo(
    () =>
      paramEntryId && activeSession
        ? activeSession.entries.find((entry) => entry.id === paramEntryId) ??
        null
        : null,
    [activeSession, paramEntryId]
  );
  const targetSet = useMemo(
    () => (boundEntry ? findTargetSetForCalculator(boundEntry) : null),
    [boundEntry]
  );

  const preferredUnit = settings.preferredUnit;
  const initialUnit: WeightUnit = boundEntry?.unit ?? preferredUnit;
  const [unit, setUnit] = useState<WeightUnit>(initialUnit);
  const [previousPreferredUnit, setPreviousPreferredUnit] =
    useState<WeightUnit>(preferredUnit);

  const hapticsEnabled = settings.hapticsEnabled;
  const availablePlates = settings.availablePlates;
  const standardPlates = STANDARD_PLATES[unit];
  const enabledPlates = availablePlates[unit];
  const enabledPlateSet = useMemo(
    () => new Set(enabledPlates),
    [enabledPlates]
  );
  const hasCustomPlates = enabledPlates.length < standardPlates.length;

  const [activeTab, setActiveTab] = useState<CalculatorTab>(() =>
    paramTab === 'e1rm' ? 'e1rm' : 'plates'
  );
  const [gymPlatesOpen, setGymPlatesOpen] = useState(false);
  const [plateSaveError, setPlateSaveError] = useState<string | null>(null);
  const [applyingWeight, setApplyingWeight] = useState(false);
  const applyingRef = useRef(false);
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);
  const plateWriteIdRef = useRef(0);
  const plateIdCounterRef = useRef(1);

  const initialWeightText = useMemo(() => {
    if (!paramWeight) return '';
    const parsed = parseWeightInput(paramWeight);
    return parsed.kind === 'valid' && parsed.value > 0 ? String(parsed.value) : '';
  }, [paramWeight]);

  // E1RM calculator state
  const [calcWeight, setCalcWeight] = useState(initialWeightText);
  const [calcReps, setCalcReps] = useState('');

  // Interactive Plate calculator state
  const [barWeights, setBarWeights] = useState<Record<WeightUnit, number>>(
    () => {
      const defaults: Record<WeightUnit, number> = {
        kg: defaultBarWeight('kg'),
        lbs: defaultBarWeight('lbs'),
      };
      if (paramBarWeight !== undefined) {
        const parsedBar = Number(paramBarWeight);
        if (BAR_WEIGHT_PRESETS[initialUnit].includes(parsedBar)) {
          defaults[initialUnit] = parsedBar;
        }
      }
      return defaults;
    }
  );
  const barWeight = barWeights[unit];
  const [workbench, setWorkbench] = useState<PlateWorkbenchState>(() =>
    initialWeightText
      ? {
        mode: 'target',
        stack: [],
        targetInput: initialWeightText,
        sleeveFull: false,
      }
      : INITIAL_WORKBENCH
  );

  // Sync if global Settings preferredUnit changes while mounted.
  if (preferredUnit !== previousPreferredUnit) {
    setPreviousPreferredUnit(preferredUnit);
    setUnit(preferredUnit);
    setCalcWeight('');
    setWorkbench(INITIAL_WORKBENCH);
  }

  const makePlatesFromWeights = useCallback((weights: readonly number[]) => {
    return weights.map((weight) => ({
      id: `p-${plateIdCounterRef.current++}`,
      weight,
    }));
  }, []);

  const handleToggleUnit = useCallback(() => {
    triggerLightHaptic(hapticsEnabled);
    setUnit((prev) => (prev === 'kg' ? 'lbs' : 'kg'));
    setCalcWeight('');
    setWorkbench(INITIAL_WORKBENCH);
  }, [hapticsEnabled]);

  // E1RM math
  const parsedCalcWeight = parseWeightInput(calcWeight);
  const parsedCalcReps = parseRepsInput(calcReps);
  const calcInputInvalid =
    parsedCalcWeight.kind === 'invalid' || parsedCalcReps.kind === 'invalid';
  const estimatedOneRepMax =
    parsedCalcWeight.kind === 'valid' && parsedCalcReps.kind === 'valid'
      ? calculateE1RM(parsedCalcWeight.value, parsedCalcReps.value)
      : 0;
  const hasCalcInput = calcWeight.length > 0 || calcReps.length > 0;

  // Target-mode breakdown (derived live so bar/available-plate edits recalculate immediately)
  const parsedTarget = parseWeightInput(workbench.targetInput);
  const targetBreakdown = useMemo(() => {
    if (workbench.mode !== 'target' || parsedTarget.kind !== 'valid') {
      return null;
    }
    return calculatePlates(parsedTarget.value, barWeight, unit, enabledPlates);
  }, [barWeight, enabledPlates, parsedTarget, unit, workbench.mode]);

  const targetTotalPlates = useMemo(
    () => (targetBreakdown?.valid ? countPlatesPerSide(targetBreakdown.perSide) : 0),
    [targetBreakdown]
  );

  const effectiveStack = useMemo(() => {
    if (workbench.mode === 'target') {
      if (!targetBreakdown?.valid || targetBreakdown.belowBar) return [];
      const expanded = expandPlateBreakdown(
        targetBreakdown.perSide,
        MAX_INTERACTIVE_PLATES_PER_SIDE
      );
      return expanded.map((weight, idx) => ({
        id: `t-${targetBreakdown.achievableWeight}-${idx}-${weight}`,
        weight,
      }));
    }
    return workbench.stack;
  }, [targetBreakdown, workbench.mode, workbench.stack]);

  const plateNotice = useMemo((): { text: string; isError: boolean } | null => {
    if (plateSaveError) {
      return { text: plateSaveError, isError: true };
    }
    if (workbench.sleeveFull) {
      return {
        text: `Sleeve full (${MAX_INTERACTIVE_PLATES_PER_SIDE} plates per side max)`,
        isError: false,
      };
    }
    if (workbench.mode === 'target') {
      if (parsedTarget.kind === 'invalid') {
        return { text: 'Enter a valid target weight', isError: true };
      }
      if (targetBreakdown?.valid) {
        if (targetBreakdown.belowBar) {
          return {
            text: `Below the ${barWeight} ${unit} bar`,
            isError: false,
          };
        }
        if (targetBreakdown.remainder > 0) {
          if (enabledPlates.length === 0) {
            return {
              text: `No ${unit} plates enabled — open Gym Plates above`,
              isError: false,
            };
          }
          return {
            text: `Nearest under target: ${targetBreakdown.achievableWeight} ${unit} (${targetBreakdown.remainder} ${unit} short)`,
            isError: false,
          };
        }
      }
    }
    return null;
  }, [
    barWeight,
    enabledPlates.length,
    parsedTarget.kind,
    plateSaveError,
    targetBreakdown,
    unit,
    workbench.mode,
    workbench.sleeveFull,
  ]);

  const persistAvailablePlates = useCallback(
    async (nextPlates: AvailablePlates) => {
      const reqId = ++plateWriteIdRef.current;
      const previous = settings;
      setPlateSaveError(null);
      updateLocalSettings({ ...settings, availablePlates: nextPlates });
      try {
        const saved = await repository.updateSettings({
          availablePlates: nextPlates,
        });
        if (reqId === plateWriteIdRef.current) {
          updateLocalSettings(saved);
        }
      } catch (err) {
        if (reqId === plateWriteIdRef.current) {
          try {
            const persisted = await repository.getSettings();
            if (reqId === plateWriteIdRef.current) {
              updateLocalSettings(persisted);
            }
          } catch {
            if (reqId === plateWriteIdRef.current) {
              updateLocalSettings(previous);
            }
          }
          triggerWarningHaptic(hapticsEnabled);
          setPlateSaveError(
            err instanceof Error
              ? err.message
              : 'Unable to save available plates.'
          );
        }
      }
    },
    [hapticsEnabled, repository, settings, updateLocalSettings]
  );

  const toggleAvailablePlate = useCallback(
    (plate: number) => {
      triggerLightHaptic(hapticsEnabled);
      const disabling = enabledPlateSet.has(plate);
      const nextForUnit = disabling
        ? enabledPlates.filter((value) => value !== plate)
        : standardPlates.filter(
          (value) => value === plate || enabledPlateSet.has(value)
        );
      if (disabling) {
        setWorkbench((prev) => {
          if (prev.mode !== 'manual') return { ...prev, sleeveFull: false };
          const filtered = prev.stack.filter((item) => item.weight !== plate);
          if (filtered.length === prev.stack.length) return prev;
          const nextWeights = filtered.map((item) => item.weight);
          return {
            mode: 'manual',
            stack: filtered,
            targetInput:
              nextWeights.length > 0
                ? String(totalWeightFromStack(nextWeights, barWeight))
                : '',
            sleeveFull: false,
          };
        });
      }
      void persistAvailablePlates({
        ...availablePlates,
        [unit]: nextForUnit,
      });
    },
    [
      availablePlates,
      barWeight,
      enabledPlateSet,
      enabledPlates,
      hapticsEnabled,
      persistAvailablePlates,
      standardPlates,
      unit,
    ]
  );

  const resetAvailablePlates = useCallback(() => {
    triggerLightHaptic(hapticsEnabled);
    void persistAvailablePlates({
      ...availablePlates,
      [unit]: [...standardPlates],
    });
  }, [
    availablePlates,
    hapticsEnabled,
    persistAvailablePlates,
    standardPlates,
    unit,
  ]);

  const handleChangeTargetInput = useCallback((text: string) => {
    if (text.trim().length === 0) {
      setWorkbench(INITIAL_WORKBENCH);
    } else {
      setWorkbench((prev) => ({
        ...prev,
        mode: 'target',
        targetInput: text,
        sleeveFull: false,
      }));
    }
  }, []);

  const handleAddPlate = useCallback(
    (plate: number) => {
      let hitLimit = false;
      setWorkbench((prev) => {
        if (prev.mode === 'target') {
          if (targetTotalPlates >= MAX_INTERACTIVE_PLATES_PER_SIDE) {
            hitLimit = true;
            return { ...prev, sleeveFull: true };
          }
          const basePlates = makePlatesFromWeights(
            effectiveStack.map((item) => item.weight)
          );
          const nextStack = insertPlateSorted(
            basePlates,
            plate,
            `p-${plateIdCounterRef.current++}`
          );
          const nextWeights = nextStack.map((item) => item.weight);
          return {
            mode: 'manual',
            stack: nextStack,
            targetInput: String(totalWeightFromStack(nextWeights, barWeight)),
            sleeveFull: false,
          };
        }

        if (prev.stack.length >= MAX_INTERACTIVE_PLATES_PER_SIDE) {
          hitLimit = true;
          return { ...prev, sleeveFull: true };
        }
        const nextStack = insertPlateSorted(
          prev.stack,
          plate,
          `p-${plateIdCounterRef.current++}`
        );
        const nextWeights = nextStack.map((item) => item.weight);
        return {
          mode: 'manual',
          stack: nextStack,
          targetInput: String(totalWeightFromStack(nextWeights, barWeight)),
          sleeveFull: false,
        };
      });
      if (hitLimit) {
        triggerWarningHaptic(hapticsEnabled);
      }
    },
    [
      barWeight,
      effectiveStack,
      hapticsEnabled,
      makePlatesFromWeights,
      targetTotalPlates,
    ]
  );

  const handleRemovePlateById = useCallback(
    (id: string) => {
      setWorkbench((prev) => {
        // The preview is capped. Subtract from the full load while plates are hidden.
        if (prev.mode === 'target' && targetTotalPlates > effectiveStack.length) {
          const plate = effectiveStack.find((item) => item.id === id);
          if (
            !plate ||
            !targetBreakdown ||
            prev.targetInput !== workbench.targetInput
          ) {
            return prev;
          }
          return {
            ...prev,
            targetInput: String(
              targetBreakdown.achievableWeight - 2 * plate.weight
            ),
            sleeveFull: false,
          };
        }
        const baseStack =
          prev.mode === 'manual' ? prev.stack : effectiveStack;
        const filtered = baseStack.filter((item) => item.id !== id);
        if (filtered.length === baseStack.length) {
          return prev;
        }
        const nextWeights = filtered.map((item) => item.weight);
        return {
          mode: 'manual',
          stack: filtered,
          targetInput:
            nextWeights.length > 0
              ? String(totalWeightFromStack(nextWeights, barWeight))
              : '',
          sleeveFull: false,
        };
      });
    },
    [
      barWeight,
      effectiveStack,
      targetBreakdown,
      targetTotalPlates,
      workbench.targetInput,
    ]
  );

  const handleChangeBarWeight = useCallback(
    (preset: number) => {
      setBarWeights((prev) => ({
        ...prev,
        [unit]: preset,
      }));
      setWorkbench((prev) => {
        if (prev.mode !== 'manual') {
          return { ...prev, sleeveFull: false };
        }
        const weights = prev.stack.map((item) => item.weight);
        return {
          ...prev,
          sleeveFull: false,
          targetInput:
            weights.length > 0
              ? String(totalWeightFromStack(weights, preset))
              : prev.targetInput,
        };
      });
    },
    [unit]
  );

  const handleClearBar = useCallback(() => {
    setWorkbench(INITIAL_WORKBENCH);
  }, []);

  const currentTotalWeight = useMemo(() => {
    if (workbench.mode === 'target' && targetBreakdown?.valid) {
      return targetBreakdown.achievableWeight;
    }
    return totalWeightFromStack(
      effectiveStack.map((item) => item.weight),
      barWeight
    );
  }, [barWeight, effectiveStack, targetBreakdown, workbench.mode]);

  const applyWeightForEntry = useMemo(() => {
    if (!boundEntry) return 0;
    return unit === boundEntry.unit
      ? currentTotalWeight
      : convertWeight(currentTotalWeight, unit, boundEntry.unit);
  }, [boundEntry, currentTotalWeight, unit]);

  const canApplyToEntry =
    boundEntry !== null &&
    !applyingWeight &&
    applyWeightForEntry > 0 &&
    !(workbench.mode === 'target' && parsedTarget.kind === 'invalid');

  const handleApplyToSession = useCallback(async () => {
    if (!boundEntry || !activeSession || applyingRef.current) return;
    if (applyWeightForEntry <= 0) return;

    applyingRef.current = true;
    setApplyingWeight(true);
    setPlateSaveError(null);
    const sessionId = activeSession.id;

    try {
      if (targetSet) {
        const updated = await repository.updateSet(targetSet.id, {
          weight: applyWeightForEntry,
        });
        setActiveSession((prev) =>
          prev && prev.id === sessionId
            ? {
              ...prev,
              entries: prev.entries.map((entry) =>
                entry.id === boundEntry.id
                  ? {
                    ...entry,
                    sets: entry.sets.map((s) =>
                      s.id === updated.id ? updated : s
                    ),
                  }
                  : entry
              ),
            }
            : prev
        );
      } else {
        const added = await repository.addSet(boundEntry.id, {
          weight: applyWeightForEntry,
        });
        setActiveSession((prev) =>
          prev && prev.id === sessionId
            ? {
              ...prev,
              entries: prev.entries.map((entry) =>
                entry.id === boundEntry.id
                  ? { ...entry, sets: [...entry.sets, added] }
                  : entry
              ),
            }
            : prev
        );
      }
      triggerSetCompleteHaptic(hapticsEnabled);
      if (mountedRef.current) {
        router.back();
      }
    } catch (err) {
      triggerWarningHaptic(hapticsEnabled);
      if (mountedRef.current) {
        setPlateSaveError(
          err instanceof Error ? err.message : 'Unable to apply weight to Set.'
        );
      }
    } finally {
      applyingRef.current = false;
      if (mountedRef.current) {
        setApplyingWeight(false);
      }
    }
  }, [
    activeSession,
    applyWeightForEntry,
    boundEntry,
    hapticsEnabled,
    repository,
    router,
    setActiveSession,
    targetSet,
  ]);

  return (
    <SafeAreaView
      edges={hasTopBanner ? ['bottom'] : ['top', 'bottom']}
      style={styles.screen}
    >
      {/* Compact Header matching Thumb-Zone Bumper Dock */}
      <View style={styles.topBar}>
        <View style={styles.topLeft}>
          <PressScale
            scaleDown={0.94}
            accessibilityRole="button"
            accessibilityLabel="Go back"
            disabled={applyingWeight}
            onPress={() => router.back()}
            style={({ pressed }) => [
              styles.iconBtn,
              pressed && styles.iconBtnPressed,
              applyingWeight && styles.applyCtaDisabled,
            ]}
          >
            <ArrowLeft size={20} color={colors.inkPrimary} strokeWidth={2.2} />
          </PressScale>

          <View style={styles.segMiniWrap}>
            <SegmentedBar
              compact
              value={activeTab}
              onChange={setActiveTab}
              options={CALCULATOR_TABS}
            />
          </View>
        </View>

        <View style={styles.topRight}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Calculator unit ${unit.toUpperCase()}. Tap to switch to ${unit === 'kg' ? 'LBS' : 'KG'}.`}
            onPress={handleToggleUnit}
            style={({ pressed }) => [
              styles.unitToggle,
              pressed && styles.iconBtnPressed,
            ]}
          >
            <Text
              style={[
                styles.unitToggleText,
                unit === 'kg' && styles.unitToggleActive,
              ]}
            >
              KG
            </Text>
            <Text style={styles.unitToggleDivider}>/</Text>
            <Text
              style={[
                styles.unitToggleText,
                unit === 'lbs' && styles.unitToggleActive,
              ]}
            >
              LB
            </Text>
          </Pressable>

          {activeTab === 'plates' ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Configure available gym plates, ${enabledPlates.length} of ${standardPlates.length} enabled`}
              onPress={() => {
                triggerLightHaptic(hapticsEnabled);
                setGymPlatesOpen(true);
              }}
              style={({ pressed }) => [
                styles.gymTrigger,
                pressed && styles.iconBtnPressed,
              ]}
            >
              {hasCustomPlates ? <View style={styles.customDot} /> : null}
              <SlidersHorizontal
                size={14}
                color={colors.inkSecondary}
                strokeWidth={2.2}
              />
              <Text style={styles.gymTriggerText}>
                {enabledPlates.length}/{standardPlates.length}
              </Text>
            </Pressable>
          ) : null}
        </View>
      </View>

      {/* Main Content */}
      {activeTab === 'plates' ? (
        <View style={styles.platesBody}>
          <InteractivePlateCalculator
            unit={unit}
            hapticsEnabled={hapticsEnabled}
            enabledPlates={enabledPlates}
            barWeight={barWeight}
            stack={effectiveStack}
            totalWeightOverride={
              workbench.mode === 'target' && targetBreakdown?.valid
                ? targetBreakdown.achievableWeight
                : undefined
            }
            perSideWeightOverride={
              workbench.mode === 'target' && targetBreakdown?.valid
                ? Math.max(
                  0,
                  Math.round((targetBreakdown.achievableWeight - barWeight) * 50) / 100
                )
                : undefined
            }
            totalPlateCountOverride={
              workbench.mode === 'target' && targetBreakdown?.valid
                ? targetTotalPlates
                : undefined
            }
            targetInput={workbench.targetInput}
            notice={plateNotice?.text ?? null}
            isErrorNotice={plateNotice?.isError ?? false}
            onChangeBarWeight={handleChangeBarWeight}
            onChangeTargetInput={handleChangeTargetInput}
            onAddPlate={handleAddPlate}
            onRemovePlateById={handleRemovePlateById}
            onClear={handleClearBar}
            onOpenGymPlates={() => setGymPlatesOpen(true)}
          />
          {boundEntry ? (
            <View style={styles.applyBar}>
              <View style={styles.applyContext}>
                <Text numberOfLines={1} style={styles.applyExerciseName}>
                  {boundEntry.exerciseName}
                </Text>
                <Text numberOfLines={1} style={styles.applySetMeta}>
                  {targetSet ? `Set ${targetSet.setOrder}` : 'Add new Set'}
                </Text>
              </View>
              <PressScale
                scaleDown={0.96}
                accessibilityRole="button"
                accessibilityLabel={
                  targetSet
                    ? `Apply ${applyWeightForEntry} ${boundEntry.unit} to Set ${targetSet.setOrder}`
                    : `Add Set with ${applyWeightForEntry} ${boundEntry.unit}`
                }
                disabled={!canApplyToEntry}
                onPress={() => void handleApplyToSession()}
                style={({ pressed }) => [
                  styles.applyCta,
                  pressed && styles.applyCtaPressed,
                  !canApplyToEntry && styles.applyCtaDisabled,
                ]}
              >
                <Check
                  size={16}
                  color={colors.obsidianGround}
                  strokeWidth={2.5}
                />
                <Text style={styles.applyCtaText}>
                  {applyingWeight
                    ? 'SAVING...'
                    : `USE ${applyWeightForEntry} ${boundEntry.unit.toUpperCase()}`}
                </Text>
              </PressScale>
            </View>
          ) : null}
        </View>
      ) : (
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.flex}
        >
          <ScrollView
            contentContainerStyle={styles.e1rmContent}
            keyboardShouldPersistTaps="handled"
          >
            <View style={styles.e1rmCard}>
              <Text style={styles.sectionTitle}>ESTIMATED 1RM</Text>

              <View style={styles.calcInlineRow}>
                <View style={styles.calcField}>
                  <Text style={styles.calcFieldLabel}>
                    WEIGHT ({unit.toUpperCase()})
                  </Text>
                  <TextInput
                    value={calcWeight}
                    onChangeText={setCalcWeight}
                    keyboardType="decimal-pad"
                    inputMode="decimal"
                    placeholder="0"
                    placeholderTextColor={colors.inkMuted}
                    accessibilityLabel={`Calculator weight in ${unit}`}
                    style={styles.calcInput}
                  />
                </View>

                <Text style={styles.calcOperator} aria-hidden>
                  ×
                </Text>

                <View style={styles.calcRepsField}>
                  <Text style={styles.calcFieldLabel}>REPS</Text>
                  <TextInput
                    value={calcReps}
                    onChangeText={setCalcReps}
                    keyboardType="number-pad"
                    inputMode="numeric"
                    placeholder="0"
                    placeholderTextColor={colors.inkMuted}
                    accessibilityLabel="Calculator reps"
                    style={styles.calcInput}
                  />
                </View>

                <Text style={styles.calcOperator} aria-hidden>
                  =
                </Text>

                <View style={styles.calcOutputBox}>
                  <Text style={styles.calcFieldLabel}>EST. 1RM</Text>
                  <View style={styles.calcOutputValueRow}>
                    {estimatedOneRepMax > 0 ? (
                      <AnimatedNumber
                        value={estimatedOneRepMax}
                        duration={260}
                        format={(n) => String(Math.round(n * 10) / 10)}
                        accessibilityLiveRegion="polite"
                        numberOfLines={1}
                        adjustsFontSizeToFit
                        style={styles.calcOutputValue}
                      />
                    ) : (
                      <Text
                        accessibilityLiveRegion="polite"
                        numberOfLines={1}
                        adjustsFontSizeToFit
                        style={[
                          styles.calcOutputValue,
                          styles.calcOutputEmpty,
                        ]}
                      >
                        —
                      </Text>
                    )}
                    {estimatedOneRepMax > 0 ? (
                      <Text style={styles.calcOutputUnit}>{unit}</Text>
                    ) : null}
                  </View>
                </View>
              </View>

              {estimatedOneRepMax > 0 ? (
                <View style={[styles.loadSplitGrid, styles.hairlineTop]}>
                  {LOAD_SPLITS.map(({ pct, label }) => {
                    const load = Math.round(estimatedOneRepMax * pct * 10) / 10;
                    return (
                      <Pressable
                        key={label}
                        accessibilityRole="button"
                        accessibilityLabel={`Load ${load} ${unit} (${label}) on barbell`}
                        onPress={() => {
                          triggerLightHaptic(hapticsEnabled);
                          setWorkbench({
                            mode: 'target',
                            stack: [],
                            targetInput: String(load),
                            sleeveFull: false,
                          });
                          setActiveTab('plates');
                        }}
                        style={({ pressed }) => [
                          styles.loadSplitCell,
                          pressed && styles.loadSplitCellPressed,
                        ]}
                      >
                        <Text style={styles.loadSplitPct}>{label}</Text>
                        <Text style={styles.loadSplitWeight}>{load}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              ) : null}

              <View style={styles.calcMetaRow}>
                <Text
                  accessibilityLiveRegion="polite"
                  style={[
                    styles.calcFormula,
                    calcInputInvalid && styles.invalidHint,
                  ]}
                >
                  {calcInputInvalid
                    ? 'Enter a valid weight and whole reps (1+)'
                    : estimatedOneRepMax > 0
                      ? 'Epley · Tap any % to load the barbell'
                      : 'Epley · w × (1 + r / 30)'}
                </Text>
                {hasCalcInput ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Clear calculator inputs"
                    onPress={() => {
                      triggerLightHaptic(hapticsEnabled);
                      setCalcWeight('');
                      setCalcReps('');
                    }}
                    style={({ pressed }) => [
                      styles.clearButton,
                      pressed && ui.cancelPressed,
                    ]}
                  >
                    <Text style={styles.clearLink}>Clear</Text>
                  </Pressable>
                ) : null}
              </View>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      )}

      {/* Compact Gym Plates Drawer */}
      {gymPlatesOpen && (
        <Modal
          visible
          transparent
          statusBarTranslucent
          animationType="none"
          onRequestClose={() => setGymPlatesOpen(false)}
        >
          <View style={ui.dialogOverlayAnimated}>
            <AnimatedScrim
              accessible={false}
              onPress={() => setGymPlatesOpen(false)}
            />
            <AnimatedDialogCard style={[ui.dialog, styles.drawerCard]}>
              <View style={ui.line}>
                <View style={styles.drawerTitleGroup}>
                  <Text accessibilityRole="header" style={ui.title}>
                    GYM PLATES ({unit.toUpperCase()})
                  </Text>
                  <Text style={ui.meta}>
                    Toggle plates available at your gym
                  </Text>
                </View>
                <PressScale
                  scaleDown={0.94}
                  accessibilityRole="button"
                  accessibilityLabel="Close Gym Plates"
                  onPress={() => setGymPlatesOpen(false)}
                  style={({ pressed }) => [
                    styles.closeBtn,
                    pressed && ui.cancelPressed,
                  ]}
                >
                  <X size={20} color={colors.inkSecondary} />
                </PressScale>
              </View>

              <View style={styles.drawerGrid}>
                {standardPlates.map((plate) => {
                  const enabled = enabledPlateSet.has(plate);
                  const spec = getPlateVisualSpec(plate, unit);
                  return (
                    <Pressable
                      key={plate}
                      accessibilityRole="checkbox"
                      accessibilityLabel={`${plate} ${unit} plate`}
                      accessibilityState={{ checked: enabled }}
                      onPress={() => toggleAvailablePlate(plate)}
                      style={({ pressed }) => [
                        styles.drawerChip,
                        enabled
                          ? styles.drawerChipOn
                          : styles.drawerChipOff,
                        pressed && styles.drawerChipPressed,
                      ]}
                    >
                      <View
                        style={[
                          styles.plateSwatch,
                          {
                            backgroundColor: enabled
                              ? spec.color.bg
                              : colors.borderSubtle,
                            borderColor: enabled
                              ? spec.color.border
                              : colors.borderSubtle,
                          },
                        ]}
                      />
                      <Text
                        style={[
                          styles.drawerChipText,
                          !enabled && styles.drawerChipTextOff,
                        ]}
                      >
                        {plate} {unit}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {plateSaveError ? (
                <Text style={[styles.calcFormula, styles.invalidHint]}>
                  {plateSaveError}
                </Text>
              ) : null}

              <View style={styles.drawerFooter}>
                <Text style={ui.meta}>
                  {enabledPlates.length} of {standardPlates.length} enabled
                </Text>
                {hasCustomPlates ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Enable all standard ${unit} plates`}
                    onPress={resetAvailablePlates}
                    style={({ pressed }) => [
                      styles.resetBtn,
                      pressed && ui.cancelPressed,
                    ]}
                  >
                    <Text style={styles.clearLink}>Reset all</Text>
                  </Pressable>
                ) : null}
              </View>
            </AnimatedDialogCard>
          </View>
        </Modal>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.obsidianGround,
  },
  flex: {
    flex: 1,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.screen,
    paddingTop: spacing.xs,
    paddingBottom: spacing.sm + 2,
    gap: spacing.sm,
  },
  topLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  topRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  iconBtn: {
    width: touchTargets.minimum,
    height: touchTargets.minimum,
    borderRadius: radii.control,
    backgroundColor: colors.surfaceCard,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBtnPressed: {
    backgroundColor: colors.surfaceInteractive,
    borderColor: colors.borderStrong,
  },
  segMiniWrap: {
    width: 132,
  },
  unitToggle: {
    height: touchTargets.minimum,
    paddingHorizontal: 9,
    borderRadius: radii.control,
    backgroundColor: colors.surfaceCard,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  unitToggleText: {
    ...typography.micro,
    fontSize: 11,
    color: colors.inkMuted,
  },
  unitToggleActive: {
    color: colors.inkPrimary,
  },
  unitToggleDivider: {
    ...typography.micro,
    fontSize: 10,
    color: colors.borderStrong,
  },
  gymTrigger: {
    height: touchTargets.minimum,
    paddingHorizontal: 9,
    borderRadius: radii.control,
    backgroundColor: colors.surfaceCard,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  customDot: {
    width: 6,
    height: 6,
    borderRadius: radii.pill,
    backgroundColor: colors.crimsonPrimary,
  },
  gymTriggerText: {
    ...typography.micro,
    fontSize: 12,
    color: colors.inkPrimary,
    fontVariant: ['tabular-nums'],
  },
  platesBody: {
    flex: 1,
    paddingHorizontal: spacing.screen,
    paddingBottom: spacing.md,
    gap: spacing.sm,
  },
  applyBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    backgroundColor: colors.surfaceCard,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radii.control,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  applyContext: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  applyExerciseName: {
    ...typography.bodyStrong,
    fontSize: 13,
    lineHeight: 16,
    color: colors.inkPrimary,
  },
  applySetMeta: {
    ...typography.micro,
    fontSize: 11,
    color: colors.inkSecondary,
    fontVariant: ['tabular-nums'],
  },
  applyCta: {
    minHeight: touchTargets.minimum,
    paddingHorizontal: spacing.md,
    borderRadius: radii.control,
    backgroundColor: colors.crimsonPrimary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
  },
  applyCtaPressed: {
    backgroundColor: colors.crimsonPressed,
  },
  applyCtaDisabled: {
    opacity: 0.45,
  },
  applyCtaText: {
    ...typography.ctaLabel,
    fontSize: 13,
    color: colors.obsidianGround,
    fontVariant: ['tabular-nums'],
  },
  e1rmContent: {
    paddingHorizontal: spacing.screen,
    paddingTop: spacing.xs,
    paddingBottom: spacing.bottomSafe,
  },
  e1rmCard: {
    backgroundColor: colors.surfaceCard,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    borderRadius: radii.card,
    padding: spacing.card,
    gap: spacing.md,
  },
  sectionTitle: {
    ...typography.sectionHeader,
    color: colors.inkSecondary,
  },
  hairlineTop: {
    borderTopWidth: 1,
    borderTopColor: colors.borderSubtle,
  },
  calcInlineRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.xs,
  },
  calcField: {
    flex: 1,
    minWidth: 72,
    gap: spacing.xs,
  },
  calcRepsField: {
    width: 56,
    gap: spacing.xs,
  },
  calcFieldLabel: {
    ...typography.micro,
    fontVariant: ['tabular-nums'],
    fontSize: 10,
    lineHeight: 13,
    color: colors.inkSecondary,
  },
  calcInput: {
    ...typography.numericInput,
    fontSize: 15,
    color: colors.inkPrimary,
    backgroundColor: colors.surfaceRecessed,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radii.input,
    height: touchTargets.minimum,
    paddingHorizontal: spacing.sm,
    textAlign: 'center',
  },
  calcOperator: {
    ...typography.bodyStrong,
    color: colors.inkSecondary,
    paddingBottom: 10,
  },
  calcOutputBox: {
    flex: 1,
    minWidth: 92,
    alignItems: 'flex-end',
    gap: spacing.xs,
  },
  calcOutputValueRow: {
    height: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 3,
  },
  calcOutputValue: {
    ...typography.metricLarge,
    flexShrink: 1,
    fontSize: 28,
    lineHeight: 30,
    color: colors.inkPrimary,
  },
  calcOutputUnit: {
    ...typography.meta,
    color: colors.inkSecondary,
  },
  calcOutputEmpty: {
    color: colors.inkSecondary,
  },
  loadSplitGrid: {
    flexDirection: 'row',
    gap: spacing.xs,
    paddingTop: spacing.sm,
  },
  loadSplitCell: {
    flex: 1,
    minWidth: touchTargets.minimum,
    minHeight: touchTargets.minimum,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.xs,
    borderRadius: radii.input,
    backgroundColor: colors.surfaceRecessed,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    gap: 1,
  },
  loadSplitCellPressed: {
    backgroundColor: colors.surfaceInteractive,
    borderColor: colors.borderStrong,
  },
  loadSplitPct: {
    ...typography.micro,
    fontSize: 10,
    color: colors.inkSecondary,
    fontVariant: ['tabular-nums'],
  },
  loadSplitWeight: {
    ...typography.bodyStrong,
    fontSize: 14,
    color: colors.inkPrimary,
    fontVariant: ['tabular-nums'],
  },
  calcMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  calcFormula: {
    ...typography.micro,
    color: colors.inkSecondary,
    fontVariant: ['tabular-nums'],
    flex: 1,
  },
  invalidHint: {
    color: colors.danger,
  },
  clearButton: {
    minHeight: touchTargets.minimum,
    minWidth: touchTargets.minimum,
    alignItems: 'center',
    justifyContent: 'center',
  },
  clearLink: {
    ...typography.micro,
    color: colors.crimsonPrimary,
    textTransform: 'uppercase',
  },
  drawerCard: {
    backgroundColor: colors.surfaceCard,
    maxWidth: 400,
    gap: spacing.md,
  },
  drawerTitleGroup: {
    flex: 1,
    gap: 2,
  },
  closeBtn: {
    width: touchTargets.minimum,
    height: touchTargets.minimum,
    borderRadius: radii.control,
    backgroundColor: colors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  drawerGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  drawerChip: {
    minHeight: touchTargets.minimum,
    paddingHorizontal: spacing.md,
    borderRadius: radii.input,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  drawerChipOn: {
    backgroundColor: colors.surfaceElevated,
    borderColor: colors.borderStrong,
  },
  drawerChipOff: {
    backgroundColor: colors.surfaceRecessed,
    borderColor: colors.borderSubtle,
  },
  drawerChipPressed: {
    opacity: 0.8,
  },
  plateSwatch: {
    width: 12,
    height: 12,
    borderRadius: 3,
    borderWidth: 1,
  },
  drawerChipText: {
    ...typography.bodyStrong,
    fontSize: 13,
    color: colors.inkPrimary,
    fontVariant: ['tabular-nums'],
  },
  drawerChipTextOff: {
    color: colors.inkMuted,
    textDecorationLine: 'line-through',
  },
  drawerFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: colors.borderSubtle,
    paddingTop: spacing.sm,
  },
  resetBtn: {
    minHeight: touchTargets.minimum,
    justifyContent: 'center',
    paddingHorizontal: spacing.xs,
  },
});
