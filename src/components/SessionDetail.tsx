import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Keyboard,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Check, Pencil } from 'lucide-react-native';
import { AnimatedDialogCard, AnimatedScrim } from '@/components/Motion';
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
  formatElapsedDuration,
  normalizeSessionName,
  sessionAutoTitle,
  sessionDisplayTitle,
} from '@/domain/sessions';
import { colors, radii, spacing, touchTargets, typography } from '@/theme/tokens';
import {
  Action,
  AlertDialog,
  ConfirmDialog,
  RenameSessionDialog,
  ui,
  Sheet,
} from './Controls';
import { triggerLightHaptic, triggerWarningHaptic } from '@/utils/haptics';
import { SaveRoutine } from './Routines';
import {
  SET_CATEGORY_OPTIONS,
  SetRow,
  type SetRowModalHost,
} from './SetRow';
import { ExercisePickerModal } from './ExercisePickerModal';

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
  const { refreshActiveSession, settings } = useActiveSession();
  const [draft, edit] = useState(session);
  const [editing, setEditing] = useState(false);
  const [deleting, confirm] = useState(false);
  const [picker, pick] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [savingName, setSavingName] = useState(false);
  const [renameError, setRenameError] = useState('');
  const [favoriteIds, setFavoriteIds] = useState<string[]>([]);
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
      title={editing ? 'Edit Session' : 'Completed Session'}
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
      <Text style={ui.meta}>
        {new Date(session.startedAt).toLocaleString()}
        {session.durationSeconds !== null
          ? ` · ${formatElapsedDuration(session.durationSeconds)}`
          : ''}
      </Text>
      {editing ? (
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
      ) : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Rename session, currently ${displayTitle}`}
          hitSlop={6}
          onPress={() => {
            setRenameError('');
            setRenaming(true);
          }}
          style={({ pressed }) => [
            styles.titleRow,
            pressed && styles.titleRowPressed,
          ]}
        >
          <Text style={[ui.label, styles.titleText]}>{displayTitle}</Text>
          <Pencil color={colors.inkMuted} size={14} strokeWidth={2} />
        </Pressable>
      )}
      {entries.map((entry) => (
        <View key={entry.id} style={ui.stack}>
          <Text style={ui.label}>
            {entry.exerciseName} · {entry.unit}
          </Text>
          {editing ? (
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
          ) : (
            !!entry.note?.trim() && <Text style={ui.meta}>{entry.note}</Text>
          )}
          {entry.sets.map((set) =>
            editing ? (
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
            ) : (
              <Text key={set.id} style={ui.body}>
                {set.setOrder} · {set.weight} {entry.unit} × {set.reps} ·{' '}
                {set.category}
              </Text>
            )
          )}
          {editing && (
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
          )}
        </View>
      ))}
      {editing ? (
        <>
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
          <Action
            label="Edit Session"
            primary
            onPress={() => setEditing(true)}
          />
          <SaveRoutine session={draft} />
          <Action
            label="Delete Session"
            onPress={() => {
              triggerWarningHaptic(settings.hapticsEnabled);
              setError('');
              confirm(true);
            }}
          />
        </>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    minHeight: touchTargets.minimum,
    alignSelf: 'flex-start',
    maxWidth: '100%',
  },
  titleRowPressed: {
    opacity: 0.72,
  },
  titleText: {
    flexShrink: 1,
  },
  titleField: {
    gap: spacing.xs,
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
