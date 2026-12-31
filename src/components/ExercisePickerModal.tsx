import {
  type MutableRefObject,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  FlatList,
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
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ui } from './Controls';
import { CustomExerciseForm } from './CustomExerciseModal';
import { DraggableSheetContainer, PressScale } from './Motion';
import { ArrowLeftRight, Plus, Search, Star, X } from 'lucide-react-native';
import { useActiveSession } from '@/data/ActiveSessionProvider';
import {
  MUSCLE_GROUPS,
  filterExercises,
  mergeExerciseCatalog,
  rankSimilarExercises,
} from '@/domain/exercises';
import type { CustomExerciseInput, Exercise, MuscleGroup } from '@/domain/types';
import { colors, radii, spacing, touchTargets, typography } from '@/theme/tokens';
import { triggerLightHaptic, triggerSelectionHaptic } from '@/utils/haptics';

export interface ExercisePickerSwapContext {
  source: Exercise;
  inSessionIds: ReadonlySet<string>;
}

interface ExercisePickerModalProps {
  visible: boolean;
  customExercises: readonly Exercise[];
  deletedBuiltinIds?: readonly string[];
  favoriteIds: readonly string[];
  swapContext?: ExercisePickerSwapContext | null;
  onClose: () => void;
  onSelect: (exercise: Exercise) => void;
  onCreateExercise?: (input: CustomExerciseInput) => Promise<Exercise>;
}

export function ExercisePickerModal({
  visible,
  customExercises,
  deletedBuiltinIds = [],
  favoriteIds,
  swapContext = null,
  onClose,
  onSelect,
  onCreateExercise,
}: ExercisePickerModalProps) {
  const backHandlerRef = useRef<(() => boolean) | null>(null);

  return (
    <Modal
      visible={visible}
      animationType="none"
      statusBarTranslucent
      transparent
      onRequestClose={() => {
        if (backHandlerRef.current?.()) return;
        onClose();
      }}
    >
      {visible ? (
        <GestureHandlerRootView style={{ flex: 1 }}>
          <ExercisePickerContent
            customExercises={customExercises}
            deletedBuiltinIds={deletedBuiltinIds}
            favoriteIds={favoriteIds}
            swapContext={swapContext}
            backHandlerRef={backHandlerRef}
            onClose={onClose}
            onSelect={onSelect}
            onCreateExercise={onCreateExercise}
          />
        </GestureHandlerRootView>
      ) : null}
    </Modal>
  );
}

type PickerContentProps = Omit<ExercisePickerModalProps, 'visible'> & {
  deletedBuiltinIds: readonly string[];
  swapContext: ExercisePickerSwapContext | null;
  backHandlerRef: MutableRefObject<(() => boolean) | null>;
};

function ExercisePickerContent({
  customExercises,
  deletedBuiltinIds,
  favoriteIds,
  swapContext,
  backHandlerRef,
  onClose,
  onSelect,
  onCreateExercise,
}: PickerContentProps) {
  const { settings } = useActiveSession();
  const insets = useSafeAreaInsets();
  const webTopMargin =
    Platform.OS === 'web'
      ? Math.max(spacing.section + spacing.md, insets.top + spacing.sm)
      : spacing.section + spacing.md;
  const webBottomPadding =
    Platform.OS === 'web' ? spacing.bottomSafe + insets.bottom : spacing.bottomSafe;
  const [creating, setCreating] = useState(false);
  const formBackRef = useRef<(() => boolean) | null>(null);
  const [query, setQuery] = useState('');
  const [selectedMuscle, setSelectedMuscle] = useState<MuscleGroup | null>(null);
  const [favoritesOnly, setFavoritesOnly] = useState(false);

  useEffect(() => {
    backHandlerRef.current = () => {
      if (!creating) return false;
      if (formBackRef.current?.()) return true;
      setCreating(false);
      return true;
    };
    return () => {
      backHandlerRef.current = null;
    };
  }, [backHandlerRef, creating]);

  const favoriteSet = useMemo(() => new Set(favoriteIds), [favoriteIds]);
  const allActive = useMemo(
    () => mergeExerciseCatalog(customExercises, deletedBuiltinIds),
    [customExercises, deletedBuiltinIds]
  );

  const isSwapping = swapContext !== null;
  const swapSource = swapContext?.source ?? null;

  const similarMatches = useMemo(() => {
    if (!swapContext) return [];
    return rankSimilarExercises(swapContext.source, allActive, {
      excludeIds: swapContext.inSessionIds,
      favoriteIds: favoriteSet,
      limit: 6,
    });
  }, [allActive, favoriteSet, swapContext]);

  const showSimilarSection =
    isSwapping &&
    similarMatches.length > 0 &&
    query.trim().length === 0 &&
    selectedMuscle === null &&
    !favoritesOnly;

  const similarIdSet = useMemo(
    () =>
      showSimilarSection
        ? new Set(similarMatches.map((m) => m.exercise.id))
        : null,
    [showSimilarSection, similarMatches]
  );

  const filtered = useMemo(() => {
    const base = filterExercises(allActive, {
      query,
      muscleGroup: selectedMuscle,
      favoritesOnly,
      favoriteIds: favoriteSet,
    });
    if (!swapSource) return base;
    return base.filter(
      (ex) =>
        ex.id !== swapSource.id &&
        (!similarIdSet || !similarIdSet.has(ex.id))
    );
  }, [
    allActive,
    query,
    selectedMuscle,
    favoritesOnly,
    favoriteSet,
    swapSource,
    similarIdSet,
  ]);

  if (creating && onCreateExercise) {
    return (
      <CustomExerciseForm
        key={`picker-new:${query.trim()}`}
        editingExercise={null}
        initialName={query.trim()}
        initialPrimaryMuscle={
          selectedMuscle ?? swapSource?.primaryMuscle ?? undefined
        }
        submitLabel={isSwapping ? 'CREATE & SWAP' : 'CREATE & ADD'}
        backHandlerRef={formBackRef}
        onClose={() => setCreating(false)}
        onSave={async (input) => {
          const created = await onCreateExercise(input);
          setCreating(false);
          onSelect(created);
        }}
      />
    );
  }

  return (
    <KeyboardAvoidingView
      style={styles.backdrop}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <DraggableSheetContainer
        onClose={onClose}
        onSnapBack={() => triggerLightHaptic(settings.hapticsEnabled)}
        containerStyle={styles.sheetContainer}
        panelStyle={[styles.sheet, { marginTop: webTopMargin }]}
        header={
          <View style={styles.header}>
            <View style={styles.headerTitleBlock}>
              <Text style={styles.title}>
                {isSwapping ? 'SWAP EXERCISE' : 'ADD EXERCISE'}
              </Text>
              {swapSource ? (
                <Text style={styles.headerSubtitle} numberOfLines={1}>
                  Replacing {swapSource.name}
                </Text>
              ) : null}
            </View>
            <View style={styles.headerActions}>
              {onCreateExercise ? (
                <PressScale
                  scaleDown={0.95}
                  accessibilityRole="button"
                  accessibilityLabel="Create Custom Exercise"
                  onPress={() => setCreating(true)}
                  style={({ pressed }) => [
                    styles.newButton,
                    pressed && styles.newButtonPressed,
                  ]}
                >
                  <Plus
                    color={colors.obsidianGround}
                    size={16}
                    strokeWidth={2.5}
                  />
                  <Text style={styles.newButtonText}>NEW</Text>
                </PressScale>
              ) : null}
              <PressScale
                scaleDown={0.93}
                accessibilityRole="button"
                accessibilityLabel="Close Exercise Picker"
                onPress={onClose}
                style={({ pressed }) => [
                  styles.closeButton,
                  pressed && styles.pressedSurface,
                ]}
              >
                <X color={colors.inkPrimary} size={20} strokeWidth={2} />
              </PressScale>
            </View>
          </View>
        }
      >

        <View style={styles.controls}>
          <View style={styles.searchBox}>
            <Search color={colors.inkSecondary} size={18} strokeWidth={2} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder={
                isSwapping
                  ? 'Search replacement or pick similar below'
                  : 'Search exercises or aliases (e.g. bench, rdl)'
              }
              placeholderTextColor={colors.inkSecondary}
              style={styles.searchInput}
              autoFocus={!isSwapping}
              autoCorrect={false}
              returnKeyType="search"
              accessibilityLabel={
                isSwapping
                  ? 'Search replacement Exercise'
                  : 'Search Exercises to Add'
              }
            />
            {query.length > 0 ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Clear picker search"
                onPress={() => setQuery('')}
                style={styles.clearButton}
              >
                <X color={colors.inkSecondary} size={16} strokeWidth={2.2} />
              </Pressable>
            ) : null}
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.filterStrip}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: favoritesOnly }}
              onPress={() => {
                triggerSelectionHaptic(settings.hapticsEnabled);
                setFavoritesOnly((prev) => !prev);
              }}
              style={[
                styles.chip,
                favoritesOnly && ui.selectedChip,
              ]}
            >
              <Star
                color={favoritesOnly ? colors.obsidianGround : colors.inkSecondary}
                fill={favoritesOnly ? colors.obsidianGround : 'none'}
                size={14}
                strokeWidth={2}
              />
              <Text
                style={[
                  styles.chipText,
                  favoritesOnly && ui.selectedChipText,
                ]}
              >
                Favorites
              </Text>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: selectedMuscle === null }}
              onPress={() => {
                triggerSelectionHaptic(settings.hapticsEnabled);
                setSelectedMuscle(null);
              }}
              style={[
                styles.chip,
                selectedMuscle === null && ui.selectedChip,
              ]}
            >
              <Text
                style={[
                  styles.chipText,
                  selectedMuscle === null && ui.selectedChipText,
                ]}
              >
                All
              </Text>
            </Pressable>

            {MUSCLE_GROUPS.map((muscle) => {
              const selected = selectedMuscle === muscle;
              return (
                <Pressable
                  key={muscle}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  onPress={() => {
                    triggerSelectionHaptic(settings.hapticsEnabled);
                    setSelectedMuscle((prev) => (prev === muscle ? null : muscle));
                  }}
                  style={[styles.chip, selected && ui.selectedChip]}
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
          </ScrollView>
        </View>

        <FlatList
          data={filtered}
          keyExtractor={(item) => item.id}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[
            styles.listContent,
            { paddingBottom: webBottomPadding },
          ]}
          initialNumToRender={20}
          maxToRenderPerBatch={20}
          windowSize={9}
          ListHeaderComponent={
            showSimilarSection ? (
              <View style={styles.similarSection}>
                <Text style={styles.sectionLabel}>SIMILAR EXERCISES</Text>
                {similarMatches.map(({ exercise, reasons }) => {
                  const isFav = favoriteSet.has(exercise.id);
                  const detail = [
                    ...reasons,
                    exercise.equipment,
                  ]
                    .filter(Boolean)
                    .join(' · ');
                  return (
                    <Pressable
                      key={exercise.id}
                      accessibilityRole="button"
                      accessibilityLabel={`Swap to ${exercise.name}`}
                      onPress={() => onSelect(exercise)}
                      style={({ pressed }) => [
                        styles.row,
                        styles.similarRow,
                        pressed && styles.pressedSurface,
                      ]}
                    >
                      <View style={styles.rowCopy}>
                        <View style={styles.nameRow}>
                          <Text style={styles.name} numberOfLines={1}>
                            {exercise.name}
                          </Text>
                          {isFav ? (
                            <Star
                              color={colors.prGold}
                              fill={colors.prGold}
                              size={14}
                              strokeWidth={2}
                            />
                          ) : null}
                        </View>
                        <Text style={styles.meta} numberOfLines={1}>
                          {detail}
                        </Text>
                      </View>
                      <View style={styles.addBadge}>
                        <ArrowLeftRight
                          color={colors.inkPrimary}
                          size={16}
                          strokeWidth={2.2}
                        />
                      </View>
                    </Pressable>
                  );
                })}
                {filtered.length > 0 ? (
                  <Text style={[styles.sectionLabel, styles.allSectionLabel]}>
                    ALL EXERCISES
                  </Text>
                ) : null}
              </View>
            ) : undefined
          }
          renderItem={({ item }) => {
            const isFav = favoriteSet.has(item.id);
            return (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={
                  isSwapping ? `Swap to ${item.name}` : `Add ${item.name}`
                }
                onPress={() => onSelect(item)}
                style={({ pressed }) => [
                  styles.row,
                  pressed && styles.pressedSurface,
                ]}
              >
                <View style={styles.rowCopy}>
                  <View style={styles.nameRow}>
                    <Text style={styles.name} numberOfLines={1}>
                      {item.name}
                    </Text>
                    {isFav ? (
                      <Star
                        color={colors.prGold}
                        fill={colors.prGold}
                        size={14}
                        strokeWidth={2}
                      />
                    ) : null}
                  </View>
                  <Text style={styles.meta} numberOfLines={1}>
                    {item.primaryMuscle} · {item.equipment}
                  </Text>
                </View>
                <View style={styles.addBadge}>
                  {isSwapping ? (
                    <ArrowLeftRight
                      color={colors.inkPrimary}
                      size={16}
                      strokeWidth={2.2}
                    />
                  ) : (
                    <Plus
                      color={colors.inkPrimary}
                      size={18}
                      strokeWidth={2.2}
                    />
                  )}
                </View>
              </Pressable>
            );
          }}
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <Text style={styles.emptyText}>
                {onCreateExercise
                  ? query.trim()
                    ? `No matching Exercises for “${query.trim()}”.`
                    : 'No matching Exercises. Try clearing filters or create a Custom Exercise.'
                  : 'No matching Exercises. Try clearing filters or creating a Custom Exercise on the Exercises tab.'}
              </Text>
              {onCreateExercise ? (
                <PressScale
                  scaleDown={0.97}
                  accessibilityRole="button"
                  accessibilityLabel="Create Custom Exercise"
                  onPress={() => setCreating(true)}
                  style={({ pressed }) => [
                    styles.emptyCreateButton,
                    pressed && styles.newButtonPressed,
                  ]}
                >
                  <Plus color={colors.obsidianGround} size={18} strokeWidth={2.5} />
                  <Text style={styles.newButtonText}>CREATE CUSTOM EXERCISE</Text>
                </PressScale>
              ) : null}
            </View>
          }
        />
      </DraggableSheetContainer>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
  },
  sheetContainer: {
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
    marginTop: spacing.section + spacing.md,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingHorizontal: spacing.card,
    paddingVertical: spacing.md,
    backgroundColor: colors.surfaceRecessed,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle,
  },
  headerTitleBlock: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  title: {
    ...typography.screenTitle,
    color: colors.inkPrimary,
  },
  headerSubtitle: {
    ...typography.meta,
    color: colors.inkSecondary,
  },
  similarSection: {
    gap: spacing.sm,
    marginBottom: spacing.xs,
  },
  sectionLabel: {
    ...typography.micro,
    color: colors.inkSecondary,
    letterSpacing: 0.8,
  },
  allSectionLabel: {
    marginTop: spacing.sm,
  },
  similarRow: {
    borderColor: colors.borderStrong,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  newButton: {
    minHeight: touchTargets.minimum,
    paddingHorizontal: spacing.md,
    borderRadius: radii.control,
    backgroundColor: colors.crimsonPrimary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
  },
  newButtonPressed: {
    backgroundColor: colors.crimsonPressed,
  },
  newButtonText: {
    ...typography.ctaLabel,
    color: colors.obsidianGround,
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
  controls: {
    padding: spacing.card,
    gap: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle,
  },
  searchBox: {
    minHeight: touchTargets.minimum,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surfaceRecessed,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radii.input,
    paddingLeft: spacing.md,
    paddingRight: spacing.xs,
  },
  searchInput: {
    flex: 1,
    minHeight: touchTargets.minimum,
    ...typography.body,
    color: colors.inkPrimary,
    fontVariant: ['tabular-nums'],
  },
  clearButton: {
    width: touchTargets.minimum,
    height: touchTargets.minimum,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterStrip: {
    gap: spacing.sm,
  },
  chip: {
    minHeight: touchTargets.minimum,
    paddingHorizontal: spacing.md,
    borderRadius: radii.control,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
  },
  chipText: {
    ...typography.meta,
    color: colors.inkSecondary,
  },
  listContent: {
    padding: spacing.card,
    gap: spacing.sm,
    paddingBottom: spacing.bottomSafe,
  },
  row: {
    minHeight: touchTargets.primaryCta,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    borderRadius: radii.control,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  rowCopy: {
    flex: 1,
    gap: 2,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  name: {
    ...typography.bodyStrong,
    color: colors.inkPrimary,
    flexShrink: 1,
  },
  meta: {
    ...typography.meta,
    color: colors.inkSecondary,
  },
  addBadge: {
    width: touchTargets.minimum,
    height: touchTargets.minimum,
    borderRadius: radii.control,
    backgroundColor: colors.surfaceCard,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressedSurface: {
    backgroundColor: colors.surfaceInteractive,
  },
  emptyBox: {
    padding: spacing.section,
    alignItems: 'center',
    gap: spacing.md,
  },
  emptyText: {
    ...typography.body,
    color: colors.inkSecondary,
    textAlign: 'center',
  },
  emptyCreateButton: {
    minHeight: touchTargets.primaryCta,
    paddingHorizontal: spacing.card,
    borderRadius: radii.control,
    backgroundColor: colors.crimsonPrimary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
});
