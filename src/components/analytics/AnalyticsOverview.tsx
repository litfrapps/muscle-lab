import { useMemo, useState } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import Svg, { Path } from 'react-native-svg';
import {
  ChevronRight,
  Ruler,
  TrendingDown,
  TrendingUp,
  Minus,
} from 'lucide-react-native';
import { anatomy } from '@/components/anatomy';
import { MuscleCoverage } from '@/components/MuscleCoverage';
import { SurfaceCard } from '@/components/ScreenShell';
import { svgPressProps } from '@/components/svgPressProps';
import {
  ConsistencyHeatmapView,
  RepRangeSplitView,
  SegmentedBar,
  WeeklyVolumeChart,
} from './TelemetryCharts';
import {
  antagonistRatios,
  consistencyHeatmap,
  overloadRadar,
  periodSessions,
  repRangeAndEffortSplit,
  weeklyVolumeSeries,
  type AnalyticsPeriod,
  type AnalyticsRange,
} from '@/domain/analytics';
import {
  compareBodyMeasurements,
  defaultLengthUnit,
  type BodyMeasurementEntry,
} from '@/domain/measurements';
import { convertWeight } from '@/domain/progression';
import type { Exercise, MuscleGroup, Session, WeightUnit } from '@/domain/types';
import { muscleCoverage } from '@/domain/volume';
import {
  colors,
  fonts,
  radii,
  spacing,
  touchTargets,
  typography,
} from '@/theme/tokens';

const FOCUS_COLORS = {
  'No direct sets': colors.noDirectSets,
  Light: colors.lightFocus,
  Moderate: colors.moderateFocus,
  High: colors.crimsonPrimary,
} as const;

export function AnalyticsOverview({
  sessions,
  catalog,
  unit,
  bodyMeasurements,
  now,
  onOpenMeasurements,
  onSelectExercise,
}: {
  sessions: Session[];
  catalog: Map<string, Exercise>;
  unit: WeightUnit;
  bodyMeasurements: BodyMeasurementEntry[];
  now: Date;
  onOpenMeasurements: () => void;
  onSelectExercise: (exerciseId: string) => void;
}) {
  const [range, setRange] = useState<AnalyticsRange>('12W');
  const [volumeMetric, setVolumeMetric] = useState<'sets' | 'tonnage'>('sets');
  const [radarTab, setRadarTab] = useState<
    'progressing' | 'plateau' | 'declining'
  >('progressing');
  const [radarExpanded, setRadarExpanded] = useState(false);
  const [selectedMuscle, setSelectedMuscle] = useState<MuscleGroup | undefined>(
    undefined
  );
  const [coverageOpen, setCoverageOpen] = useState(false);
  const { width } = useWindowDimensions();
  const compact = width < 360;

  const period: AnalyticsPeriod = range === 'All' ? 'All time' : range;

  const weeklyData = useMemo(
    () => weeklyVolumeSeries(sessions, unit, range, now),
    [sessions, unit, range, now]
  );

  const ratios = useMemo(
    () => antagonistRatios(sessions, catalog, period, now),
    [sessions, catalog, period, now]
  );

  const coverage = useMemo(
    () => muscleCoverage(periodSessions(sessions, period, now), catalog, unit),
    [sessions, period, now, catalog, unit]
  );

  const heatmap = useMemo(
    () => consistencyHeatmap(sessions, 12, now),
    [sessions, now]
  );

  const repSplit = useMemo(
    () => repRangeAndEffortSplit(sessions, period, now),
    [sessions, period, now]
  );

  const radar = useMemo(
    () => overloadRadar(sessions, catalog, unit),
    [sessions, catalog, unit]
  );

  const radarItems = useMemo(() => {
    const list = [...radar[radarTab]];
    list.sort((a, b) => Math.abs(b.deltaPercent) - Math.abs(a.deltaPercent));
    return list;
  }, [radar, radarTab]);

  const sortedBody = useMemo(
    () =>
      [...bodyMeasurements].sort((a, b) => {
        const diff = Date.parse(b.measuredAt) - Date.parse(a.measuredAt);
        return diff !== 0 ? diff : b.id.localeCompare(a.id);
      }),
    [bodyMeasurements]
  );
  const latestBody = sortedBody[0] ?? null;
  const baselineBody =
    sortedBody.length > 1 ? sortedBody[sortedBody.length - 1] : null;
  const lengthUnit = defaultLengthUnit(unit);
  const bodySummary = useMemo(() => {
    if (!latestBody) return null;
    const compared = baselineBody
      ? compareBodyMeasurements(baselineBody, latestBody, lengthUnit, unit)
      : [];
    const bwDelta = compared.find((r) => r.key === 'bodyweight')?.delta ?? null;
    const loggedSites = Object.keys(latestBody.measurementsCm).length;
    return {
      dateLabel: new Date(latestBody.measuredAt).toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
      }),
      bw:
        latestBody.bodyweightKg !== null
          ? `${convertWeight(latestBody.bodyweightKg, 'kg', unit)} ${unit}`
          : null,
      bwDelta,
      loggedSites,
    };
  }, [latestBody, baselineBody, lengthUnit, unit]);

  const activeMuscleRow = coverage.rows.find((r) => r.group === selectedMuscle);

  return (
    <View style={styles.stack}>
      <View style={styles.rangeRow}>
        <Text style={styles.rangeCaption}>WINDOW</Text>
        <View style={styles.rangeControl}>
          <SegmentedBar
            compact
            value={range}
            onChange={setRange}
            options={[
              { value: '4W', label: '4W' },
              { value: '12W', label: '12W' },
              { value: 'All', label: 'All' },
            ]}
          />
        </View>
      </View>

      <SurfaceCard label="Weekly volume & load">
        <WeeklyVolumeChart
          data={weeklyData}
          unit={unit}
          metric={volumeMetric}
          onMetricChange={setVolumeMetric}
        />
      </SurfaceCard>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Open Body Measurements"
        onPress={onOpenMeasurements}
        style={({ pressed }) => [
          styles.bodyBanner,
          pressed && styles.bodyBannerPressed,
        ]}
      >
        <View style={styles.bodyHeader}>
          <View style={styles.bodyTitleRow}>
            <Ruler size={18} color={colors.crimsonPrimary} strokeWidth={2.2} />
            <Text style={styles.bodyTitle}>BODY MEASUREMENTS</Text>
          </View>
          <View style={styles.bodyActionRow}>
            <Text style={styles.bodyActionText}>
              {bodySummary ? bodySummary.dateLabel : 'Guide & Log'}
            </Text>
            <ChevronRight size={16} color={colors.inkSecondary} />
          </View>
        </View>

        {bodySummary ? (
          <View style={styles.bodyStatsRow}>
            {bodySummary.bw && (
              <View style={styles.bodyMetricPill}>
                <Text style={styles.bodyMetricLabel}>BODYWEIGHT</Text>
                <Text style={styles.bodyMetricValue}>
                  {bodySummary.bw}
                  {bodySummary.bwDelta !== null && bodySummary.bwDelta !== 0 ? (
                    <Text style={styles.bodyMetricDelta}>
                      {' '}
                      ({bodySummary.bwDelta > 0 ? '+' : '−'}
                      {Math.abs(bodySummary.bwDelta)})
                    </Text>
                  ) : null}
                </Text>
              </View>
            )}
            <View style={styles.bodyMetricPill}>
              <Text style={styles.bodyMetricLabel}>CHECK-INS</Text>
              <Text style={styles.bodyMetricValue}>
                {sortedBody.length} · {bodySummary.loggedSites} sites
              </Text>
            </View>
          </View>
        ) : (
          <Text style={styles.bodyEmpty}>
            Track bodyweight, body fat, and 13 tape sites with visual anatomical
            guides and over-time comparisons.
          </Text>
        )}
      </Pressable>

      <SurfaceCard label="Muscle balance & ratios">
        <View style={styles.muscleHeaderRow}>
          <Text style={styles.metaLine}>
            {coverage.workingSets.toLocaleString()} qualifying sets ·{' '}
            {coverage.rows.filter((r) => r.direct > 0).length} /{' '}
            {coverage.rows.length} groups direct
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Open full muscle coverage breakdown"
            onPress={() => setCoverageOpen(true)}
            style={({ pressed }) => [
              styles.inlineLink,
              pressed && styles.inlineLinkPressed,
            ]}
          >
            <Text style={styles.inlineLinkText}>Breakdown</Text>
            <ChevronRight size={14} color={colors.inkPrimary} />
          </Pressable>
        </View>

        <View
          style={styles.mapFigures}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          {anatomy.map((side, i) => (
            <Svg
              key={i}
              viewBox={`${i * 724} 55 724 1330`}
              width="46%"
              height={compact ? 172 : 196}
            >
              {side.map(([group, d]) => {
                const row = coverage.rows.find((r) => r.group === group);
                return (
                  <Path
                    key={group ?? 'base'}
                    d={d}
                    fill={row ? FOCUS_COLORS[row.level] : colors.anatomyBase}
                    stroke={
                      group === selectedMuscle
                        ? colors.inkPrimary
                        : colors.surfaceCard
                    }
                    strokeWidth={group === selectedMuscle ? 8 : 3}
                    {...svgPressProps(group ? () => setSelectedMuscle(group) : undefined)}
                  />
                );
              })}
            </Svg>
          ))}
        </View>

        <View style={styles.mapReadout}>
          <Text style={styles.mapReadoutText} accessibilityLiveRegion="polite">
            {activeMuscleRow
              ? `${activeMuscleRow.group} · ${activeMuscleRow.direct} direct · ${activeMuscleRow.secondary} secondary · ${activeMuscleRow.total} effective sets`
              : coverage.workingSets
                ? 'Tap any muscle region on the map to inspect effective volume.'
                : 'No working sets in this window.'}
          </Text>
        </View>

        <View style={styles.divider} />

        <Text style={styles.subCaption}>ANTAGONIST EFFECTIVE VOLUME</Text>
        <View style={styles.ratioList}>
          {ratios.map((pair) => {
            const total = pair.leftSets + pair.rightSets;
            const leftPct = total > 0 ? Math.round(pair.leftShare * 100) : 50;
            const ratioLabel =
              pair.ratio !== null
                ? `${pair.ratio.toFixed(2)} : 1`
                : pair.leftSets > 0
                  ? `${pair.leftSets} : 0`
                  : '—';
            return (
              <View key={pair.id} style={styles.ratioItem}>
                <View style={styles.ratioTop}>
                  <Text style={styles.ratioPairTitle}>
                    {pair.leftLabel} : {pair.rightLabel}
                  </Text>
                  <Text style={styles.ratioValue}>{ratioLabel}</Text>
                </View>
                <View style={styles.ratioTrack}>
                  {total > 0 ? (
                    <>
                      <View
                        style={[
                          styles.ratioLeftFill,
                          { width: `${leftPct}%` },
                        ]}
                      />
                      <View
                        style={[
                          styles.ratioRightFill,
                          { width: `${100 - leftPct}%` },
                        ]}
                      />
                    </>
                  ) : null}
                  <View style={styles.ratioMidTick} />
                </View>
                <View style={styles.ratioBottom}>
                  <Text style={styles.ratioSets}>
                    {pair.leftLabel} {pair.leftSets} sets
                  </Text>
                  <Text style={styles.ratioSets}>
                    {pair.rightLabel} {pair.rightSets} sets
                  </Text>
                </View>
              </View>
            );
          })}
        </View>
      </SurfaceCard>

      <SurfaceCard label="12-week consistency & density">
        <ConsistencyHeatmapView data={heatmap} />
      </SurfaceCard>

      <SurfaceCard label="Rep-range & effort split">
        <RepRangeSplitView data={repSplit} />
      </SurfaceCard>

      <SurfaceCard label="Overload & stall radar">
        <SegmentedBar
          compact
          value={radarTab}
          onChange={(next) => {
            setRadarTab(next);
            setRadarExpanded(false);
          }}
          options={[
            {
              value: 'progressing',
              label: `Up (${radar.progressing.length})`,
            },
            {
              value: 'plateau',
              label: `Flat (${radar.plateau.length})`,
            },
            {
              value: 'declining',
              label: `Down (${radar.declining.length})`,
            },
          ]}
        />

        {!radar.all.length ? (
          <Text style={styles.metaLine}>
            Log at least 3 completed sessions on an Exercise to track overload
            slope.
          </Text>
        ) : !radarItems.length ? (
          <Text style={styles.metaLine}>
            No Exercises currently in the {radarTab} band.
          </Text>
        ) : (
          <View style={styles.radarList}>
            {(radarExpanded ? radarItems : radarItems.slice(0, 6)).map((item, idx) => {
              const tone =
                item.status === 'progressing'
                  ? colors.completeGreen
                  : item.status === 'declining'
                    ? colors.danger
                    : colors.inkSecondary;
              const TrendIcon =
                item.status === 'progressing'
                  ? TrendingUp
                  : item.status === 'declining'
                    ? TrendingDown
                    : Minus;
              const sign = item.deltaPercent > 0 ? '+' : '';
              return (
                <Pressable
                  key={item.exerciseId}
                  accessibilityRole="button"
                  accessibilityLabel={`Inspect ${item.exerciseName}, ${sign}${item.deltaPercent}%`}
                  onPress={() => onSelectExercise(item.exerciseId)}
                  style={({ pressed }) => [
                    styles.radarRow,
                    idx > 0 && styles.rowDivider,
                    pressed && styles.rowPressed,
                  ]}
                >
                  <View style={styles.radarLeft}>
                    <Text style={styles.radarName} numberOfLines={1}>
                      {item.exerciseName}
                    </Text>
                    <Text style={styles.radarMeta}>
                      {item.sessionCount} sessions · Latest {item.latestValue}{' '}
                      {item.unitLabel}
                    </Text>
                  </View>
                  <View style={styles.radarRight}>
                    <TrendIcon size={14} color={tone} strokeWidth={2.3} />
                    <Text style={[styles.radarDelta, { color: tone }]}>
                      {sign}
                      {item.deltaPercent}%
                    </Text>
                    <ChevronRight size={15} color={colors.inkMuted} />
                  </View>
                </Pressable>
              );
            })}
            {radarItems.length > 6 && (
              <Pressable
                accessibilityRole="button"
                onPress={() => setRadarExpanded((prev) => !prev)}
                style={({ pressed }) => [
                  styles.showMoreBtn,
                  pressed && styles.rowPressed,
                ]}
              >
                <Text style={styles.showMoreText}>
                  {radarExpanded
                    ? 'Show top 6'
                    : `Show all (${radarItems.length})`}
                </Text>
              </Pressable>
            )}
          </View>
        )}
      </SurfaceCard>

      {coverageOpen && (
        <MuscleCoverage
          catalog={catalog}
          now={now}
          initialPeriod={period}
          periods={['4W', '12W', 'All time']}
          close={() => setCoverageOpen(false)}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: {
    gap: spacing.card,
  },
  rangeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  rangeCaption: {
    ...typography.micro,
    color: colors.inkMuted,
  },
  rangeControl: {
    width: 176,
  },
  bodyBanner: {
    backgroundColor: colors.surfaceCard,
    borderColor: colors.borderSubtle,
    borderWidth: 1,
    borderRadius: radii.card,
    padding: spacing.card,
    gap: spacing.sm,
  },
  bodyBannerPressed: {
    backgroundColor: colors.surfaceElevated,
  },
  bodyHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  bodyTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  bodyTitle: {
    ...typography.sectionHeader,
    color: colors.inkPrimary,
  },
  bodyActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  bodyActionText: {
    ...typography.meta,
    color: colors.inkSecondary,
    fontVariant: ['tabular-nums'],
  },
  bodyStatsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  bodyMetricPill: {
    flexGrow: 1,
    flexBasis: '45%',
    backgroundColor: colors.surfaceRecessed,
    borderRadius: radii.input,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    gap: 2,
  },
  bodyMetricLabel: {
    ...typography.micro,
    fontSize: 10,
    color: colors.inkMuted,
  },
  bodyMetricValue: {
    ...typography.bodyStrong,
    fontSize: 14,
    color: colors.inkPrimary,
    fontVariant: ['tabular-nums'],
  },
  bodyMetricDelta: {
    color: colors.inkSecondary,
    fontFamily: fonts.bodyMedium,
  },
  bodyEmpty: {
    ...typography.meta,
    color: colors.inkSecondary,
  },
  muscleHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    flexWrap: 'wrap',
  },
  metaLine: {
    ...typography.meta,
    color: colors.inkSecondary,
    fontVariant: ['tabular-nums'],
  },
  inlineLink: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 34,
    paddingHorizontal: spacing.sm,
    borderRadius: radii.badge + 2,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    gap: 2,
  },
  inlineLinkPressed: {
    backgroundColor: colors.surfaceInteractive,
  },
  inlineLinkText: {
    ...typography.micro,
    color: colors.inkPrimary,
  },
  mapFigures: {
    flexDirection: 'row',
    justifyContent: 'space-evenly',
    paddingVertical: spacing.xs,
  },
  mapReadout: {
    backgroundColor: colors.surfaceRecessed,
    borderRadius: radii.input,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  mapReadoutText: {
    ...typography.meta,
    color: colors.inkPrimary,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  divider: {
    height: 1,
    backgroundColor: colors.borderSubtle,
  },
  subCaption: {
    ...typography.micro,
    color: colors.inkMuted,
  },
  ratioList: {
    gap: spacing.md,
  },
  ratioItem: {
    gap: 6,
  },
  ratioTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  ratioPairTitle: {
    ...typography.bodyStrong,
    fontSize: 13,
    color: colors.inkPrimary,
  },
  ratioValue: {
    ...typography.bodyStrong,
    fontSize: 13,
    color: colors.inkPrimary,
    fontVariant: ['tabular-nums'],
  },
  ratioTrack: {
    height: 8,
    borderRadius: radii.bar,
    backgroundColor: colors.surfaceRecessed,
    overflow: 'hidden',
    flexDirection: 'row',
    position: 'relative',
  },
  ratioLeftFill: {
    height: '100%',
    backgroundColor: colors.crimsonPrimary,
  },
  ratioRightFill: {
    height: '100%',
    backgroundColor: colors.inkSecondary,
  },
  ratioMidTick: {
    position: 'absolute',
    left: '50%',
    top: 0,
    bottom: 0,
    width: 2,
    marginLeft: -1,
    backgroundColor: colors.obsidianGround,
  },
  ratioBottom: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  ratioSets: {
    ...typography.micro,
    color: colors.inkMuted,
    fontVariant: ['tabular-nums'],
  },
  radarList: {
    marginTop: 2,
  },
  radarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: touchTargets.minimum + 6,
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
  radarLeft: {
    flex: 1,
    gap: 2,
  },
  radarName: {
    ...typography.bodyStrong,
    fontSize: 14,
    color: colors.inkPrimary,
  },
  radarMeta: {
    ...typography.meta,
    color: colors.inkMuted,
    fontVariant: ['tabular-nums'],
  },
  radarRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  radarDelta: {
    ...typography.bodyStrong,
    fontSize: 13,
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
