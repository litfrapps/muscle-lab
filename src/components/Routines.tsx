import { colors } from '@/theme/tokens';
import { useState, useCallback } from 'react';
import { Text, TextInput, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import {
  fromSession,
  STARTER_TEMPLATES,
  type Routine,
} from '@/domain/routines';
import type { Session, Exercise } from '@/domain/types';
import { useRepository } from '@/data/RepositoryProvider';
import { useActiveSession } from '@/data/ActiveSessionProvider';
import { Action, Sheet, ui } from './Controls';
import { SurfaceCard } from './ScreenShell';
import { ExercisePickerModal } from './ExercisePickerModal';

export function SaveRoutine({
  session,
  onSaved,
}: {
  session: Session;
  onSaved?: () => void;
}) {
  const { repository } = useRepository();
  const [message, setMessage] = useState('');
  if (!session.entries.length) return null;
  return (
    <Action
      label={message || 'Save as Routine'}
      disabled={message === 'Routine saved'}
      onPress={() => {
        void repository
          .saveRoutine(fromSession(session))
          .then(() => {
            setMessage('Routine saved');
            onSaved?.();
          })
          .catch(() => setMessage('Retry saving Routine'));
      }}
    />
  );
}

export function Routines({
  customExercises,
  favoriteIds,
}: {
  customExercises: Exercise[];
  favoriteIds: string[];
}) {
  const { repository } = useRepository();
  const { setActiveSession, dismissLastCompleted, lastCompletedSession } =
    useActiveSession();
  const [list, setList] = useState<Routine[]>([]);
  const [draft, edit] = useState<Routine | null>(null);
  const [remove, setRemove] = useState<Routine | null>(null);
  const [picker, showPicker] = useState(false);
  const [error, setError] = useState('');
  const reload = useCallback(
    () => repository.listRoutines().then(setList),
    [repository]
  );
  useFocusEffect(
    useCallback(() => {
      void reload().catch(() => setError('Unable to load Routines.'));
    }, [reload])
  );
  async function run(fn: () => Promise<unknown>) {
    try {
      setError('');
      await fn();
      edit(null);
      setRemove(null);
      await reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to save changes.');
    }
  }
  function card(r: Routine, template: boolean) {
    return (
      <SurfaceCard key={r.id} label={r.name}>
        <Text style={ui.meta}>
          {r.items.map((i) => i.target + ' × ' + i.exerciseName).join('  ·  ')}
        </Text>
        <View style={ui.line}>
          <Action
            label="Start"
            hint={'Start ' + r.name}
            primary
            onPress={() =>
              void run(async () => {
                const s = await repository.startActiveSession({ routine: r });
                dismissLastCompleted();
                setActiveSession(s);
              })
            }
          />
          <Action
            label="Duplicate"
            hint={'Duplicate ' + r.name}
            onPress={() => edit({ ...r, id: '', name: r.name + ' copy' })}
          />
          {!template && (
            <>
              <Action
                label="Edit"
                hint={'Edit ' + r.name}
                onPress={() => edit(r)}
              />
              <Action
                label="Delete"
                hint={'Delete ' + r.name}
                onPress={() => setRemove(r)}
              />
            </>
          )}
        </View>
      </SurfaceCard>
    );
  }
  const warning = error ? (
    <Text accessibilityRole="alert" style={ui.body}>
      {error}
    </Text>
  ) : null;
  return (
    <>
      {lastCompletedSession && (
        <SaveRoutine
          onSaved={() =>
            void reload().catch(() => setError('Unable to load Routines.'))
          }
          key={lastCompletedSession.id}
          session={lastCompletedSession}
        />
      )}
      <View style={ui.line}>
        <Text style={[ui.title, { flex: 1 }]}>Routines</Text>
        <Action
          label="New Routine"
          onPress={() => edit({ id: '', name: '', items: [] })}
        />
      </View>
      {warning}
      {list.map((r) => card(r, false))}
      <Text style={ui.title}>Starter Templates</Text>
      {STARTER_TEMPLATES.map((r) => card(r, true))}
      {remove && (
        <Sheet
          title={'Delete ' + remove.name + '?'}
          close={() => setRemove(null)}
        >
          {warning}
          <Action
            label="Delete Routine"
            onPress={() => void run(() => repository.deleteRoutine(remove.id))}
          />
        </Sheet>
      )}
      {draft && !picker && (
        <Sheet
          title={draft.id ? 'Edit Routine' : 'New Routine'}
          close={() => edit(null)}
        >
          <TextInput
            accessibilityLabel="Routine name"
            placeholder="Routine name" placeholderTextColor={colors.inkSecondary}
            style={ui.input}
            value={draft.name}
            onChangeText={(name) => edit({ ...draft, name })}
          />
          {draft.items.map((item, i) => {
            function change(target: number) {
              const items = [...draft!.items];
              items[i] = { ...item, target };
              edit({ ...draft!, items });
            }
            return (
              <View key={i} style={ui.stack}>
                <Text style={ui.label}>{item.exerciseName}</Text>
                <View style={ui.line}>
                  <Action
                    label="−"
                    hint={'Fewer Sets for ' + item.exerciseName}
                    disabled={item.target === 1}
                    onPress={() => change(item.target - 1)}
                  />
                  <Text style={ui.body}>{item.target} Sets</Text>
                  <Action
                    label="+"
                    hint={'More Sets for ' + item.exerciseName}
                    onPress={() => change(item.target + 1)}
                  />
                  <Action
                    label="↑"
                    hint={'Move up ' + item.exerciseName}
                    disabled={!i}
                    onPress={() => {
                      const items = [...draft.items];
                      [items[i - 1], items[i]] = [items[i], items[i - 1]];
                      edit({ ...draft, items });
                    }}
                  />
                  <Action
                    label="Remove"
                    hint={'Remove ' + item.exerciseName}
                    onPress={() => {
                      const items = [...draft.items];
                      items.splice(i, 1);
                      edit({ ...draft, items });
                    }}
                  />
                </View>
              </View>
            );
          })}
          {warning}
          <Action label="Add Exercise" onPress={() => showPicker(true)} />
          <Action
            label="Save Routine"
            primary
            onPress={() => void run(() => repository.saveRoutine(draft))}
          />
        </Sheet>
      )}
      {draft && (
        <ExercisePickerModal
          visible={picker}
          customExercises={customExercises}
          favoriteIds={favoriteIds}
          onClose={() => showPicker(false)}
          onSelect={(e) => {
            edit({
              ...draft,
              items: [
                ...draft.items,
                { exerciseId: e.id, exerciseName: e.name, target: 3 },
              ],
            });
            showPicker(false);
          }}
        />
      )}
    </>
  );
}
