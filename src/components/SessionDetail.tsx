import { useEffect, useState } from 'react';
import {
  Keyboard,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Pencil } from 'lucide-react-native';
import { useActiveSession } from '@/data/ActiveSessionProvider';
import { useRepository } from '@/data/RepositoryProvider';
import type {
  Exercise,
  Session,
  ExerciseEntry,
  SessionSet,
} from '@/domain/types';
import {
  formatElapsedDuration,
  normalizeSessionName,
  sessionAutoTitle,
  sessionDisplayTitle,
} from '@/domain/sessions';
import { colors, spacing, touchTargets } from '@/theme/tokens';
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
import { SetRow } from './SetRow';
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
    try {
      if (deleting) await repository.deleteCompletedSession(session.id);
      else await repository.editCompletedSession(draft);
      await refreshActiveSession();
      close();
    } catch (e) {
      Keyboard.dismiss();
      triggerWarningHaptic(settings.hapticsEnabled);
      setError(e instanceof Error ? e.message : 'Unable to update Session.');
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
        confirmLabel="Delete Session"
        confirmAccessibilityLabel="Confirm deletion"
        error={error || undefined}
        onCancel={() => {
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
        error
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
                isBodyweight={!!catalog.get(entry.exerciseId)?.isBodyweight}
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
          <Action label="Save changes" primary onPress={() => void commit()} />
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
});
