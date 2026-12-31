import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Keyboard,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  Check,
  ChevronDown,
  FileText,
  Pencil,
  Trophy,
  X,
} from 'lucide-react-native';
import {
  AnimatedDialogCard,
  AnimatedScrim,
  PressScale,
} from '@/components/Motion';
import { useActiveSession } from '@/data/ActiveSessionProvider';
import { useRepository } from '@/data/RepositoryProvider';
import type {
  Exercise,
  Session,
  ExerciseEntry,
  SessionSet,
  SetCategory,
} from '@/domain/types';
import { isBodyweightExercise } from '@/domain/exercises';
import {
  formatCompactDuration,
  normalizeSessionName,
  sessionAutoTitle,
  sessionDisplayTitle,
} from '@/domain/sessions';
import {
  focusLevel,
  formatSessionSetValue,
  sessionDetailSummary,
  sessionPRsByHistory,
  type SessionMuscleShareGroup,
} from '@/domain/volume';
import {
  colors,
  fonts,
  radii,
  spacing,
  touchTargets,
  typography,
} from '@/theme/tokens';
import {
  Action,
  AlertDialog,
  ConfirmDialog,
  RenameSessionDialog,
  ui,
  Sheet,
} from './Controls';
import {
  triggerLightHaptic,
  triggerSelectionHaptic,
  triggerWarningHaptic,
} from '@/utils/haptics';
import { SaveRoutine } from './Routines';
import {
  SET_CATEGORY_OPTIONS,
  SetRow,
  type SetRowModalHost,
} from './SetRow';
import { ExercisePickerModal } from './ExercisePickerModal';

function muscleShareColor(
  group: SessionMuscleShareGroup,
  share: number
): string {
  if (group === 'Unmapped') return colors.noDirectSets;
  switch (focusLevel(share)) {
    case 'High':
      return colors.crimsonPrimary;
    case 'Moderate':
      return colors.moderateFocus;
    case 'Light':
      return colors.lightFocus;
    default:
      return colors.noDirectSets;
  }
}

function formatSessionTimestamp(
  startedAt: string,
  durationSeconds: number | null
): string {
  const parsed = new Date(startedAt);
  const parts: string[] = [];
  if (!Number.isNaN(parsed.getTime())) {
    parts.push(
      parsed.toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      })
    );
    parts.push(
      parsed.toLocaleTimeString(undefined, {
        hour: 'numeric',
        minute: '2-digit',
      })
    );
  } else if (startedAt) {
    parts.push(startedAt);
  }
  if (durationSeconds !== null) {
    parts.push(formatCompactDuration(durationSeconds));
  }
  return parts.join(' · ');
}

function formatTonnageValue(value: number): string {
  return value.toLocaleString(undefined, { maximumFractionDigits: 1 });
}

function blank(entryId: string, n: number): SessionSet {
  return {
    id: 'set-' + Date.now() + '-' + n,
    exerciseEntryId: entryId,
    setOrder: n,
    weight: null,
    reps: null,
    completed: false,
    category: 'working',
  };
}

export function SessionDetail({
  session,
  catalog,
  close,
}: {
  session: Session;
  catalog: Map<string, Exercise>;
  close: () => void;
}) {
  const { repository } = useRepository();
  const { completedSessions, refreshActiveSession, settings } =
    useActiveSession();
  const [draft, edit] = useState(session);
  const [editing, setEditing] = useState(false);
  const [deleting, confirm] = useState(false);
  const [picker, pick] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [savingName, setSavingName] = useState(false);
  const [renameError, setRenameError] = useState('');
  const [favoriteIds, setFavoriteIds] = useState<string[]>([]);
  const [collapsedIds, setCollapsedIds] = useState<ReadonlySet<string>>(
    () => new Set()
  );
  const [error, setError] = useState('');
  const [committing, setCommitting] = useState(false);
  const committingRef = useRef(false);
  const [categoryOverlay, setCategoryOverlay] = useState<{
    setOrder: number;
    category: SetCategory;
    onSelect: (next: SetCategory) => void;
  } | null>(null);
  const [typoOverlay, setTypoOverlay] = useState<{
    reps: number;
    onFix: () => void;
    onKeep: () => void;
  } | null>(null);

  const setModalHost = useMemo<SetRowModalHost>(
    () => ({
      openCategory: (opts) => setCategoryOverlay(opts),
      openTypoGuard: (opts) => setTypoOverlay(opts),
    }),
    []
  );

  const autoTitle = sessionAutoTitle(draft, catalog);
  const displayTitle = sessionDisplayTitle(draft, catalog);
  const prIndex = useMemo(
    () => sessionPRsByHistory(completedSessions, catalog),
    [completedSessions, catalog]
  );
  const summary = useMemo(
    () =>
      editing
        ? null
        : sessionDetailSummary(
            draft,
            completedSessions,
            catalog,
            settings.preferredUnit,
            prIndex
          ),
    [editing, draft, completedSessions, catalog, settings.preferredUnit, prIndex]
  );
  const timestampLine = useMemo(
    () => formatSessionTimestamp(draft.startedAt, draft.durationSeconds),
    [draft.startedAt, draft.durationSeconds]
  );

  useEffect(() => {
    let active = true;
    void repository
      .getFavoriteExerciseIds()
      .then((ids) => {
        if (active) setFavoriteIds(ids);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [repository]);
  const { entries } = draft;
  const allExpanded = entries.every((entry) => !collapsedIds.has(entry.id));
  const allCollapsed =
    entries.length > 0 && entries.every((entry) => collapsedIds.has(entry.id));

  function toggleEntry(entryId: string) {
    triggerSelectionHaptic(settings.hapticsEnabled);
    setCollapsedIds((prev) => {
      const next = new Set(prev);
      if (next.has(entryId)) next.delete(entryId);
      else next.add(entryId);
      return next;
    });
  }

  function setFocusMode(mode: 'detailed' | 'compact') {
    triggerSelectionHaptic(settings.hapticsEnabled);
    setCollapsedIds(
      mode === 'detailed'
        ? new Set()
        : new Set(entries.map((entry) => entry.id))
    );
  }
  function replace(entry: ExerciseEntry) {
    edit({
      ...draft,
      entries: entries.map((e) => (entry.id === e.id ? entry : e)),
    });
  }
  async function commit() {
    if (committingRef.current) return;
    committingRef.current = true;
    setCommitting(true);
    try {
      if (deleting) await repository.deleteCompletedSession(session.id);
      else await repository.editCompletedSession(draft);
      await refreshActiveSession();
      close();
    } catch (e) {
      Keyboard.dismiss();
      triggerWarningHaptic(settings.hapticsEnabled);
      setError(e instanceof Error ? e.message : 'Unable to update Session.');
    } finally {
      committingRef.current = false;
      setCommitting(false);
    }
  }
  async function handleQuickRename(nextName: string) {
    if (savingName) return;
    setSavingName(true);
    setRenameError('');
    try {
      const saved = await repository.editCompletedSession({
        ...draft,
        routineName: normalizeSessionName(nextName),
      });
      edit(saved);
      await refreshActiveSession();
      setRenaming(false);
      triggerLightHaptic(settings.hapticsEnabled);
    } catch (e) {
      triggerWarningHaptic(settings.hapticsEnabled);
      setRenameError(
        e instanceof Error ? e.message : 'Unable to rename Session.'
      );
    } finally {
      setSavingName(false);
    }
  }
  if (picker)
    return (
      <ExercisePickerModal
        visible
        favoriteIds={favoriteIds}
        customExercises={Array.from(catalog.values()).filter(
          (e) => e.isCustom && !e.archivedAt
        )}
        deletedBuiltinIds={Array.from(catalog.values())
          .filter((e) => !e.isCustom && e.archivedAt)
          .map((e) => e.id)}
        onClose={() => pick(false)}
        onSelect={(exercise) => {
          const id = 'entry-' + Date.now();
          edit({
            ...draft,
            entries: [
              ...entries,
              {
                id,
                sessionId: session.id,
                exerciseId: exercise.id,
                exerciseName: exercise.name,
                sets: [blank(id, 1)],
                unit: settings.preferredUnit,
                entryOrder: entries.length,
              },
            ],
          });
          pick(false);
        }}
      />
    );
  if (deleting)
    return (
      <ConfirmDialog
        visible
        title="Delete this Completed Session?"
        message="This permanently removes its Exercise Entries and Sets."
        confirmLabel={committing ? 'Deleting...' : 'Delete Session'}
        confirmAccessibilityLabel="Confirm deletion"
        disabled={committing}
        error={error || undefined}
        onCancel={() => {
          if (committing) return;
          setError('');
          confirm(false);
        }}
        onConfirm={() => void commit()}
      />
    );
  return (
    <Sheet
      title={editing ? 'Edit Session' : displayTitle}
      header={
        editing ? undefined : (
          <View style={styles.viewHeader}>
            <View style={styles.viewHeaderCopy}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Rename session, currently ${displayTitle}`}
                hitSlop={4}
                onPress={() => {
                  setRenameError('');
                  setRenaming(true);
                }}
                style={({ pressed }) => [
                  styles.titleRow,
                  pressed && styles.titleRowPressed,
                ]}
              >
                <Text style={styles.viewTitleText} numberOfLines={2}>
                  {displayTitle}
                </Text>
                <Pencil
                  color={colors.inkSecondary}
                  size={14}
                  strokeWidth={2}
                />
              </Pressable>
              {timestampLine ? (
                <Text style={styles.timestampText} numberOfLines={1}>
                  {timestampLine}
                </Text>
              ) : null}
            </View>
            <PressScale
              scaleDown={0.93}
              accessibilityRole="button"
              accessibilityLabel="Close session details"
              onPress={close}
              style={({ pressed }) => [
                styles.closeButton,
                pressed && styles.closeButtonPressed,
              ]}
            >
              <X color={colors.inkPrimary} size={18} strokeWidth={2.2} />
            </PressScale>
          </View>
        )
      }
      close={
        typoOverlay
          ? () => {
              typoOverlay.onFix();
              setTypoOverlay(null);
            }
          : categoryOverlay
            ? () => setCategoryOverlay(null)
            : error
              ? () => setError('')
              : renaming
                ? () => {
                    if (!savingName) {
                      setRenameError('');
                      setRenaming(false);
                    }
                  }
                : close
      }
      overlay={
        <>
          {categoryOverlay ? (
            <View style={[ui.dialogOverlayAnimated, StyleSheet.absoluteFill]}>
              <AnimatedScrim
                accessibilityLabel="Close set type menu"
                onPress={() => setCategoryOverlay(null)}
              />
              <AnimatedDialogCard style={ui.dialog}>
                <View style={styles.catHeader}>
                  <Text style={ui.title}>SET TYPE</Text>
                  <Text style={ui.meta}>Set #{categoryOverlay.setOrder}</Text>
                </View>
                {SET_CATEGORY_OPTIONS.map((option) => {
                  const selected = option.id === categoryOverlay.category;
                  const badgeText =
                    option.badge ?? String(categoryOverlay.setOrder);
                  return (
                    <Pressable
                      key={option.id}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: selected }}
                      accessibilityLabel={`${option.label}: ${option.description}`}
                      onPress={() => {
                        categoryOverlay.onSelect(option.id);
                        setCategoryOverlay(null);
                      }}
                      style={({ pressed }) => [
                        styles.catItem,
                        selected && styles.catItemSelected,
                        pressed && styles.catItemPressed,
                      ]}
                    >
                      <View style={styles.catBadge}>
                        <Text
                          style={[
                            styles.catBadgeText,
                            option.id === 'warmup' && {
                              color: colors.warmupAmber,
                            },
                            option.id === 'failure' && {
                              color: colors.failureOrange,
                            },
                            option.id === 'dropset' && {
                              color: colors.dropsetViolet,
                            },
                          ]}
                        >
                          {badgeText}
                        </Text>
                      </View>
                      <View style={styles.catCopy}>
                        <View style={styles.catLabelRow}>
                          <Text style={ui.label}>{option.label}</Text>
                          {selected ? (
                            <Check
                              color={colors.crimsonPrimary}
                              size={14}
                              strokeWidth={2.8}
                            />
                          ) : null}
                        </View>
                        <Text style={ui.meta}>{option.description}</Text>
                      </View>
                    </Pressable>
                  );
                })}
              </AnimatedDialogCard>
            </View>
          ) : null}
          <ConfirmDialog
            withinModal
            visible={typoOverlay !== null}
            title="Rep-Typo Guard"
            message={`${typoOverlay?.reps ?? 0} reps is unusually high for this Set. Keep this count?`}
            cancelLabel="Fix reps"
            confirmLabel="Keep reps"
            onCancel={() => {
              typoOverlay?.onFix();
              setTypoOverlay(null);
            }}
            onConfirm={() => {
              typoOverlay?.onKeep();
              setTypoOverlay(null);
            }}
          />
          <RenameSessionDialog
            withinModal
            visible={renaming}
            initialValue={draft.routineName ?? ''}
            autoTitle={autoTitle}
            error={renameError || undefined}
            saving={savingName}
            onCancel={() => {
              setRenameError('');
              setRenaming(false);
            }}
            onSave={(value) => void handleQuickRename(value)}
          />
          <AlertDialog
            withinModal
            visible={Boolean(error)}
            title="Can't Save Session"
            message={error}
            onDismiss={() => setError('')}
          />
        </>
      }
    >
      {editing || !summary ? (
        <>
          {timestampLine ? <Text style={ui.meta}>{timestampLine}</Text> : null}
          <View style={styles.titleField}>
            <Text style={ui.meta}>Session title (blank uses {autoTitle})</Text>
            <TextInput
              accessibilityLabel="Session title"
              maxLength={80}
              placeholder={autoTitle}
              placeholderTextColor={colors.inkMuted}
              style={ui.input}
              value={draft.routineName ?? ''}
              onChangeText={(routineName) => edit({ ...draft, routineName })}
            />
          </View>
          {entries.map((entry) => (
            <View key={entry.id} style={ui.stack}>
              <Text style={ui.label}>
                {entry.exerciseName} · {entry.unit}
              </Text>
              <TextInput
                accessibilityLabel={`${entry.exerciseName} note`}
                placeholder="Add exercise note..."
                placeholderTextColor={colors.inkSecondary}
                multiline
                style={ui.input}
                value={entry.note ?? ''}
                onChangeText={(note) => {
                  const { note: _prevNote, ...rest } = entry;
                  replace(note.length > 0 ? { ...rest, note } : rest);
                }}
              />
              {entry.sets.map((set) => (
                <SetRow
                  key={set.id}
                  sets={entry.sets}
                  set={set}
                  unit={entry.unit}
                  isBodyweight={isBodyweightExercise(
                    catalog.get(entry.exerciseId) ?? {
                      id: entry.exerciseId,
                      name: entry.exerciseName,
                    }
                  )}
                  modalHost={setModalHost}
                  onUpdate={async (id, patch) =>
                    replace({
                      ...entry,
                      sets: entry.sets.map((s) =>
                        s.id === id ? { ...s, ...patch } : s
                      ),
                    })
                  }
                  onDelete={async (id) =>
                    replace({
                      ...entry,
                      sets: entry.sets
                        .filter((s) => s.id !== id)
                        .map((s, i) => ({ ...s, setOrder: i + 1 })),
                    })
                  }
                />
              ))}
              <View style={ui.line}>
                <Action
                  label="Add Set"
                  onPress={() =>
                    replace({
                      ...entry,
                      sets: [
                        ...entry.sets,
                        blank(entry.id, entry.sets.length + 1),
                      ],
                    })
                  }
                />
                <Action
                  label="Remove Exercise"
                  onPress={() =>
                    edit({
                      ...draft,
                      entries: entries.filter((e) => e !== entry),
                    })
                  }
                />
              </View>
            </View>
          ))}
          <Action label="Add Exercise" onPress={() => pick(true)} />
          <Action
            label={committing ? 'Saving...' : 'Save changes'}
            primary
            disabled={committing}
            onPress={() => void commit()}
          />
        </>
      ) : (
        <>
          <View style={styles.heroCard}>
            <View style={styles.heroTopRow}>
              <View style={styles.heroPrimaryStat}>
                <Text style={styles.heroLabel}>
                  {summary.volume > 0
                    ? 'TOTAL WORKING VOLUME'
                    : summary.workingSets > 0
                      ? 'WORKING SETS'
                      : 'EXERCISES LOGGED'}
                </Text>
                <View style={styles.heroValueRow}>
                  <Text
                    style={styles.heroValue}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.75}
                  >
                    {summary.volume > 0
                      ? formatTonnageValue(summary.volume)
                      : summary.workingSets > 0
                        ? String(summary.workingSets)
                        : String(summary.exerciseCount)}
                  </Text>
                  {summary.volume > 0 ? (
                    <Text style={styles.heroUnit}>
                      {settings.preferredUnit}
                    </Text>
                  ) : summary.workingSets > 0 ? (
                    <Text style={styles.heroUnit}>
                      {summary.workingSets === 1 ? 'set' : 'sets'}
                    </Text>
                  ) : null}
                </View>
              </View>

              <View style={styles.heroSideStats}>
                {summary.volume > 0 ? (
                  <Text style={styles.heroSidePrimary}>
                    {summary.workingSets} working{' '}
                    {summary.workingSets === 1 ? 'set' : 'sets'}
                  </Text>
                ) : null}
                <Text style={styles.heroSideSecondary}>
                  {summary.exerciseCount}{' '}
                  {summary.exerciseCount === 1 ? 'exercise' : 'exercises'}
                </Text>
                {summary.prs.length > 0 ? (
                  <View style={styles.heroPrRow}>
                    <Trophy
                      color={colors.prGold}
                      size={12}
                      strokeWidth={2.2}
                    />
                    <Text style={styles.heroPrText}>
                      {summary.prs.length}{' '}
                      {summary.prs.length === 1 ? 'PR' : 'PRs'}
                    </Text>
                  </View>
                ) : null}
              </View>
            </View>

            {summary.muscleShares.length > 0 ? (
              <View style={styles.muscleBlock}>
                <View style={styles.muscleBarTrack}>
                  {summary.muscleShares.map((item) => (
                    <View
                      key={item.group}
                      style={[
                        styles.muscleBarSegment,
                        {
                          flex: Math.max(item.directSets, 0.5),
                          backgroundColor: muscleShareColor(
                            item.group,
                            item.share
                          ),
                        },
                      ]}
                    />
                  ))}
                </View>
                <View style={styles.muscleLegend}>
                  {summary.muscleShares.map((item) => (
                    <View key={item.group} style={styles.muscleLegendItem}>
                      <View
                        style={[
                          styles.muscleSwatch,
                          {
                            backgroundColor: muscleShareColor(
                              item.group,
                              item.share
                            ),
                          },
                        ]}
                      />
                      <Text style={styles.muscleLegendText}>
                        {item.group} {Math.round(item.share * 100)}%
                      </Text>
                    </View>
                  ))}
                </View>
              </View>
            ) : null}
          </View>

          {entries.length > 0 ? (
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.sectionHeading}>EXERCISES</Text>
              <View
                style={styles.modeSwitch}
                accessibilityRole="tablist"
                accessibilityLabel="Exercise detail view"
              >
                <Pressable
                  accessibilityRole="tab"
                  accessibilityState={{ selected: allExpanded }}
                  hitSlop={6}
                  onPress={() => setFocusMode('detailed')}
                  style={[
                    styles.modeOption,
                    allExpanded && styles.modeOptionActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.modeOptionText,
                      allExpanded && styles.modeOptionTextActive,
                    ]}
                  >
                    Detailed
                  </Text>
                </Pressable>
                <Pressable
                  accessibilityRole="tab"
                  accessibilityState={{ selected: allCollapsed }}
                  hitSlop={6}
                  onPress={() => setFocusMode('compact')}
                  style={[
                    styles.modeOption,
                    allCollapsed && styles.modeOptionActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.modeOptionText,
                      allCollapsed && styles.modeOptionTextActive,
                    ]}
                  >
                    Compact
                  </Text>
                </Pressable>
              </View>
            </View>
          ) : null}

          {entries.length === 0 ? (
            <View style={styles.emptyCard}>
              <Text style={ui.meta}>
                No exercises logged in this session.
              </Text>
            </View>
          ) : (
            <View style={styles.exerciseList}>
              {entries.map((entry) => {
                const entrySummary = summary.byEntryId.get(entry.id);
                const isBodyweight = entrySummary?.isBodyweight ?? false;
                const expanded = !collapsedIds.has(entry.id);
                const workingCount = entrySummary?.workingSets ?? 0;
                const warmupCount = entrySummary?.warmupSets ?? 0;
                const topSetLabel = entrySummary?.topSetLabel ?? null;
                let workingIndex = 0;

                return (
                  <View key={entry.id} style={styles.exerciseModule}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityState={{ expanded }}
                      accessibilityLabel={`${entry.exerciseName}${topSetLabel ? `, top set ${topSetLabel}` : ''}, ${expanded ? 'collapse sets' : 'expand sets'}`}
                      onPress={() => toggleEntry(entry.id)}
                      style={({ pressed }) => [
                        styles.exerciseHeader,
                        pressed && styles.exerciseHeaderPressed,
                      ]}
                    >
                      <View style={styles.exerciseHeaderCopy}>
                        <View style={styles.exerciseTitleRow}>
                          <Text
                            style={styles.exerciseName}
                            numberOfLines={2}
                          >
                            {entry.exerciseName}
                          </Text>
                          {entrySummary?.hasPR ? (
                            <Trophy
                              color={colors.prGold}
                              size={13}
                              strokeWidth={2.2}
                            />
                          ) : null}
                        </View>
                        <Text style={styles.exerciseSub} numberOfLines={1}>
                          {topSetLabel ? (
                            <>
                              Top{' '}
                              <Text style={styles.exerciseSubStrong}>
                                {topSetLabel}
                              </Text>
                              {' · '}
                              {workingCount} working
                            </>
                          ) : warmupCount > 0 ? (
                            `${warmupCount} ${warmupCount === 1 ? 'warmup' : 'warmups'}`
                          ) : (
                            `${entry.sets.length} ${entry.sets.length === 1 ? 'set' : 'sets'}`
                          )}
                        </Text>
                      </View>
                      <ChevronDown
                        color={colors.inkSecondary}
                        size={16}
                        strokeWidth={2.2}
                        style={
                          expanded ? styles.chevronExpanded : undefined
                        }
                      />
                    </Pressable>

                    {expanded ? (
                      <View style={styles.exerciseBody}>
                        {entry.note?.trim() ? (
                          <View style={styles.noteBox}>
                            <FileText
                              color={colors.inkSecondary}
                              size={13}
                              strokeWidth={2}
                              style={styles.noteIcon}
                            />
                            <Text style={styles.noteText}>
                              {entry.note.trim()}
                            </Text>
                          </View>
                        ) : null}

                        <View style={styles.setList}>
                          {entry.sets.map((set, idx) => {
                            const isWarmup = set.category === 'warmup';
                            if (!isWarmup) workingIndex += 1;
                            const showWarmupDivider =
                              idx > 0 &&
                              entry.sets[idx - 1].category === 'warmup' &&
                              !isWarmup;
                            const pr = summary.prBySetId.get(set.id);
                            const badgeLabel =
                              set.category === 'warmup'
                                ? 'W'
                                : set.category === 'failure'
                                  ? 'F'
                                  : set.category === 'dropset'
                                    ? 'D'
                                    : String(workingIndex);
                            const badgeColor =
                              set.category === 'warmup'
                                ? colors.warmupAmber
                                : set.category === 'failure'
                                  ? colors.failureOrange
                                  : set.category === 'dropset'
                                    ? colors.dropsetViolet
                                    : colors.inkSecondary;

                            return (
                              <View key={set.id}>
                                {showWarmupDivider ? (
                                  <View style={styles.setDivider} />
                                ) : null}
                                <View style={styles.setRow}>
                                  <View style={styles.setLeft}>
                                    <Text
                                      style={[
                                        styles.setIndex,
                                        { color: badgeColor },
                                      ]}
                                    >
                                      {badgeLabel}
                                    </Text>
                                    <Text
                                      style={
                                        isWarmup
                                          ? styles.setValueWarmup
                                          : styles.setValueWorking
                                      }
                                    >
                                      {formatSessionSetValue(
                                        set,
                                        entry.unit,
                                        isBodyweight
                                      )}
                                    </Text>
                                  </View>

                                  <View style={styles.setRight}>
                                    {set.category === 'warmup' ? (
                                      <Text style={styles.setTagMuted}>
                                        Warmup
                                      </Text>
                                    ) : set.category === 'failure' ? (
                                      <Text style={styles.setTagFailure}>
                                        Failure
                                      </Text>
                                    ) : set.category === 'dropset' ? (
                                      <Text style={styles.setTagDropset}>
                                        Dropset
                                      </Text>
                                    ) : null}
                                    {pr ? (
                                      <View style={styles.prTag}>
                                        <Trophy
                                          color={colors.prGold}
                                          size={11}
                                          strokeWidth={2.2}
                                        />
                                        <Text style={styles.prTagText}>PR</Text>
                                      </View>
                                    ) : null}
                                  </View>
                                </View>
                              </View>
                            );
                          })}
                        </View>
                      </View>
                    ) : null}
                  </View>
                );
              })}
            </View>
          )}

          <View style={styles.footerActions}>
            <Action
              label="Edit Session"
              primary
              onPress={() => setEditing(true)}
            />
            <View style={styles.secondaryActionRow}>
              <SaveRoutine
                session={draft}
                label="Save Routine"
                style={styles.secondaryAction}
              />
              <Action
                label="Delete Session"
                danger
                style={styles.secondaryAction}
                onPress={() => {
                  triggerWarningHaptic(settings.hapticsEnabled);
                  setError('');
                  confirm(true);
                }}
              />
            </View>
          </View>
        </>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  viewHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  viewHeaderCopy: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: touchTargets.minimum,
    alignSelf: 'flex-start',
    maxWidth: '100%',
    marginVertical: -6,
  },
  titleRowPressed: {
    opacity: 0.72,
  },
  viewTitleText: {
    fontFamily: fonts.displayBold,
    fontSize: 26,
    lineHeight: 29,
    letterSpacing: 0.52,
    color: colors.inkPrimary,
    flexShrink: 1,
  },
  timestampText: {
    ...typography.meta,
    color: colors.inkSecondary,
    fontVariant: ['tabular-nums'],
  },
  closeButton: {
    width: touchTargets.minimum,
    height: touchTargets.minimum,
    borderRadius: radii.control,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  closeButtonPressed: {
    borderColor: colors.inkPrimary,
  },
  titleField: {
    gap: spacing.xs,
  },
  heroCard: {
    backgroundColor: colors.surfaceElevated,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    padding: spacing.card,
    gap: spacing.md,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  heroPrimaryStat: {
    flex: 1,
    minWidth: 0,
    gap: spacing.xs,
  },
  heroLabel: {
    ...typography.micro,
    color: colors.inkSecondary,
    textTransform: 'uppercase',
  },
  heroValueRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: spacing.xs,
  },
  heroValue: {
    ...typography.displayHero,
    color: colors.inkPrimary,
    flexShrink: 1,
  },
  heroUnit: {
    ...typography.bodyStrong,
    color: colors.inkSecondary,
  },
  heroSideStats: {
    alignItems: 'flex-end',
    gap: 2,
    flexShrink: 0,
  },
  heroSidePrimary: {
    ...typography.meta,
    fontFamily: fonts.bodySemiBold,
    color: colors.inkPrimary,
    fontVariant: ['tabular-nums'],
  },
  heroSideSecondary: {
    ...typography.meta,
    color: colors.inkSecondary,
    fontVariant: ['tabular-nums'],
  },
  heroPrRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginTop: 2,
  },
  heroPrText: {
    ...typography.micro,
    color: colors.prGold,
    fontVariant: ['tabular-nums'],
  },
  muscleBlock: {
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.borderSubtle,
    gap: spacing.sm,
  },
  muscleBarTrack: {
    height: 8,
    borderRadius: radii.bar,
    backgroundColor: colors.surfaceRecessed,
    overflow: 'hidden',
    flexDirection: 'row',
    gap: 2,
  },
  muscleBarSegment: {
    height: '100%',
  },
  muscleLegend: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: spacing.md,
    rowGap: spacing.xs,
  },
  muscleLegendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  muscleSwatch: {
    width: 8,
    height: 8,
    borderRadius: 2,
  },
  muscleLegendText: {
    ...typography.meta,
    color: colors.inkSecondary,
    fontVariant: ['tabular-nums'],
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  sectionHeading: {
    ...typography.sectionHeader,
    color: colors.inkSecondary,
  },
  modeSwitch: {
    flexDirection: 'row',
    backgroundColor: colors.surfaceRecessed,
    borderRadius: radii.input,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    padding: 2,
  },
  modeOption: {
    paddingHorizontal: 12,
    borderRadius: radii.badge,
    minHeight: touchTargets.minimum,
    justifyContent: 'center',
  },
  modeOptionActive: {
    backgroundColor: colors.surfaceInteractive,
  },
  modeOptionText: {
    ...typography.micro,
    color: colors.inkSecondary,
  },
  modeOptionTextActive: {
    color: colors.inkPrimary,
  },
  emptyCard: {
    backgroundColor: colors.surfaceRecessed,
    borderRadius: radii.control,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    padding: spacing.card,
    alignItems: 'center',
  },
  exerciseList: {
    gap: spacing.sm,
  },
  exerciseModule: {
    backgroundColor: colors.surfaceRecessed,
    borderRadius: radii.control,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    overflow: 'hidden',
  },
  exerciseHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    minHeight: touchTargets.minimum,
  },
  exerciseHeaderPressed: {
    backgroundColor: colors.surfaceInteractive,
  },
  exerciseHeaderCopy: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  exerciseTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  exerciseName: {
    ...typography.bodyStrong,
    color: colors.inkPrimary,
    flexShrink: 1,
  },
  exerciseSub: {
    ...typography.meta,
    color: colors.inkSecondary,
    fontVariant: ['tabular-nums'],
  },
  exerciseSubStrong: {
    fontFamily: fonts.bodySemiBold,
    color: colors.inkPrimary,
  },
  chevronExpanded: {
    transform: [{ rotate: '180deg' }],
  },
  exerciseBody: {
    borderTopWidth: 1,
    borderTopColor: colors.borderSubtle,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    paddingBottom: spacing.md,
    gap: spacing.sm,
  },
  noteBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
    backgroundColor: colors.surfaceCard,
    borderRadius: radii.input,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  noteIcon: {
    marginTop: 2,
    flexShrink: 0,
  },
  noteText: {
    ...typography.meta,
    color: colors.inkSecondary,
    flex: 1,
  },
  setList: {
    gap: 6,
  },
  setDivider: {
    height: 1,
    backgroundColor: colors.borderSubtle,
    marginBottom: 6,
  },
  setRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    minHeight: 24,
  },
  setLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    flex: 1,
    minWidth: 0,
  },
  setIndex: {
    width: 18,
    textAlign: 'center',
    fontFamily: fonts.bodyBold,
    fontSize: 12,
    lineHeight: 16,
    fontVariant: ['tabular-nums'],
  },
  setValueWarmup: {
    ...typography.body,
    fontSize: 13,
    color: colors.inkSecondary,
    fontVariant: ['tabular-nums'],
  },
  setValueWorking: {
    ...typography.bodyStrong,
    fontSize: 14,
    color: colors.inkPrimary,
    fontVariant: ['tabular-nums'],
  },
  setRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 0,
  },
  setTagMuted: {
    ...typography.meta,
    color: colors.inkSecondary,
  },
  setTagFailure: {
    ...typography.meta,
    color: colors.failureOrange,
  },
  setTagDropset: {
    ...typography.meta,
    color: colors.dropsetViolet,
  },
  prTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  prTagText: {
    ...typography.micro,
    color: colors.prGold,
  },
  footerActions: {
    gap: spacing.sm,
    paddingTop: spacing.xs,
  },
  secondaryActionRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  secondaryAction: {
    flex: 1,
  },
  catHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  catItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.sm,
    borderRadius: radii.input,
    minHeight: touchTargets.minimum,
  },
  catItemSelected: {
    backgroundColor: colors.surfaceCard,
  },
  catItemPressed: {
    backgroundColor: colors.surfaceInteractive,
  },
  catBadge: {
    width: 30,
    height: 30,
    borderRadius: radii.badge,
    backgroundColor: colors.surfaceRecessed,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  catBadgeText: {
    ...typography.numericInput,
    color: colors.inkPrimary,
  },
  catCopy: {
    flex: 1,
    gap: 2,
  },
  catLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
});
