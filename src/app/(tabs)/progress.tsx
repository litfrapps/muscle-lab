import { useState } from 'react';
import { Text, TextInput, View, ScrollView } from 'react-native';
import { useRouter } from 'expo-router';
import { ScreenShell, SurfaceCard } from '@/components/ScreenShell';
import { ProgressChart } from '@/components/ProgressChart';
import { SessionDetail } from '@/components/SessionDetail';
import { Action, ui, Sheet } from '@/components/Controls';
import { useCatalog } from '@/data/useCatalog';
import { useActiveSession } from '@/data/ActiveSessionProvider';
import { historyCatalog, series } from '@/domain/history';
import { filterExercises } from '@/domain/exercises';
import type { Session } from '@/domain/types';
import { colors, spacing, touchTargets } from '@/theme/tokens';

export default function ProgressScreen() {
  const { completedSessions: history, settings } = useActiveSession();
  const catalog = useCatalog();
  const router = useRouter();
  const [selected, setSelected] = useState('');
  const [picker, pick] = useState(false);
  const [query, search] = useState('');
  const [month, show] = useState(() => new Date());
  const [day, setDay] = useState('');
  const [detail, open] = useState<Session | null>(null);
  const exercise =
    catalog.get(selected) || catalog.get(history[0]?.entries[0]?.exerciseId);
  const unit = settings.preferredUnit;
  const points = exercise ? series(history, exercise.id, unit) : [];
  const year = month.getFullYear(),
    m = month.getMonth();
  const offset = (new Date(year, m, 1).getDay() + 6) % 7;
  const dates = new Set(
    history.map((s) => new Date(s.startedAt).toDateString())
  );
  const matching = filterExercises(
    historyCatalog(Array.from(catalog.values()), history),
    { query, includeArchived: true }
  );
  return (
    <ScreenShell
      title="PROGRESS"
      subtitle="Personal Records and Session history"
    >
      {!history.length && (
        <SurfaceCard label="No Completed Sessions yet">
          <Text style={ui.body}>
            Start a Session or open Settings for Legacy Import.
          </Text>
          <Action
            label="Go to Workout"
            onPress={() => router.push('/workout')}
          />
        </SurfaceCard>
      )}
      <SurfaceCard label={exercise?.name || 'Exercise'}>
        <Action label="Choose Exercise" onPress={() => pick(true)} />
        {points.length && exercise ? (
          <ProgressChart
            key={exercise.id}
            unit={unit}
            points={points}
            bodyweight={exercise.isBodyweight}
          />
        ) : (
          <Text style={ui.meta}>No qualifying Sets for this Exercise.</Text>
        )}
      </SurfaceCard>
      <SurfaceCard label="Session calendar">
        <View style={ui.line}>
          <Action
            label="‹"
            hint="Previous month"
            onPress={() => show(new Date(year, m - 1, 1))}
          />
          <Text style={[ui.label, { flex: 1, textAlign: 'center' }]}>
            {month.toLocaleDateString(undefined, {
              month: 'long',
              year: 'numeric',
            })}
          </Text>
          <Action
            label="›"
            hint="Next month"
            onPress={() => show(new Date(year, m + 1, 1))}
          />
        </View>
        <ScrollView horizontal contentContainerStyle={{ flexGrow: 1 }}>
          <View
            style={{
              width: '100%',
              minWidth: 7 * touchTargets.minimum,
              flexDirection: 'row',
              flexWrap: 'wrap',
            }}
          >
            {Array.from('MTWTFSS').map((letter, i) => (
              <Text
                style={[
                  ui.meta,
                  {
                    width: '14.2857%',
                    textAlign: 'center',
                    paddingVertical: spacing.sm,
                  },
                ]}
                key={i}
              >
                {letter}
              </Text>
            ))}
            {Array.from(
              { length: offset + new Date(year, m + 1, 0).getDate() },
              (_, i) => {
                const n = i - offset + 1,
                  date = new Date(year, m, n).toDateString();
                return (
                  <View
                    key={i}
                    style={{
                      width: '14.2857%',
                      minHeight: touchTargets.minimum,
                      justifyContent: 'center',
                      alignItems: 'center',
                      padding: 2,
                    }}
                  >
                    {n > 0 &&
                      (dates.has(date) ? (
                        <Action
                          label={String(n)}
                          primary
                          hint={'Sessions on ' + date}
                          onPress={() => setDay(date)}
                        />
                      ) : (
                        <Text
                          style={[
                            ui.body,
                            { textAlign: 'center', color: colors.inkSecondary },
                          ]}
                        >
                          {n}
                        </Text>
                      ))}
                  </View>
                );
              }
            )}
          </View>
        </ScrollView>
        {!!day &&
          history
            .filter((s) => new Date(s.startedAt).toDateString() === day)
            .map((s) => (
              <Action
                key={s.id}
                label={new Date(s.startedAt).toLocaleString()}
                hint={'View Session ' + s.id}
                onPress={() => open(s)}
              />
            ))}
      </SurfaceCard>
      <SurfaceCard label="Exercise Entry history">
        {history.flatMap((s) =>
          s.entries
            .filter((e) => e.exerciseId === exercise?.id)
            .map((e) => (
              <Action
                key={e.id}
                label={
                  new Date(s.startedAt).toLocaleDateString() +
                  ' · ' +
                  e.sets
                    .map((set) => set.weight + ' ' + e.unit + ' × ' + set.reps)
                    .join(', ')
                }
                hint={'Open Session ' + s.id}
                onPress={() => open(s)}
              />
            ))
        )}
      </SurfaceCard>
      {detail && (
        <SessionDetail
          session={detail}
          catalog={catalog}
          close={() => open(null)}
        />
      )}
      {picker && (
        <Sheet title="Choose Exercise" close={() => pick(false)}>
          <TextInput
            style={ui.input}
            value={query}
            onChangeText={search}
            placeholder="Search Exercises"
            placeholderTextColor={colors.inkSecondary}
            accessibilityLabel="Search Progress"
          />
          {!matching.length && <Text style={ui.meta}>No Exercises found</Text>}
          {matching.map((e) => (
            <Action
              key={e.id}
              label={e.name + (e.archivedAt ? ' · Archived' : '')}
              onPress={() => {
                setSelected(e.id);
                pick(false);
                search('');
              }}
            />
          ))}
        </Sheet>
      )}
    </ScreenShell>
  );
}
