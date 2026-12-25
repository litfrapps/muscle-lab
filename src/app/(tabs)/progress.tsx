import { useCallback, useState } from 'react';
import { AppState, Pressable, StyleSheet, Text, View } from 'react-native';
import {
  useFocusEffect,
  useLocalSearchParams,
  useRouter,
} from 'expo-router';
import { Ruler } from 'lucide-react-native';
import { AnalyticsExercises } from '@/components/analytics/AnalyticsExercises';
import { AnalyticsHistory } from '@/components/analytics/AnalyticsHistory';
import { AnalyticsOverview } from '@/components/analytics/AnalyticsOverview';
import { SegmentedBar } from '@/components/analytics/TelemetryCharts';
import { Action, ui } from '@/components/Controls';
import { ScreenShell, SurfaceCard } from '@/components/ScreenShell';
import { SessionDetail } from '@/components/SessionDetail';
import { useActiveSession } from '@/data/ActiveSessionProvider';
import { useCatalog } from '@/data/useCatalog';
import type { Session } from '@/domain/types';
import {
  colors,
  radii,
  spacing,
  touchTargets,
  typography,
} from '@/theme/tokens';

type AnalyticsSegment = 'overview' | 'exercises' | 'history';

const SEGMENTS: readonly { value: AnalyticsSegment; label: string }[] = [
  { value: 'overview', label: 'Overview' },
  { value: 'exercises', label: 'Exercises' },
  { value: 'history', label: 'History' },
];

export default function AnalyticsScreen() {
  const {
    completedSessions: history,
    bodyMeasurements,
    settings,
  } = useActiveSession();
  const catalog = useCatalog();
  const router = useRouter();
  const params = useLocalSearchParams<{ segment?: string; t?: string }>();
  const [lastParamKey, setLastParamKey] = useState(
    `${params.segment ?? ''}:${params.t ?? ''}`
  );
  const [segment, setSegment] = useState<AnalyticsSegment>(() =>
    params.segment === 'exercises' || params.segment === 'history'
      ? params.segment
      : 'overview'
  );
  const [selectedExerciseId, setSelectedExerciseId] = useState('');
  const [detailSession, setDetailSession] = useState<Session | null>(null);
  const [now, setNow] = useState(() => new Date());

  const paramKey = `${params.segment ?? ''}:${params.t ?? ''}`;
  if (paramKey !== lastParamKey) {
    setLastParamKey(paramKey);
    if (
      params.segment === 'overview' ||
      params.segment === 'exercises' ||
      params.segment === 'history'
    ) {
      setSegment(params.segment);
    }
  }

  useFocusEffect(
    useCallback(() => {
      const refresh = () => setNow(new Date());
      refresh();
      const timer = setInterval(refresh, 60000);
      const sub = AppState.addEventListener('change', (state) => {
        if (state === 'active') refresh();
      });
      return () => {
        clearInterval(timer);
        sub.remove();
      };
    }, [])
  );

  const unit = settings.preferredUnit;

  function handleSelectExerciseFromOverview(exerciseId: string) {
    setSelectedExerciseId(exerciseId);
    setSegment('exercises');
  }

  return (
    <ScreenShell
      title="ANALYTICS"
      subtitle="Volume telemetry, overload & training archive"
      headerRight={
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Open Body Measurements"
          onPress={() => router.push('/measurements')}
          style={({ pressed }) => [
            styles.measureButton,
            pressed && styles.measureButtonPressed,
          ]}
        >
          <Ruler color={colors.inkPrimary} size={17} strokeWidth={2.1} />
          <Text style={styles.measureLabel}>Body</Text>
        </Pressable>
      }
    >
      <SegmentedBar
        value={segment}
        onChange={setSegment}
        options={SEGMENTS}
      />

      {!history.length && (
        <SurfaceCard label="No Completed Sessions yet">
          <Text style={ui.body}>
            Finish a workout to unlock volume curves, muscle balance, overload
            tracking, and rep-bracket records—or import past logs in Settings.
          </Text>
          <View style={ui.line}>
            <Action
              label="Go to Workout"
              primary
              onPress={() => router.push('/workout')}
            />
            <Action
              label="Import CSV"
              onPress={() => router.push('/settings')}
            />
          </View>
        </SurfaceCard>
      )}

      {segment === 'overview' && (
        <AnalyticsOverview
          sessions={history}
          catalog={catalog}
          unit={unit}
          bodyMeasurements={bodyMeasurements}
          now={now}
          onOpenMeasurements={() => router.push('/measurements')}
          onSelectExercise={handleSelectExerciseFromOverview}
        />
      )}

      {segment === 'exercises' && (
        <AnalyticsExercises
          sessions={history}
          catalog={catalog}
          unit={unit}
          selectedExerciseId={selectedExerciseId}
          onSelectExercise={setSelectedExerciseId}
          onOpenSession={setDetailSession}
        />
      )}

      {segment === 'history' && (
        <AnalyticsHistory
          sessions={history}
          catalog={catalog}
          unit={unit}
          onOpenSession={setDetailSession}
        />
      )}

      {detailSession && (
        <SessionDetail
          session={detailSession}
          catalog={catalog}
          close={() => setDetailSession(null)}
        />
      )}
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  measureButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: touchTargets.minimum,
    paddingHorizontal: spacing.md,
    borderRadius: radii.control,
    backgroundColor: colors.surfaceCard,
    borderColor: colors.borderSubtle,
    borderWidth: 1,
  },
  measureButtonPressed: {
    backgroundColor: colors.surfaceInteractive,
  },
  measureLabel: {
    ...typography.micro,
    color: colors.inkPrimary,
  },
});
