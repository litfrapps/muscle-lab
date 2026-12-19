import { useMemo, useState } from 'react';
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
import { Plus, Search, Star, X } from 'lucide-react-native';
import {
  BUILTIN_EXERCISES,
  MUSCLE_GROUPS,
  filterExercises,
} from '@/domain/exercises';
import type { Exercise, MuscleGroup } from '@/domain/types';
import { colors, radii, spacing, touchTargets, typography } from '@/theme/tokens';

interface ExercisePickerModalProps {
  visible: boolean;
  customExercises: readonly Exercise[];
  favoriteIds: readonly string[];
  onClose: () => void;
  onSelect: (exercise: Exercise) => void;
}

export function ExercisePickerModal({
  visible,
  customExercises,
  favoriteIds,
  onClose,
  onSelect,
}: ExercisePickerModalProps) {
  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={onClose}
    >
      {visible ? (
        <ExercisePickerContent
          customExercises={customExercises}
          favoriteIds={favoriteIds}
          onClose={onClose}
          onSelect={onSelect}
        />
      ) : null}
    </Modal>
  );
}

type PickerContentProps = Omit<ExercisePickerModalProps, 'visible'>;

function ExercisePickerContent({
  customExercises,
  favoriteIds,
  onClose,
  onSelect,
}: PickerContentProps) {
  const [query, setQuery] = useState('');
  const [selectedMuscle, setSelectedMuscle] = useState<MuscleGroup | null>(null);
  const [favoritesOnly, setFavoritesOnly] = useState(false);

  const favoriteSet = useMemo(() => new Set(favoriteIds), [favoriteIds]);
  const allActive = useMemo(
    () => [...customExercises, ...BUILTIN_EXERCISES],
    [customExercises]
  );

  const filtered = useMemo(
    () =>
      filterExercises(allActive, {
        query,
        muscleGroup: selectedMuscle,
        favoritesOnly,
        favoriteIds: favoriteSet,
      }),
    [allActive, query, selectedMuscle, favoritesOnly, favoriteSet]
  );

  return (
    <KeyboardAvoidingView
      style={styles.backdrop}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={styles.sheet}>
        <View style={styles.header}>
          <Text style={styles.title}>ADD EXERCISE</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close Exercise Picker"
            onPress={onClose}
            style={({ pressed }) => [
              styles.closeButton,
              pressed && styles.pressedSurface,
            ]}
          >
            <X color={colors.inkPrimary} size={20} strokeWidth={2} />
          </Pressable>
        </View>

        <View style={styles.controls}>
          <View style={styles.searchBox}>
            <Search color={colors.inkSecondary} size={18} strokeWidth={2} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Search exercises or aliases (e.g. bench, rdl)"
              placeholderTextColor={colors.inkSecondary}
              style={styles.searchInput}
              autoFocus
              autoCorrect={false}
              returnKeyType="search"
              accessibilityLabel="Search Exercises to Add"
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
              onPress={() => setFavoritesOnly((prev) => !prev)}
              style={[
                styles.chip,
                favoritesOnly && styles.favoriteChipActive,
              ]}
            >
              <Star
                color={favoritesOnly ? colors.prGold : colors.inkSecondary}
                fill={favoritesOnly ? colors.prGold : 'none'}
                size={14}
                strokeWidth={2}
              />
              <Text
                style={[
                  styles.chipText,
                  favoritesOnly && styles.chipTextSelected,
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
                styles.chip,
                selectedMuscle === null && styles.chipActive,
              ]}
            >
              <Text
                style={[
                  styles.chipText,
                  selectedMuscle === null && styles.chipTextSelected,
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
                  onPress={() =>
                    setSelectedMuscle((prev) => (prev === muscle ? null : muscle))
                  }
                  style={[styles.chip, selected && styles.chipActive]}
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
          </ScrollView>
        </View>

        <FlatList
          data={filtered}
          keyExtractor={(item) => item.id}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.listContent}
          initialNumToRender={20}
          maxToRenderPerBatch={20}
          windowSize={9}
          renderItem={({ item }) => {
            const isFav = favoriteSet.has(item.id);
            return (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Add ${item.name}`}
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
                  <Plus color={colors.inkPrimary} size={18} strokeWidth={2.2} />
                </View>
              </Pressable>
            );
          }}
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <Text style={styles.emptyText}>
                No matching Exercises. Try clearing filters or creating a Custom Exercise on the Exercises tab.
              </Text>
            </View>
          }
        />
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
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.card,
    paddingVertical: spacing.md,
    backgroundColor: colors.surfaceRecessed,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle,
  },
  title: {
    ...typography.screenTitle,
    color: colors.inkPrimary,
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
  chipActive: {
    backgroundColor: colors.crimsonWell,
    borderColor: colors.crimsonPrimary,
  },
  favoriteChipActive: {
    backgroundColor: colors.prGoldWell,
    borderColor: colors.prGold,
  },
  chipText: {
    ...typography.meta,
    color: colors.inkSecondary,
  },
  chipTextSelected: {
    color: colors.inkPrimary,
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
  },
  emptyText: {
    ...typography.body,
    color: colors.inkSecondary,
    textAlign: 'center',
  },
});
