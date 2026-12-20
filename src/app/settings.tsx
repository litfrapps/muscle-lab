import { useState } from 'react';
import { Text, View } from 'react-native';
import { Action, Sheet, ui } from '@/components/Controls';
import { ScreenShell, SurfaceCard } from '@/components/ScreenShell';
import { useActiveSession } from '@/data/ActiveSessionProvider';
import { useRepository } from '@/data/RepositoryProvider';
import { csvExport, validateBackup, type Backup } from '@/domain/backup';
import type { AppSettings, Exercise } from '@/domain/types';
import type { ImportPlan } from '@/domain/legacy';
import { saveText, pickText } from '@/utils/files';
import { triggerWarningHaptic } from '@/utils/haptics';

export default function SettingsScreen() {
  const { repository } = useRepository();
  const { settings, rest, refreshActiveSession, completedSessions } =
    useActiveSession();
  const [message, report] = useState('');
  const [busy, setBusy] = useState(false);
  const [backup, restore] = useState<Backup | null>(null);
  const [added, setAdded] = useState<Exercise[]>([]);
  const [preview, show] = useState<{ text: string; plan: ImportPlan } | null>(
    null
  );
  async function run(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    report('');
    try {
      await action();
    } catch (e) {
      report(e instanceof Error ? e.message : 'Unable to access file.');
      restore(null);
      show(null);
    } finally {
      setBusy(false);
    }
  }
  function update(patch: Partial<AppSettings>) {
    void run(async () => {
      await repository.updateSettings(patch);
      await refreshActiveSession();
    });
  }
  const seconds = settings.defaultRestSeconds;
  const plan = preview?.plan;
  return (
    <ScreenShell title="SETTINGS" subtitle="Stored on this device">
      <SurfaceCard label="Preferences">
        <View style={ui.line}>
          <Text style={[ui.body, { flex: 1 }]}>Preferred unit</Text>
          {(['kg', 'lbs'] as const).map((u) => (
            <Action
              key={u}
              primary={u === settings.preferredUnit}
              label={u}
              onPress={() => update({ preferredUnit: u })}
            />
          ))}
        </View>
        <View style={ui.line}>
          <Text style={[ui.body, { flex: 1 }]}>Rest Timer · {seconds}s</Text>
          <Action
            label="−15s"
            disabled={seconds <= 15}
            onPress={() =>
              update({ defaultRestSeconds: Math.min(3600, seconds - 15) })
            }
          />
          <Action
            label="+15s"
            disabled={seconds >= 3600}
            onPress={() =>
              update({ defaultRestSeconds: Math.min(3600, seconds + 15) })
            }
          />
        </View>
        <Action
          label={'Chimes · ' + (settings.soundEnabled ? 'On' : 'Off')}
          onPress={() => update({ soundEnabled: !settings.soundEnabled })}
        />
        <Action
          label={'Haptics · ' + (settings.hapticsEnabled ? 'On' : 'Off')}
          onPress={() => update({ hapticsEnabled: !settings.hapticsEnabled })}
        />
      </SurfaceCard>
      {!!(busy || message) && (
        <Text accessibilityLiveRegion="polite" style={ui.body}>
          {busy ? 'Working…' : message}
        </Text>
      )}
      <SurfaceCard label="Native Backup & Export">
        <Text style={ui.meta}>
          Keep a private copy of your Sessions, Routines, Exercises and
          Settings, or export Completed Sessions as CSV.
        </Text>
        <Action
          label="Export Native Backup"
          onPress={() =>
            void run(async () =>
              saveText(JSON.stringify(await repository.exportBackup()), 'json')
            )
          }
        />
        <Action
          label="Restore Native Backup"
          onPress={() =>
            void run(async () => {
              const text = await pickText();
              if (text === undefined) return;
              restore(validateBackup(JSON.parse(text)));
              triggerWarningHaptic(settings.hapticsEnabled);
            })
          }
        />
        <Action
          label="Export Completed Sessions CSV"
          onPress={() =>
            void run(() => saveText(csvExport(completedSessions), 'csv'))
          }
        />
      </SurfaceCard>
      <SurfaceCard label="Legacy Import">
        <Text style={ui.meta}>
          Import Hypertrophy Lab, Hevy or Strong history. Choose Hypertrophy
          Lab’s v1 JSON backup to keep routine names and exercise notes.
        </Text>
        <Action
          label="Choose Legacy Import"
          onPress={() =>
            void run(async () => {
              const text = await pickText();
              if (text === undefined) return;
              show({ text, plan: await repository.legacyImport(text) });
            })
          }
        />
      </SurfaceCard>
      {backup && (
        <Sheet title="Replace all data?" close={() => restore(null)}>
          <Text style={ui.body}>
            This permanently replaces all current data, including your Active
            Session, and cancels your Rest Timer. The Native Backup contains{' '}
            {backup.sessions.length} Sessions and {backup.routines.length}{' '}
            Routines.
          </Text>
          <Action
            label="Replace all data"
            disabled={busy}
            primary
            onPress={() =>
              void run(async () => {
                const existing = await repository.listCustomExercises({
                  includeArchived: true,
                });
                const known = new Set(existing.map((e) => e.id));
                await repository.restoreBackup(backup);
                await rest.change({ type: 'skip' });
                await rest.reload();
                await refreshActiveSession();
                restore(null);
                report('Native Backup restored.');
                setAdded(
                  backup.customExercises.filter((e) => !known.has(e.id))
                );
              })
            }
          />
        </Sheet>
      )}
      {preview && plan && (
        <Sheet title="Review Legacy Import" close={() => show(null)}>
          <Text style={ui.body}>
            {plan.sessions.length} new Sessions ·{' '}
            {plan.sessions.reduce(
              (total, s) =>
                total + s.entries.reduce((n, e) => n + e.sets.length, 0),
              0
            )}{' '}
            Sets · {plan.duplicates} duplicates skipped
          </Text>
          <Text style={ui.body}>
            {plan.routines.length} new Routines · {plan.customExercises.length}{' '}
            new Custom Exercises
          </Text>
          {plan.customExercises.map((e) => (
            <Text key={e.id} style={ui.meta}>
              {e.name} · {e.primaryMuscle}
            </Text>
          ))}
          <Action
            label="Import history"
            disabled={busy}
            primary
            onPress={() =>
              void run(async () => {
                const result = await repository.legacyImport(
                  preview.text,
                  true
                );
                await refreshActiveSession();
                show(null);
                report(
                  `${result.sessions.length} sessions imported · ${result.duplicates} duplicates skipped`
                );
                setAdded(result.customExercises);
              })
            }
          />
        </Sheet>
      )}
      {added.length > 0 && (
        <Sheet title="Import complete" close={() => setAdded([])}>
          <Text style={ui.body}>{message}</Text>
          <Text style={ui.label}>New custom exercises · {added.length}</Text>
          <Text style={ui.meta}>
            Review muscle groups or change a name with the pencil in Exercises.
          </Text>
          {added.map((e) => (
            <Text key={e.id} style={ui.body}>
              {e.name} · {e.primaryMuscle}
              {e.archivedAt ? ' · Archived' : ''}
            </Text>
          ))}
        </Sheet>
      )}
    </ScreenShell>
  );
}
