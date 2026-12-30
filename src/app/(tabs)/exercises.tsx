import { useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import {
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  Pencil,
  Plus,
  Search,
  SlidersHorizontal,
  Star,
  Trash2,
  X,
} from 'lucide-react-native';
import { AlertDialog, ConfirmDialog, ui } from '@/components/Controls';
import { CustomExerciseModal } from '@/components/CustomExerciseModal';
import { useActiveSession } from '@/data/ActiveSessionProvider';
import { useRepository } from '@/data/RepositoryProvider';
import {
  EQUIPMENT_OPTIONS,
  MUSCLE_GROUPS,
  filterExercises,
  mergeExerciseCatalog,
} from '@/domain/exercises';
import type {
  CustomExerciseInput,
  Exercise,
  MuscleGroup,
} from '@/domain/types';
import {
  colors,
  radii,
  spacing,
  touchTargets,
  typography,
} from '@/theme/tokens';
import { triggerWarningHaptic } from '@/utils/haptics';

export default function ExercisesScreen() {
  const { repository, ready } = useRepository();
  const { settings, hasTopBanner } = useActiveSession();

  const [customExercises, setCustomExercises] = useState<Exercise[]>([]);
  const [deletedBuiltinIds, setDeletedBuiltinIds] = useState<string[]>([]);
  const [favoriteIds, setFavoriteIds] = useState<string[]>([]);
  const [actionError, setActionError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [selectedMuscle, setSelectedMuscle] = useState<MuscleGroup | null>(
    null
  );
  const [selectedEquipment, setSelectedEquipment] = useState<string[]>([]);
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [showEquipmentFilters, setShowEquipmentFilters] = useState(false);

  const [modalVisible, setModalVisible] = useState(false);
  const [editingExercise, setEditingExercise] = useState<Exercise | null>(null);
  const [draftName, setDraftName] = useState('');
  const [pendingDelete, setPendingDelete] = useState<Exercise | null>(null);
  const [deleting, setDeleting] = useState(false);

  useFocusEffect(
    useCallback(() => {
      if (!ready) return;
      let active = true;
      Promise.all([
        repository.listCustomExercises(),
        repository.listDeletedBuiltinExerciseIds(),
        repository.getFavoriteExerciseIds(),
      ])
        .then(([customs, deletedBuiltins, favs]) => {
          if (!active) return;
          setCustomExercises(customs);
          setDeletedBuiltinIds(deletedBuiltins);
          setFavoriteIds(favs);
        })
        .catch((err) => {
          if (!active) return;
          setActionError(
            err instanceof Error ? err.message : 'Unable to load Exercises.'
          );
        });
      return () => {
        active = false;
      };
    }, [ready, repository])
  );

  const favoriteSet = useMemo(() => new Set(favoriteIds), [favoriteIds]);

  const allActiveExercises = useMemo(
    () =>
      mergeExerciseCatalog(customExercises, deletedBuiltinIds).filter(
        (exercise) => exercise.archivedAt === null
      ),
    [customExercises, deletedBuiltinIds]
  );

  const activeFavoriteCount = useMemo(
    () => allActiveExercises.filter((e) => favoriteSet.has(e.id)).length,
    [allActiveExercises, favoriteSet]
  );

  const filteredExercises = useMemo(
    () =>
      filterExercises(allActiveExercises, {
        query,
        muscleGroup: selectedMuscle,
        equipmentIds: selectedEquipment,
        favoritesOnly,
        favoriteIds: favoriteSet,
      }),
    [
      allActiveExercises,
      query,
      selectedMuscle,
      selectedEquipment,
      favoritesOnly,
      favoriteSet,
    ]
  );

  const hasActiveFilters =
    query.trim().length > 0 ||
    selectedMuscle !== null ||
    selectedEquipment.length > 0 ||
    favoritesOnly;

  function handleResetFilters() {
    setQuery('');
    setSelectedMuscle(null);
    setSelectedEquipment([]);
    setFavoritesOnly(false);
  }

  function handleToggleEquipment(equipmentId: string) {
    setSelectedEquipment((prev) =>
      prev.includes(equipmentId)
        ? prev.filter((item) => item !== equipmentId)
        : [...prev, equipmentId]
    );
  }

  const handleToggleFavorite = useCallback(
    async (exerciseId: string) => {
      try {
        setActionError(null);
        const isNowFavorite =
          await repository.toggleFavoriteExercise(exerciseId);
        setFavoriteIds((prev) => {
          if (isNowFavorite) {
            return prev.includes(exerciseId) ? prev : [...prev, exerciseId];
          }
          return prev.filter((id) => id !== exerciseId);
        });
      } catch (err) {
        setActionError(
          err instanceof Error ? err.message : 'Unable to update favorite.'
        );
      }
    },
    [repository]
  );

  function handleOpenCreate(initial = '') {
    setEditingExercise(null);
    setDraftName(initial);
    setModalVisible(true);
  }

  const handleOpenEdit = useCallback((exercise: Exercise) => {
    setEditingExercise(exercise);
    setDraftName('');
    setModalVisible(true);
  }, []);

  async function handleSaveCustomExercise(
    input: CustomExerciseInput,
    existingId?: string
  ) {
    setActionError(null);
    if (existingId) {
      const updated = await repository.updateCustomExercise(existingId, input);
      setCustomExercises((prev) =>
        prev.map((item) => (item.id === updated.id ? updated : item))
      );
    } else {
      const created = await repository.createCustomExercise(input);
      setCustomExercises((prev) => [created, ...prev]);
    }
  }

  const handleDeleteExercise = useCallback(
    async (exercise: Exercise) => {
      setActionError(null);
      if (exercise.isCustom) {
        await repository.archiveCustomExercise(exercise.id);
        setCustomExercises((prev) =>
          prev.filter((item) => item.id !== exercise.id)
        );
      } else {
        await repository.deleteBuiltinExercise(exercise.id);
        setDeletedBuiltinIds((prev) =>
          prev.includes(exercise.id) ? prev : [...prev, exercise.id]
        );
      }
    },
    [repository]
  );

  const handleRequestDelete = useCallback(
    (exercise: Exercise) => {
      triggerWarningHaptic(settings.hapticsEnabled);
      setActionError(null);
      setPendingDelete(exercise);
    },
    [settings.hapticsEnabled]
  );

  async function handleConfirmDelete() {
    if (!pendingDelete || deleting) return;
    setDeleting(true);
    try {
      await handleDeleteExercise(pendingDelete);
      setPendingDelete(null);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Unable to delete Exercise.'
      );
    } finally {
      setDeleting(false);
    }
  }

  const renderExerciseItem = useCallback(
    ({ item }: { item: Exercise }) => {
      const isFavorite = favoriteSet.has(item.id);
      const secondarySummary =
        item.secondaryMuscles.length > 0
          ? ` + ${item.secondaryMuscles.join(', ')}`
          : '';

      const mainContent = (
        <>
          <View style={styles.nameRow}>
            <Text style={styles.exerciseName} numberOfLines={2}>
              {item.name}
            </Text>
            {item.isBodyweight ? (
              <Text style={styles.badgeText}>BW</Text>
            ) : null}
          </View>
          <Text style={styles.muscleLine} numberOfLines={1}>
            <Text style={styles.primaryMuscleText}>{item.primaryMuscle}</Text>
            <Text style={styles.secondaryMuscleText}>{secondarySummary}</Text>
          </Text>
          <Text style={styles.equipmentLine} numberOfLines={1}>
            {item.equipment}
          </Text>
        </>
      );

      return (
        <View style={styles.exerciseCard}>
          {item.isCustom ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Edit ${item.name}`}
              onPress={() => handleOpenEdit(item)}
              style={styles.cardMain}
            >
              {mainContent}
            </Pressable>
          ) : (
            <View style={styles.cardMain}>{mainContent}</View>
          )}

          <View style={styles.cardActions}>
            {item.isCustom ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Edit ${item.name}`}
                onPress={() => handleOpenEdit(item)}
                style={({ pressed }) => [
                  styles.iconAction,
                  pressed && styles.pressedSurface,
                ]}
              >
                <Pencil color={colors.inkSecondary} size={18} strokeWidth={2} />
              </Pressable>
            ) : null}

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Delete ${item.name}`}
              onPress={() => handleRequestDelete(item)}
              style={({ pressed }) => [
                styles.iconAction,
                pressed && styles.pressedSurface,
              ]}
            >
              {({ pressed }) => (
                <Trash2
                  color={pressed ? colors.danger : colors.inkSecondary}
                  size={18}
                  strokeWidth={2}
                />
              )}
            </Pressable>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                isFavorite ? `Unfavorite ${item.name}` : `Favorite ${item.name}`
              }
              accessibilityState={{ selected: isFavorite }}
              onPress={() => void handleToggleFavorite(item.id)}
              style={({ pressed }) => [
                styles.iconAction,
                pressed && styles.pressedSurface,
              ]}
            >
              <Star
                color={isFavorite ? colors.prGold : colors.inkSecondary}
                fill={isFavorite ? colors.prGold : 'none'}
                size={18}
                strokeWidth={2}
              />
            </Pressable>
          </View>
        </View>
      );
    },
    [favoriteSet, handleOpenEdit, handleRequestDelete, handleToggleFavorite]
  );

  return (
    <SafeAreaView style={styles.safeArea} edges={hasTopBanner ? [] : ['top']}>
      <View style={styles.container}>
        <View style={styles.header}>
          <View style={styles.headerText}>
            <Text style={styles.title}>EXERCISES</Text>
            <Text style={styles.subtitle}>
              {filteredExercises.length} of {allActiveExercises.length} shown ·{' '}
              {activeFavoriteCount} favorites
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="New Custom Exercise"
            onPress={() => handleOpenCreate()}
            style={({ pressed }) => [
              styles.newButton,
              pressed && styles.newButtonPressed,
            ]}
          >
            <Plus color={colors.obsidianGround} size={18} strokeWidth={2.5} />
            <Text style={styles.newButtonText}>NEW</Text>
          </Pressable>
        </View>

        <View style={styles.searchRow}>
          <View style={styles.searchBox}>
            <Search color={colors.inkSecondary} size={18} strokeWidth={2} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Search exercises, muscles, aliases (e.g. rdl, bnech)"
              placeholderTextColor={colors.inkSecondary}
              style={styles.searchInput}
              returnKeyType="search"
              autoCorrect={false}
              accessibilityLabel="Search Exercises"
            />
            {query.length > 0 ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Clear search"
                onPress={() => setQuery('')}
                style={styles.clearButton}
              >
                <X color={colors.inkSecondary} size={16} strokeWidth={2.2} />
              </Pressable>
            ) : null}
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Toggle equipment filters"
            accessibilityState={{ expanded: showEquipmentFilters }}
            onPress={() => setShowEquipmentFilters((prev) => !prev)}
            style={({ pressed }) => [
              styles.filterToggleButton,
              (showEquipmentFilters || selectedEquipment.length > 0) &&
                ui.selectedChip,
              pressed && { opacity: 0.75 },
            ]}
          >
            <SlidersHorizontal
              color={
                showEquipmentFilters || selectedEquipment.length > 0
                  ? colors.obsidianGround
                  : colors.inkSecondary
              }
              size={18}
              strokeWidth={2}
            />
            {selectedEquipment.length > 0 ? (
              <Text style={styles.filterCountText}>
                {selectedEquipment.length}
              </Text>
            ) : null}
          </Pressable>
        </View>

        <View style={styles.filterStripWrapper}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.filterStrip}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Filter favorites only"
              accessibilityState={{ selected: favoritesOnly }}
              onPress={() => setFavoritesOnly((prev) => !prev)}
              style={[
                styles.filterChip,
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
                  styles.filterChipText,
                  favoritesOnly && ui.selectedChipText,
                ]}
              >
                Favorites
              </Text>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: selectedMuscle === null }}
              onPress={() => setSelectedMuscle(null)}
              style={[
                styles.filterChip,
                selectedMuscle === null && ui.selectedChip,
              ]}
            >
              <Text
                style={[
                  styles.filterChipText,
                  selectedMuscle === null && ui.selectedChipText,
                ]}
              >
                All Muscles
              </Text>
            </Pressable>

            {MUSCLE_GROUPS.map((muscle) => {
              const selected = selectedMuscle === muscle;
              return (
                <Pressable
                  key={muscle}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  onPress={() =>
                    setSelectedMuscle((prev) =>
                      prev === muscle ? null : muscle
                    )
                  }
                  style={[
                    styles.filterChip,
                    selected && ui.selectedChip,
                  ]}
                >
                  <Text
                    style={[
                      styles.filterChipText,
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

        {showEquipmentFilters ? (
          <View style={styles.filterStripWrapper}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.filterStrip}
            >
              <Pressable
                accessibilityRole="button"
                accessibilityState={{
                  selected: selectedEquipment.length === 0,
                }}
                onPress={() => setSelectedEquipment([])}
                style={[
                  styles.equipmentChip,
                  selectedEquipment.length === 0 && ui.selectedChip,
                ]}
              >
                <Text
                  style={[
                    styles.equipmentChipText,
                    selectedEquipment.length === 0 && ui.selectedChipText,
                  ]}
                >
                  Any Equipment
                </Text>
              </Pressable>

              {EQUIPMENT_OPTIONS.map((option) => {
                const selected = selectedEquipment.includes(option.id);
                return (
                  <Pressable
                    key={option.id}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    onPress={() => handleToggleEquipment(option.id)}
                    style={[
                      styles.equipmentChip,
                      selected && ui.selectedChip,
                    ]}
                  >
                    <Text
                      style={[
                        styles.equipmentChipText,
                        selected && ui.selectedChipText,
                      ]}
                    >
                      {option.label}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        ) : null}

        {hasActiveFilters ? (
          <View style={styles.activeFilterBar}>
            <Text style={styles.activeFilterText}>
              Active filters ({filteredExercises.length} results)
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={handleResetFilters}
              style={styles.resetButton}
            >
              <Text style={styles.resetButtonText}>Reset</Text>
            </Pressable>
          </View>
        ) : null}

        <FlatList
          data={filteredExercises}
          keyExtractor={(item) => item.id}
          renderItem={renderExerciseItem}
          contentContainerStyle={styles.listContent}
          initialNumToRender={20}
          maxToRenderPerBatch={20}
          windowSize={9}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          ListEmptyComponent={
            <View style={styles.emptyCard}>
              <Text style={styles.emptyTitle}>NO EXERCISES MATCH</Text>
              <Text style={styles.emptyCopy}>
                Try clearing filters or create a new Custom Exercise.
              </Text>
              <View style={styles.emptyActions}>
                {hasActiveFilters ? (
                  <Pressable
                    accessibilityRole="button"
                    onPress={handleResetFilters}
                    style={({ pressed }) => [
                      styles.emptySecondaryButton,
                      pressed && styles.pressedSurface,
                    ]}
                  >
                    <Text style={styles.emptySecondaryText}>Reset Filters</Text>
                  </Pressable>
                ) : null}
                <Pressable
                  accessibilityRole="button"
                  onPress={() => handleOpenCreate(query.trim())}
                  style={({ pressed }) => [
                    styles.emptyPrimaryButton,
                    pressed && styles.newButtonPressed,
                  ]}
                >
                  <Text style={styles.emptyPrimaryText}>+ NEW EXERCISE</Text>
                </Pressable>
              </View>
            </View>
          }
        />
      </View>

      <CustomExerciseModal
        visible={modalVisible}
        editingExercise={editingExercise}
        initialName={draftName}
        onClose={() => setModalVisible(false)}
        onSave={handleSaveCustomExercise}
        onArchive={handleDeleteExercise}
      />

      <ConfirmDialog
        visible={pendingDelete !== null}
        title={pendingDelete ? `Delete “${pendingDelete.name}”?` : ''}
        message="It will be removed from your Exercises list and pickers. Past Sessions, Progress charts, and Effective Volume remain intact."
        confirmLabel={deleting ? 'Deleting...' : 'Delete Exercise'}
        confirmAccessibilityLabel="Confirm Delete Exercise"
        error={actionError ?? undefined}
        disabled={deleting}
        onCancel={() => {
          setActionError(null);
          setPendingDelete(null);
        }}
        onConfirm={() => void handleConfirmDelete()}
      />

      <AlertDialog
        visible={pendingDelete === null && actionError !== null}
        title="Action Failed"
        message={actionError ?? ''}
        onDismiss={() => setActionError(null)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.obsidianGround,
  },
  container: {
    flex: 1,
    maxWidth: 720,
    width: '100%',
    alignSelf: 'center',
    paddingHorizontal: spacing.screen,
    paddingTop: spacing.sm,
    gap: spacing.md,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  headerText: {
    flex: 1,
    gap: 2,
  },
  title: {
    ...typography.displayHero,
    fontSize: 26,
    lineHeight: 28,
    includeFontPadding: false,
    color: colors.inkPrimary,
  },
  subtitle: {
    ...typography.meta,
    color: colors.inkSecondary,
    fontVariant: ['tabular-nums'],
  },
  newButton: {
    minHeight: touchTargets.minimum,
    paddingHorizontal: spacing.card,
    borderRadius: radii.control,
    backgroundColor: colors.crimsonPrimary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
  },
  newButtonPressed: {
    borderColor: colors.inkPrimary,
    borderWidth: 1,
  },
  newButtonText: {
    ...typography.ctaLabel,
    color: colors.obsidianGround,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  searchBox: {
    flex: 1,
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
  filterToggleButton: {
    minWidth: touchTargets.minimum,
    height: touchTargets.minimum,
    paddingHorizontal: spacing.md,
    borderRadius: radii.input,
    backgroundColor: colors.surfaceCard,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
  },
  filterCountText: {
    ...typography.micro,
    color: colors.obsidianGround,
    fontVariant: ['tabular-nums'],
  },
  filterStripWrapper: {
    flexGrow: 0,
  },
  filterStrip: {
    gap: spacing.sm,
    paddingVertical: 2,
  },
  filterChip: {
    minHeight: touchTargets.minimum,
    paddingHorizontal: spacing.md,
    borderRadius: radii.control,
    backgroundColor: colors.surfaceCard,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
  },
  filterChipText: {
    ...typography.meta,
    color: colors.inkSecondary,
  },
  equipmentChip: {
    minHeight: touchTargets.minimum,
    paddingHorizontal: spacing.md,
    borderRadius: radii.badge,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  equipmentChipText: {
    ...typography.micro,
    color: colors.inkSecondary,
  },
  activeFilterBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  activeFilterText: {
    ...typography.meta,
    color: colors.inkSecondary,
    fontVariant: ['tabular-nums'],
  },
  resetButton: {
    minHeight: touchTargets.minimum,
    paddingHorizontal: spacing.md,
    borderRadius: radii.badge,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  resetButtonText: {
    ...typography.micro,
    color: colors.inkPrimary,
  },
  listContent: {
    gap: spacing.sm,
    paddingBottom: spacing.bottomSafe,
  },
  exerciseCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surfaceCard,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    borderRadius: radii.card,
    paddingVertical: spacing.md,
    paddingLeft: spacing.md,
    paddingRight: spacing.sm,
    gap: spacing.xs,
  },
  cardMain: {
    flex: 1,
    gap: spacing.xs,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  exerciseName: {
    ...typography.bodyStrong,
    color: colors.inkPrimary,
    flexShrink: 1,
  },
  badgeText: {
    ...typography.micro,
    color: colors.inkSecondary,
  },
  muscleLine: {
    ...typography.meta,
  },
  primaryMuscleText: {
    color: colors.inkPrimary,
  },
  secondaryMuscleText: {
    color: colors.inkSecondary,
  },
  equipmentLine: {
    ...typography.meta,
    color: colors.inkSecondary,
  },
  cardActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  iconAction: {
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
  emptyCard: {
    backgroundColor: colors.surfaceCard,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    borderRadius: radii.card,
    padding: spacing.section,
    alignItems: 'center',
    gap: spacing.md,
    marginTop: spacing.card,
  },
  emptyTitle: {
    ...typography.screenTitle,
    color: colors.inkPrimary,
  },
  emptyCopy: {
    ...typography.body,
    color: colors.inkSecondary,
    textAlign: 'center',
  },
  emptyActions: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  emptySecondaryButton: {
    minHeight: touchTargets.minimum,
    paddingHorizontal: spacing.card,
    borderRadius: radii.control,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptySecondaryText: {
    ...typography.bodyStrong,
    color: colors.inkPrimary,
  },
  emptyPrimaryButton: {
    minHeight: touchTargets.minimum,
    paddingHorizontal: spacing.card,
    borderRadius: radii.control,
    backgroundColor: colors.crimsonPrimary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyPrimaryText: {
    ...typography.ctaLabel,
    color: colors.obsidianGround,
  },
});
