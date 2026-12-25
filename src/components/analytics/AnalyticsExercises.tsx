import { useMemo, useState } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  ChevronDown,
  ChevronRight,
  Search,
  TrendingDown,
  TrendingUp,
} from 'lucide-react-native';
import { Sheet, ui } from '@/components/Controls';
import { SurfaceCard } from '@/components/ScreenShell';
import { ExerciseTelemetryChart } from './TelemetryCharts';
import {
  exercisePickerSummaries,
  exerciseRepBrackets,
  exerciseTelemetrySeries,
} from '@/domain/analytics';
import { filterExercises } from '@/domain/exercises';
import { historyCatalog } from '@/domain/history';
import type { Exercise, Session, WeightUnit } from '@/domain/types';
import {
  colors,
  fonts,
  radii,
  spacing,
  touchTargets,
  typography,
} from '@/theme/tokens';

const SESSION_LOG_PAGE_SIZE = 10;

export function AnalyticsExercises({
  sessions,
  catalog,
  unit,
  selectedExerciseId,
  onSelectExercise,
  onOpenSession,
}: {
  sessions: Session[];
  catalog: Map<string, Exercise>;
  unit: WeightUnit;
  selectedExerciseId: string;
  onSelectExercise: (exerciseId: string) => void;
  onOpenSession: (session: Session) => void;
}) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [visibleLogs, setVisibleLogs] = useState(SESSION_LOG_PAGE_SIZE);

  const availableExercises = useMemo(
    () => historyCatalog(Array.from(catalog.values()), sessions),
    [catalog, sessions]
  );

  const pickerSummaries = useMemo(() => {
    const items = exercisePickerSummaries(availableExercises, sessions, unit);
    items.sort((a, b) => {
      if (b.sessionCount !== a.sessionCount) {
        return b.sessionCount - a.sessionCount;
      }
      const timeB = b.lastTrainedAt ? Date.parse(b.lastTrainedAt) : 0;
      const timeA = a.lastTrainedAt ? Date.parse(a.lastTrainedAt) : 0;
      return timeB - timeA;
    });
    return items;
  }, [availableExercises, sessions, unit]);

  const exercise =
    catalog.get(selectedExerciseId) ??
    pickerSummaries.find((s) => s.sessionCount > 0)?.exercise ??
    catalog.get(sessions[0]?.entries[0]?.exerciseId) ??
    pickerSummaries[0]?.exercise;

  const resolvedExerciseId = exercise?.id ?? '';
  const [lastExerciseId, setLastExerciseId] = useState(resolvedExerciseId);
  if (lastExerciseId !== resolvedExerciseId) {
    setLastExerciseId(resolvedExerciseId);
    setVisibleLogs(SESSION_LOG_PAGE_SIZE);
  }

  const activeSummary = pickerSummaries.find(
    (s) => s.exercise.id === exercise?.id
  );

  const points = useMemo(
    () =>
      exercise
        ? exerciseTelemetrySeries(
            sessions,
            exercise.id,
            unit,
            exercise.isBodyweight
          )
        : [],
    [sessions, exercise, unit]
  );

  const brackets = useMemo(
    () =>
      exercise
        ? exerciseRepBrackets(
            sessions,
            exercise.id,
            unit,
            exercise.isBodyweight
          )
        : [],
    [sessions, exercise, unit]
  );

  const filteredPicker = useMemo(() => {
    if (!query.trim()) return pickerSummaries;
    const allowed = new Set(
      filterExercises(availableExercises, {
        query,
        includeArchived: true,
      }).map((e) => e.id)
    );
    return pickerSummaries.filter((s) => allowed.has(s.exercise.id));
  }, [availableExercises, pickerSummaries, query]);

  const sessionMap = useMemo(
    () => new Map(sessions.map((s) => [s.id, s])),
    [sessions]
  );

  const recentPoints = useMemo(() => [...points].reverse(), [points]);

  return (
    <View style={styles.stack}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Selected exercise: ${exercise?.name ?? 'Choose Exercise'}`}
        onPress={() => setPickerOpen(true)}
        style={({ pressed }) => [
          styles.selector,
          pressed && styles.selectorPressed,
        ]}
      >
        <View style={styles.selectorLeft}>
          <Text style={styles.selectorName} numberOfLines={1}>
            {exercise?.name ?? 'Choose Exercise'}
          </Text>
          <Text style={styles.selectorMeta}>
            {exercise ? exercise.primaryMuscle : 'No history yet'}
            {activeSummary
              ? ` · ${activeSummary.sessionCount} ${
                  activeSummary.sessionCount === 1 ? 'session' : 'sessions'
                }`
              : ''}
            {activeSummary?.deltaPercent !== null &&
            activeSummary?.deltaPercent !== undefined
              ? ` · ${activeSummary.deltaPercent > 0 ? '+' : ''}${activeSummary.deltaPercent}%`
              : ''}
          </Text>
        </View>
        <View style={styles.selectorBadge}>
          <Text style={styles.selectorBadgeText}>Switch</Text>
          <ChevronDown size={15} color={colors.inkPrimary} />
        </View>
      </Pressable>

      <SurfaceCard label="Progression telemetry">
        {exercise ? (
          <ExerciseTelemetryChart
            key={exercise.id}
            points={points}
            unit={unit}
            bodyweight={exercise.isBodyweight}
          />
        ) : (
          <Text style={styles.emptyCopy}>
            Complete a Session to view per-Exercise E1RM, load, and volume
            curves.
          </Text>
        )}
      </SurfaceCard>

      <SurfaceCard label="Rep-bracket bests">
        {exercise && brackets.some((b) => b.best !== null) ? (
          <View style={styles.table}>
            <View style={styles.tableHead}>
              <Text style={[styles.th, styles.colBracket]}>REPS</Text>
              <Text style={[styles.th, styles.colLift]}>BEST SET</Text>
              {!exercise.isBodyweight && (
                <Text style={[styles.th, styles.colE1rm]}>E1RM</Text>
              )}
              <Text style={[styles.th, styles.colDate]}>DATE</Text>
            </View>
            {brackets.map(({ bracket, best }, idx) => {
              const targetSession = best
                ? sessionMap.get(best.sessionId)
                : undefined;
              return (
                <Pressable
                  key={bracket}
                  disabled={!targetSession}
                  accessibilityRole={targetSession ? 'button' : 'text'}
                  onPress={() => {
                    if (targetSession) onOpenSession(targetSession);
                  }}
                  style={({ pressed }) => [
                    styles.tableRow,
                    idx > 0 && styles.rowDivider,
                    pressed && targetSession && styles.rowPressed,
                  ]}
                >
                  <Text style={[styles.tdStrong, styles.colBracket]}>
                    {bracket}
                  </Text>
                  <Text
                    style={[
                      best ? styles.tdStrong : styles.tdMuted,
                      styles.colLift,
                    ]}
                  >
                    {best
                      ? exercise.isBodyweight
                        ? `${best.reps} reps`
                        : `${best.weight} ${unit} × ${best.reps}`
                      : '—'}
                  </Text>
                  {!exercise.isBodyweight && (
                    <Text
                      style={[
                        best ? styles.tdGold : styles.tdMuted,
                        styles.colE1rm,
                      ]}
                    >
                      {best ? `${best.e1rm}` : '—'}
                    </Text>
                  )}
                  <Text style={[styles.tdMuted, styles.colDate]}>
                    {best
                      ? new Date(best.date).toLocaleDateString(undefined, {
                          month: 'short',
                          day: 'numeric',
                        })
                      : '—'}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        ) : (
          <Text style={styles.emptyCopy}>
            Qualifying sets across rep ranges will populate automatically here.
          </Text>
        )}
      </SurfaceCard>

      <SurfaceCard label="Session log">
        {recentPoints.length ? (
          <View style={styles.table}>
            <View style={styles.tableHead}>
              <Text style={[styles.th, styles.logDate]}>DATE</Text>
              <Text style={[styles.th, styles.logTop]}>TOP SET</Text>
              <Text style={[styles.th, styles.logSets]}>SETS</Text>
              <Text style={[styles.th, styles.logVol]}>VOL</Text>
              <View style={styles.logArrow} />
            </View>
            {recentPoints.slice(0, visibleLogs).map((pt, idx) => (
              <Pressable
                key={pt.session.id}
                accessibilityRole="button"
                accessibilityLabel={`Open session from ${pt.dateLabel}, ${pt.topSetLabel}`}
                onPress={() => onOpenSession(pt.session)}
                style={({ pressed }) => [
                  styles.tableRow,
                  idx > 0 && styles.rowDivider,
                  pressed && styles.rowPressed,
                ]}
              >
                <View style={[styles.logDateCell, styles.logDate]}>
                  {pt.isPr && <View style={styles.prDot} />}
                  <Text style={styles.tdMuted}>{pt.dateLabel}</Text>
                </View>
                <Text
                  style={[styles.tdStrong, styles.logTop]}
                  numberOfLines={1}
                >
                  {pt.topSetLabel}
                </Text>
                <Text style={[styles.tdMuted, styles.logSets]}>
                  {pt.qualifyingSets}
                </Text>
                <Text style={[styles.tdMuted, styles.logVol]}>
                  {pt.volume.toLocaleString()}
                </Text>
                <ChevronRight size={15} color={colors.inkMuted} />
              </Pressable>
            ))}
            {recentPoints.length > visibleLogs && (
              <Pressable
                accessibilityRole="button"
                onPress={() =>
                  setVisibleLogs((n) => n + SESSION_LOG_PAGE_SIZE)
                }
                style={({ pressed }) => [
                  styles.showMoreBtn,
                  pressed && styles.rowPressed,
                ]}
              >
                <Text style={styles.showMoreText}>
                  Show more ({recentPoints.length - visibleLogs} remaining)
                </Text>
              </Pressable>
            )}
          </View>
        ) : (
          <Text style={styles.emptyCopy}>No logged sessions for this lift.</Text>
        )}
      </SurfaceCard>

      {pickerOpen && (
        <Sheet title="Select Exercise" close={() => setPickerOpen(false)}>
          <View style={styles.searchWrap}>
            <Search size={16} color={colors.inkMuted} />
            <TextInput
              style={styles.searchInput}
              value={query}
              onChangeText={setQuery}
              placeholder="Search exercises or muscles..."
              placeholderTextColor={colors.inkMuted}
              accessibilityLabel="Search Analytics exercises"
            />
          </View>
          {!filteredPicker.length && (
            <Text style={ui.meta}>No matching exercises found.</Text>
          )}
          {filteredPicker.map((item, idx) => {
            const active = item.exercise.id === exercise?.id;
            const tone =
              item.status === 'progressing'
                ? colors.completeGreen
                : item.status === 'declining'
                  ? colors.danger
                  : colors.inkMuted;
            return (
              <Pressable
                key={item.exercise.id}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onPress={() => {
                  onSelectExercise(item.exercise.id);
                  setPickerOpen(false);
                  setQuery('');
                }}
                style={({ pressed }) => [
                  styles.pickerRow,
                  idx > 0 && styles.rowDivider,
                  active && styles.pickerRowActive,
                  pressed && styles.rowPressed,
                ]}
              >
                <View style={styles.pickerLeft}>
                  <Text style={styles.pickerName} numberOfLines={1}>
                    {item.exercise.name}
                    {item.exercise.archivedAt ? ' · Archived' : ''}
                  </Text>
                  <Text style={styles.pickerMeta}>
                    {item.exercise.primaryMuscle} · {item.sessionCount}{' '}
                    {item.sessionCount === 1 ? 'session' : 'sessions'}
                  </Text>
                </View>
                {item.deltaPercent !== null && (
                  <View style={styles.pickerTrend}>
                    {item.status === 'progressing' ? (
                      <TrendingUp size={13} color={tone} />
                    ) : item.status === 'declining' ? (
                      <TrendingDown size={13} color={tone} />
                    ) : null}
                    <Text style={[styles.pickerDelta, { color: tone }]}>
                      {item.deltaPercent > 0 ? '+' : ''}
                      {item.deltaPercent}%
                    </Text>
                  </View>
                )}
              </Pressable>
            );
          })}
        </Sheet>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: {
    gap: spacing.card,
  },
  selector: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.surfaceCard,
    borderColor: colors.borderStrong,
    borderWidth: 1,
    borderRadius: radii.card,
    paddingHorizontal: spacing.card,
    paddingVertical: spacing.md,
    minHeight: 60,
    gap: spacing.sm,
  },
  selectorPressed: {
    backgroundColor: colors.surfaceElevated,
  },
  selectorLeft: {
    flex: 1,
    gap: 2,
  },
  selectorName: {
    ...typography.bodyStrong,
    fontSize: 16,
    color: colors.inkPrimary,
  },
  selectorMeta: {
    ...typography.meta,
    color: colors.inkSecondary,
    fontVariant: ['tabular-nums'],
  },
  selectorBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
    borderRadius: radii.badge + 2,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  selectorBadgeText: {
    ...typography.micro,
    color: colors.inkPrimary,
  },
  emptyCopy: {
    ...typography.meta,
    color: colors.inkSecondary,
  },
  table: {
    gap: 0,
  },
  tableHead: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingBottom: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderStrong,
    gap: spacing.xs,
  },
  th: {
    ...typography.micro,
    fontSize: 10,
    color: colors.inkMuted,
  },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: touchTargets.minimum,
    paddingVertical: spacing.sm,
    gap: spacing.xs,
  },
  rowDivider: {
    borderTopWidth: 1,
    borderTopColor: colors.borderSubtle,
  },
  rowPressed: {
    backgroundColor: colors.surfaceElevated,
  },
  tdStrong: {
    ...typography.bodyStrong,
    fontSize: 13,
    color: colors.inkPrimary,
    fontVariant: ['tabular-nums'],
  },
  tdGold: {
    ...typography.bodyStrong,
    fontSize: 13,
    color: colors.prGold,
    fontVariant: ['tabular-nums'],
  },
  tdMuted: {
    ...typography.meta,
    color: colors.inkSecondary,
    fontVariant: ['tabular-nums'],
  },
  colBracket: {
    width: 46,
  },
  colLift: {
    flex: 1,
  },
  colE1rm: {
    width: 54,
    textAlign: 'right',
  },
  colDate: {
    width: 58,
    textAlign: 'right',
  },
  logDateCell: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  prDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.prGold,
  },
  logDate: {
    width: 62,
  },
  logTop: {
    flex: 1,
  },
  logSets: {
    width: 34,
    textAlign: 'right',
  },
  logVol: {
    width: 56,
    textAlign: 'right',
  },
  logArrow: {
    width: 15,
  },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surfaceRecessed,
    borderColor: colors.borderStrong,
    borderWidth: 1,
    borderRadius: radii.input,
    paddingHorizontal: spacing.md,
    minHeight: touchTargets.minimum,
  },
  searchInput: {
    flex: 1,
    ...typography.body,
    color: colors.inkPrimary,
    paddingVertical: spacing.sm,
  },
  pickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: touchTargets.minimum + 6,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.sm,
    borderRadius: radii.badge + 2,
    gap: spacing.sm,
  },
  pickerRowActive: {
    backgroundColor: colors.surfaceInteractive,
  },
  pickerLeft: {
    flex: 1,
    gap: 2,
  },
  pickerName: {
    ...typography.bodyStrong,
    fontSize: 14,
    color: colors.inkPrimary,
  },
  pickerMeta: {
    ...typography.meta,
    color: colors.inkMuted,
    fontVariant: ['tabular-nums'],
  },
  pickerTrend: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  pickerDelta: {
    ...typography.micro,
    fontFamily: fonts.bodyBold,
    fontVariant: ['tabular-nums'],
  },
  showMoreBtn: {
    marginTop: spacing.sm,
    minHeight: touchTargets.minimum,
    borderRadius: radii.control,
    backgroundColor: colors.surfaceRecessed,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
  },
  showMoreText: {
    ...typography.meta,
    color: colors.inkPrimary,
    fontVariant: ['tabular-nums'],
  },
});
