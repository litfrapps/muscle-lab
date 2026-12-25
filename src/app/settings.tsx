import { useState } from 'react';
import { Keyboard, StyleSheet, Text, TextInput, View } from 'react-native';
import {
  Action,
  AlertDialog,
  ConfirmDialog,
  Sheet,
  ui,
} from '@/components/Controls';
import { ScreenShell, SurfaceCard } from '@/components/ScreenShell';
import { useActiveSession } from '@/data/ActiveSessionProvider';
import { useRepository } from '@/data/RepositoryProvider';
import { csvExport, validateBackup, type Backup } from '@/domain/backup';
import { calculateE1RM } from '@/domain/progression';
import { parseRepsInput, parseWeightInput } from '@/domain/sessions';
import type { AppSettings, Exercise, WeightUnit } from '@/domain/types';
import type { ImportPlan } from '@/domain/legacy';
import {
  colors,
  radii,
  spacing,
  touchTargets,
  typography,
} from '@/theme/tokens';
import { saveText, pickText } from '@/utils/files';
import { triggerWarningHaptic } from '@/utils/haptics';

export default function SettingsScreen() {
  const { repository } = useRepository();
  const {
    settings,
    rest,
    invalidateAfterRestore,
    updateLocalSettings,
    refreshActiveSession,
    completedSessions,
  } = useActiveSession();
  const [message, report] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [backup, restore] = useState<Backup | null>(null);
  const [added, setAdded] = useState<Exercise[]>([]);
  const [preview, show] = useState<{ text: string; plan: ImportPlan } | null>(
    null
  );
  const [calcWeight, setCalcWeight] = useState('');
  const [calcReps, setCalcReps] = useState('');
  async function run(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    report('');
    setErrorMessage(null);
    try {
      await action();
    } catch (e) {
      Keyboard.dismiss();
      triggerWarningHaptic(settings.hapticsEnabled);
      setErrorMessage(
        e instanceof Error ? e.message : 'Unable to access file.'
      );
      restore(null);
      show(null);
    } finally {
      setBusy(false);
    }
  }
  function update(patch: Partial<AppSettings>) {
    void run(async () => {
      const next = await repository.updateSettings(patch);
      updateLocalSettings(next);
    });
  }
  function updateUnit(nextUnit: WeightUnit) {
    if (nextUnit === settings.preferredUnit) return;
    void run(async () => {
      await repository.updateSettings({ preferredUnit: nextUnit });
      await refreshActiveSession({ resetDrafts: true });
    });
  }
  const seconds = settings.defaultRestSeconds;
  const plan = preview?.plan;
  const parsedCalcWeight = parseWeightInput(calcWeight);
  const parsedCalcReps = parseRepsInput(calcReps);
  const estimatedOneRepMax =
    parsedCalcWeight.kind === 'valid' && parsedCalcReps.kind === 'valid'
      ? calculateE1RM(parsedCalcWeight.value, parsedCalcReps.value)
      : 0;
  return (
    <ScreenShell title="SETTINGS" subtitle="Stored on this device">
      <SurfaceCard label="Preferences">
        <View style={ui.line}>
          <Text style={[ui.body, { flex: 1 }]}>Weight unit</Text>
          {(['kg', 'lbs'] as const).map((u) => (
            <Action
              key={u}
              primary={u === settings.preferredUnit}
              label={u.toUpperCase()}
              onPress={() => updateUnit(u)}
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
        <Action
          label={
            'Set delete · ' +
            (settings.showSetDeleteButton ? 'Button' : 'Swipe')
          }
          onPress={() =>
            update({ showSetDeleteButton: !settings.showSetDeleteButton })
          }
        />
      </SurfaceCard>
      <SurfaceCard label="E1RM Calculator">
        <View style={styles.calcInputsRow}>
          <View style={styles.calcField}>
            <Text style={styles.calcFieldLabel}>
              WEIGHT ({settings.preferredUnit.toUpperCase()})
            </Text>
            <TextInput
              value={calcWeight}
              onChangeText={setCalcWeight}
              keyboardType="decimal-pad"
              inputMode="decimal"
              placeholder="0"
              placeholderTextColor={colors.inkMuted}
              accessibilityLabel={`Calculator weight in ${settings.preferredUnit}`}
              style={styles.calcInput}
            />
          </View>
          <View style={styles.calcField}>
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
        </View>
        <View style={styles.calcResultRow}>
          <View style={styles.calcResultMeta}>
            <Text style={styles.calcResultLabel}>ESTIMATED 1RM</Text>
            <Text style={styles.calcFormula}>
              Epley · weight × (1 + reps / 30)
            </Text>
          </View>
          <Text
            accessibilityLiveRegion="polite"
            style={[
              styles.calcResultValue,
              estimatedOneRepMax === 0 && styles.calcResultEmpty,
            ]}
          >
            {estimatedOneRepMax > 0
              ? `${estimatedOneRepMax} ${settings.preferredUnit}`
              : '—'}
          </Text>
        </View>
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
      <ConfirmDialog
        visible={backup !== null}
        title="Replace all data?"
        message={
          backup
            ? `This permanently replaces all current data, including your Active Session, and cancels your Rest Timer. The Native Backup contains ${backup.sessions.length} Sessions and ${backup.routines.length} Routines.`
            : ''
        }
        confirmLabel={busy ? 'Replacing...' : 'Replace all data'}
        disabled={busy}
        onCancel={() => restore(null)}
        onConfirm={() => {
          if (!backup) return;
          void run(async () => {
            const existing = await repository.listCustomExercises({
              includeArchived: true,
            });
            const known = new Set(existing.map((e) => e.id));
            await repository.restoreBackup(backup);
            invalidateAfterRestore();
            await rest.change({ type: 'skip' });
            await rest.reload();
            await refreshActiveSession({ resetDrafts: true });
            restore(null);
            report('Native Backup restored.');
            setAdded(backup.customExercises.filter((e) => !known.has(e.id)));
          });
        }}
      />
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
      <AlertDialog
        visible={errorMessage !== null}
        title="Couldn't Complete Action"
        message={errorMessage ?? ''}
        onDismiss={() => setErrorMessage(null)}
      />
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  calcInputsRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  calcField: {
    flex: 1,
    minWidth: 0,
    gap: spacing.xs,
  },
  calcFieldLabel: {
    ...typography.micro,
    color: colors.inkSecondary,
  },
  calcInput: {
    ...typography.numericInput,
    color: colors.inkPrimary,
    backgroundColor: colors.surfaceRecessed,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radii.input,
    minHeight: touchTargets.minimum,
    paddingHorizontal: spacing.md,
    textAlign: 'center',
  },
  calcResultRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    backgroundColor: colors.surfaceRecessed,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    borderRadius: radii.control,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
  },
  calcResultMeta: {
    flexShrink: 1,
    gap: 2,
  },
  calcResultLabel: {
    ...typography.micro,
    color: colors.inkSecondary,
  },
  calcFormula: {
    ...typography.meta,
    color: colors.inkMuted,
  },
  calcResultValue: {
    ...typography.metricLarge,
    color: colors.inkPrimary,
  },
  calcResultEmpty: {
    color: colors.inkMuted,
  },
});
