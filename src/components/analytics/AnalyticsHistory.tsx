import { useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  ChevronLeft,
  ChevronRight,
  Timer,
  X,
} from 'lucide-react-native';
import { SurfaceCard } from '@/components/ScreenShell';
import {
  filterHistorySessions,
  monthlyHistorySummary,
} from '@/domain/analytics';
import { convertWeightExact, qualifies } from '@/domain/progression';
import {
  formatElapsedDuration,
  summarizeCompletedSession,
} from '@/domain/sessions';
import {
  MUSCLE_GROUPS,
  type Exercise,
  type MuscleGroup,
  type Session,
  type WeightUnit,
} from '@/domain/types';
import {
  colors,
  radii,
  spacing,
  touchTargets,
  typography,
} from '@/theme/tokens';

const INTENSITY_BARS = [
  'transparent',
  colors.borderStrong,
  colors.lightFocus,
  colors.moderateFocus,
  colors.crimsonPrimary,
] as const;
const ARCHIVE_PAGE_SIZE = 10;

function sessionTonnage(session: Session, unit: WeightUnit): number {
  let total = 0;
  for (const entry of session.entries) {
    const sets = entry.sets.filter(qualifies);
    const load = sets.reduce((sum, s) => sum + s.weight * s.reps, 0);
    total += convertWeightExact(load, entry.unit, unit);
  }
  return Math.round(total);
}

function makeDateKey(year: number, month: number, day: number): string {
  return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function AnalyticsHistory({
  sessions,
  catalog,
  unit,
  onOpenSession,
}: {
  sessions: Session[];
  catalog: Map<string, Exercise>;
  unit: WeightUnit;
  onOpenSession: (session: Session) => void;
}) {
  const [monthCursor, setMonthCursor] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const [selectedDateKey, setSelectedDateKey] = useState<string | null>(null);
  const [selectedRoutine, setSelectedRoutine] = useState<string | null>(null);
  const [selectedMuscle, setSelectedMuscle] = useState<MuscleGroup | null>(
    null
  );
  const [visibleCount, setVisibleCount] = useState(ARCHIVE_PAGE_SIZE);

  function updateDateKey(next: string | null) {
    setSelectedDateKey(next);
    setVisibleCount(ARCHIVE_PAGE_SIZE);
  }
  function updateRoutine(next: string | null) {
    setSelectedRoutine(next);
    setVisibleCount(ARCHIVE_PAGE_SIZE);
  }
  function updateMuscle(next: MuscleGroup | null) {
    setSelectedMuscle(next);
    setVisibleCount(ARCHIVE_PAGE_SIZE);
  }

  const year = monthCursor.getFullYear();
  const month = monthCursor.getMonth();
  const firstDayOffset = (new Date(year, month, 1).getDay() + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const summary = useMemo(
    () => monthlyHistorySummary(sessions, year, month, unit),
    [sessions, year, month, unit]
  );

  const routineNames = useMemo(() => {
    const set = new Set<string>();
    for (const s of sessions) {
      if (s.status === 'completed' && s.routineName) {
        set.add(s.routineName);
      }
    }
    return Array.from(set).sort();
  }, [sessions]);

  const filteredSessions = useMemo(
    () =>
      filterHistorySessions(sessions, catalog, {
        routineName: selectedRoutine,
        muscle: selectedMuscle,
        dateKey: selectedDateKey,
      }),
    [sessions, catalog, selectedRoutine, selectedMuscle, selectedDateKey]
  );

  const hasFilters = Boolean(
    selectedDateKey || selectedRoutine || selectedMuscle
  );

  return (
    <View style={styles.stack}>
      <SurfaceCard label="Training calendar">
        <View style={styles.monthBar}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Previous month"
            onPress={() => setMonthCursor(new Date(year, month - 1, 1))}
            style={({ pressed }) => [
              styles.monthArrow,
              pressed && styles.arrowPressed,
            ]}
          >
            <ChevronLeft size={18} color={colors.inkPrimary} />
          </Pressable>
          <Text style={styles.monthTitle}>
            {monthCursor.toLocaleDateString(undefined, {
              month: 'long',
              year: 'numeric',
            })}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Next month"
            onPress={() => setMonthCursor(new Date(year, month + 1, 1))}
            style={({ pressed }) => [
              styles.monthArrow,
              pressed && styles.arrowPressed,
            ]}
          >
            <ChevronRight size={18} color={colors.inkPrimary} />
          </Pressable>
        </View>

        <View style={styles.monthStats}>
          <View style={styles.monthStatCell}>
            <Text style={styles.statCaption}>SESSIONS</Text>
            <Text style={styles.statVal}>{summary.sessionCount}</Text>
          </View>
          <View style={styles.monthStatCell}>
            <Text style={styles.statCaption}>SETS</Text>
            <Text style={styles.statVal}>{summary.workingSets}</Text>
          </View>
          <View style={styles.monthStatCell}>
            <Text style={styles.statCaption}>TONNAGE</Text>
            <Text style={styles.statVal}>
              {summary.tonnage >= 1000
                ? `${(summary.tonnage / 1000).toFixed(1)}k`
                : summary.tonnage}{' '}
              <Text style={styles.statUnit}>{unit}</Text>
            </Text>
          </View>
          <View style={styles.monthStatCell}>
            <Text style={styles.statCaption}>AVG TIME</Text>
            <Text style={styles.statVal}>
              {summary.avgDurationSeconds
                ? formatElapsedDuration(summary.avgDurationSeconds)
                : '—'}
            </Text>
          </View>
        </View>

        <View style={styles.calendarGrid}>
          {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((letter, idx) => (
            <View key={idx} style={styles.calHeaderCell}>
              <Text style={styles.calHeaderText}>{letter}</Text>
            </View>
          ))}
          {Array.from({ length: firstDayOffset + daysInMonth }, (_, i) => {
            const dayNum = i - firstDayOffset + 1;
            if (dayNum < 1) {
              return <View key={`pad-${i}`} style={styles.calCellSlot} />;
            }
            const dayInfo = summary.days[dayNum];
            const key = makeDateKey(year, month, dayNum);
            const isSelected = selectedDateKey === key;
            const active = Boolean(dayInfo && dayInfo.sessions.length > 0);
            return (
              <View key={key} style={styles.calCellSlot}>
                <Pressable
                  disabled={!active}
                  accessibilityRole={active ? 'button' : 'text'}
                  accessibilityLabel={
                    active
                      ? `${key}, ${dayInfo.sets} sets`
                      : `${key}, rest day`
                  }
                  onPress={() =>
                    updateDateKey(isSelected ? null : key)
                  }
                  style={({ pressed }) => [
                    styles.calCell,
                    active && styles.calCellActive,
                    isSelected && styles.calCellSelected,
                    pressed && active && styles.arrowPressed,
                  ]}
                >
                  <Text
                    style={[
                      styles.calDayNum,
                      active && styles.calDayNumActive,
                      isSelected && styles.calDayNumSelected,
                    ]}
                  >
                    {dayNum}
                  </Text>
                  <View
                    style={[
                      styles.calBar,
                      {
                        backgroundColor: active
                          ? INTENSITY_BARS[dayInfo.intensity]
                          : 'transparent',
                      },
                    ]}
                  />
                </Pressable>
              </View>
            );
          })}
        </View>
      </SurfaceCard>

      <SurfaceCard label="Session archive">
        {routineNames.length > 0 && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipRow}
          >
            <Pressable
              accessibilityRole="button"
              onPress={() => updateRoutine(null)}
              style={[
                styles.chip,
                selectedRoutine === null && styles.chipSelected,
              ]}
            >
              <Text
                style={[
                  styles.chipText,
                  selectedRoutine === null && styles.chipTextSelected,
                ]}
              >
                All routines
              </Text>
            </Pressable>
            {routineNames.map((name) => {
              const active = selectedRoutine === name;
              return (
                <Pressable
                  key={name}
                  accessibilityRole="button"
                  onPress={() => updateRoutine(active ? null : name)}
                  style={[styles.chip, active && styles.chipSelected]}
                >
                  <Text
                    style={[
                      styles.chipText,
                      active && styles.chipTextSelected,
                    ]}
                  >
                    {name}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        )}

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipRow}
        >
          <Pressable
            accessibilityRole="button"
            onPress={() => updateMuscle(null)}
            style={[
              styles.chip,
              selectedMuscle === null && styles.chipSelected,
            ]}
          >
            <Text
              style={[
                styles.chipText,
                selectedMuscle === null && styles.chipTextSelected,
              ]}
            >
              All muscles
            </Text>
          </Pressable>
          {MUSCLE_GROUPS.map((group) => {
            const active = selectedMuscle === group;
            return (
              <Pressable
                key={group}
                accessibilityRole="button"
                onPress={() => updateMuscle(active ? null : group)}
                style={[styles.chip, active && styles.chipSelected]}
              >
                <Text
                  style={[
                    styles.chipText,
                    active && styles.chipTextSelected,
                  ]}
                >
                  {group}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {hasFilters && (
          <View style={styles.activeFilterBar}>
            <Text style={styles.filterCount}>
              {filteredSessions.length}{' '}
              {filteredSessions.length === 1 ? 'session' : 'sessions'}
              {selectedDateKey ? ` on ${selectedDateKey}` : ''}
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setSelectedDateKey(null);
                setSelectedRoutine(null);
                setSelectedMuscle(null);
                setVisibleCount(ARCHIVE_PAGE_SIZE);
              }}
              style={styles.clearButton}
            >
              <X size={13} color={colors.inkSecondary} />
              <Text style={styles.clearText}>Clear</Text>
            </Pressable>
          </View>
        )}

        {!filteredSessions.length ? (
          <Text style={styles.emptyCopy}>
            No completed sessions match the current filters.
          </Text>
        ) : (
          <View>
            {filteredSessions.slice(0, visibleCount).map((session, idx) => {
              const { completedSets } = summarizeCompletedSession(session);
              const title =
                session.routineName ||
                session.entries.map((e) => e.exerciseName).join(' · ') ||
                'Completed Session';
              const tonnage = sessionTonnage(session, unit);
              const duration =
                session.durationSeconds !== null
                  ? formatElapsedDuration(session.durationSeconds)
                  : null;
              return (
                <Pressable
                  key={session.id}
                  accessibilityRole="button"
                  accessibilityLabel={`Open ${title}`}
                  onPress={() => onOpenSession(session)}
                  style={({ pressed }) => [
                    styles.sessionRow,
                    idx > 0 && styles.rowDivider,
                    pressed && styles.rowPressed,
                  ]}
                >
                  <View style={styles.sessionMain}>
                    <View style={styles.sessionTopLine}>
                      <Text style={styles.sessionTitle} numberOfLines={1}>
                        {title}
                      </Text>
                      <Text style={styles.sessionSets}>
                        {completedSets} {completedSets === 1 ? 'set' : 'sets'}
                      </Text>
                    </View>
                    <View style={styles.sessionBottomLine}>
                      <Text style={styles.sessionMeta}>
                        {new Date(session.startedAt).toLocaleDateString(
                          undefined,
                          {
                            weekday: 'short',
                            month: 'short',
                            day: 'numeric',
                            year: 'numeric',
                          }
                        )}
                      </Text>
                      <View style={styles.sessionRightMeta}>
                        {tonnage > 0 && (
                          <Text style={styles.sessionMeta}>
                            {tonnage.toLocaleString()} {unit}
                          </Text>
                        )}
                        {duration && (
                          <View style={styles.durationInline}>
                            <Timer size={12} color={colors.inkMuted} />
                            <Text style={styles.sessionMeta}>{duration}</Text>
                          </View>
                        )}
                      </View>
                    </View>
                  </View>
                  <ChevronRight size={16} color={colors.inkMuted} />
                </Pressable>
              );
            })}
            {filteredSessions.length > visibleCount && (
              <Pressable
                accessibilityRole="button"
                onPress={() => setVisibleCount((n) => n + ARCHIVE_PAGE_SIZE)}
                style={({ pressed }) => [
                  styles.showMoreBtn,
                  pressed && styles.arrowPressed,
                ]}
              >
                <Text style={styles.showMoreText}>
                  Show more ({filteredSessions.length - visibleCount} remaining)
                </Text>
              </Pressable>
            )}
          </View>
        )}
      </SurfaceCard>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: {
    gap: spacing.card,
  },
  monthBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  monthArrow: {
    width: touchTargets.minimum,
    height: touchTargets.minimum,
    borderRadius: radii.control,
    backgroundColor: colors.surfaceRecessed,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  arrowPressed: {
    backgroundColor: colors.surfaceInteractive,
  },
  monthTitle: {
    ...typography.screenTitle,
    fontSize: 20,
    color: colors.inkPrimary,
    textTransform: 'uppercase',
  },
  monthStats: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  monthStatCell: {
    flexGrow: 1,
    flexBasis: '22%',
    minWidth: 68,
    backgroundColor: colors.surfaceRecessed,
    borderRadius: radii.input,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.sm,
    gap: 2,
  },
  statCaption: {
    ...typography.micro,
    fontSize: 9,
    color: colors.inkMuted,
  },
  statVal: {
    ...typography.metricLarge,
    fontSize: 18,
    lineHeight: 22,
    color: colors.inkPrimary,
  },
  statUnit: {
    fontSize: 12,
    color: colors.inkSecondary,
  },
  calendarGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  calHeaderCell: {
    width: '14.2857%',
    alignItems: 'center',
    paddingVertical: 6,
  },
  calHeaderText: {
    ...typography.micro,
    fontSize: 10,
    color: colors.inkMuted,
  },
  calCellSlot: {
    width: '14.2857%',
    padding: 2,
  },
  calCell: {
    minHeight: 40,
    borderRadius: radii.badge + 2,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 4,
  },
  calCellActive: {
    backgroundColor: colors.surfaceRecessed,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
  },
  calCellSelected: {
    backgroundColor: colors.surfaceInteractive,
    borderColor: colors.inkPrimary,
  },
  calDayNum: {
    ...typography.meta,
    fontSize: 12,
    color: colors.inkMuted,
    fontVariant: ['tabular-nums'],
  },
  calDayNumActive: {
    color: colors.inkPrimary,
  },
  calDayNumSelected: {
    color: colors.inkPrimary,
  },
  calBar: {
    width: 18,
    height: 3,
    borderRadius: 2,
  },
  chipRow: {
    gap: spacing.xs,
    paddingVertical: 2,
  },
  chip: {
    minHeight: 34,
    paddingHorizontal: spacing.md,
    borderRadius: radii.pill,
    backgroundColor: colors.surfaceRecessed,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipSelected: {
    backgroundColor: colors.inkPrimary,
    borderColor: colors.inkPrimary,
  },
  chipText: {
    ...typography.micro,
    color: colors.inkSecondary,
  },
  chipTextSelected: {
    color: colors.obsidianGround,
  },
  activeFilterBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 2,
  },
  filterCount: {
    ...typography.meta,
    color: colors.inkSecondary,
    fontVariant: ['tabular-nums'],
  },
  clearButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
  },
  clearText: {
    ...typography.micro,
    color: colors.inkSecondary,
  },
  emptyCopy: {
    ...typography.meta,
    color: colors.inkSecondary,
  },
  sessionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 56,
    paddingVertical: spacing.sm,
    gap: spacing.sm,
  },
  rowDivider: {
    borderTopWidth: 1,
    borderTopColor: colors.borderSubtle,
  },
  rowPressed: {
    backgroundColor: colors.surfaceElevated,
  },
  sessionMain: {
    flex: 1,
    gap: 4,
  },
  sessionTopLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  sessionTitle: {
    ...typography.bodyStrong,
    fontSize: 14,
    color: colors.inkPrimary,
    flex: 1,
  },
  sessionSets: {
    ...typography.bodyStrong,
    fontSize: 13,
    color: colors.inkPrimary,
    fontVariant: ['tabular-nums'],
  },
  sessionBottomLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    flexWrap: 'wrap',
  },
  sessionRightMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  durationInline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  sessionMeta: {
    ...typography.meta,
    color: colors.inkMuted,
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
