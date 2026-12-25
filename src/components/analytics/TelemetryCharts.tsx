import {
  useEffect,
  useRef,
  useState,
  type ComponentRef,
  type ReactNode,
} from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import Svg, {
  Circle,
  G,
  Line,
  Polyline,
  Rect,
  Text as SvgText,
} from 'react-native-svg';
import type {
  consistencyHeatmap,
  exerciseTelemetrySeries,
  repRangeAndEffortSplit,
  weeklyVolumeSeries,
} from '@/domain/analytics';
import type { measurementSeries } from '@/domain/measurements';
import { formatElapsedDuration } from '@/domain/sessions';
import type { WeightUnit } from '@/domain/types';
import {
  colors,
  fonts,
  radii,
  spacing,
  touchTargets,
  typography,
} from '@/theme/tokens';

function formatCompact(value: number): string {
  if (Math.abs(value) >= 10000) {
    return `${(value / 1000).toFixed(1)}k`;
  }
  if (Math.abs(value) >= 1000) {
    return `${(value / 1000).toFixed(1).replace(/\.0$/, '')}k`;
  }
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

function formatDelta(current: number, baseline: number, suffix: string): string {
  const diff = Math.round((current - baseline) * 10) / 10;
  if (diff === 0) return `0 ${suffix}`;
  const sign = diff > 0 ? '+' : '−';
  const pct =
    baseline > 0
      ? ` (${diff > 0 ? '+' : '−'}${Math.abs(
          Math.round(((current - baseline) * 1000) / baseline) / 10
        )}%)`
      : '';
  return `${sign}${Math.abs(diff).toLocaleString()} ${suffix}${pct}`;
}

export function SegmentedBar<T extends string>({
  options,
  value,
  onChange,
  compact = false,
}: {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (next: T) => void;
  compact?: boolean;
}) {
  return (
    <View
      style={[styles.segmentTrack, compact && styles.segmentTrackCompact]}
      accessibilityRole="tablist"
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            onPress={() => onChange(option.value)}
            style={({ pressed }) => [
              styles.segmentItem,
              compact && styles.segmentItemCompact,
              active && styles.segmentItemActive,
              pressed && !active && styles.segmentItemPressed,
            ]}
          >
            <Text
              numberOfLines={1}
              style={[
                compact ? styles.segmentLabelCompact : styles.segmentLabel,
                active && styles.segmentLabelActive,
              ]}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const MAX_CHART_POINTS = 40;

function ChartScroll({
  datasetKey,
  children,
}: {
  datasetKey: string;
  children: ReactNode;
}) {
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const lastScrolledKeyRef = useRef('');

  useEffect(() => {
    lastScrolledKeyRef.current = '';
    scrollRef.current?.scrollToEnd({ animated: false });
  }, [datasetKey]);

  return (
    <ScrollView
      ref={scrollRef}
      horizontal
      showsHorizontalScrollIndicator={false}
      onContentSizeChange={() => {
        if (lastScrolledKeyRef.current !== datasetKey) {
          lastScrolledKeyRef.current = datasetKey;
          scrollRef.current?.scrollToEnd({ animated: false });
        }
      }}
    >
      {children}
    </ScrollView>
  );
}

export function WeeklyVolumeChart({
  data,
  unit,
  metric,
  onMetricChange,
}: {
  data: ReturnType<typeof weeklyVolumeSeries>;
  unit: WeightUnit;
  metric: 'sets' | 'tonnage';
  onMetricChange: (next: 'sets' | 'tonnage') => void;
}) {
  const [selectedWeekStart, setSelectedWeekStart] = useState<string | null>(
    null
  );
  const [chartWidth, setChartWidth] = useState(296);

  const visibleData =
    data.length > MAX_CHART_POINTS ? data.slice(-MAX_CHART_POINTS) : data;
  const truncated = data.length > visibleData.length;
  const datasetKey = `w:${visibleData[0]?.weekStart ?? ''}:${visibleData[visibleData.length - 1]?.weekStart ?? ''}:${visibleData.length}`;
  const [lastDatasetKey, setLastDatasetKey] = useState(datasetKey);
  if (lastDatasetKey !== datasetKey) {
    setLastDatasetKey(datasetKey);
    if (selectedWeekStart !== null) setSelectedWeekStart(null);
  }

  if (!visibleData.length) {
    return (
      <Text style={styles.emptyCopy}>
        Complete at least one Session to plot weekly volume and rolling load.
      </Text>
    );
  }

  const foundIdx = selectedWeekStart
    ? visibleData.findIndex((d) => d.weekStart === selectedWeekStart)
    : -1;
  const activeIdx = foundIdx >= 0 ? foundIdx : visibleData.length - 1;
  const active = visibleData[activeIdx];
  const values = visibleData.map((d) =>
    metric === 'sets' ? d.workingSets : d.tonnage
  );
  const rolling = visibleData.map((d) =>
    metric === 'sets' ? d.rollingAvgSets : d.rollingAvgTonnage
  );
  const rawMax = Math.max(1, ...values, ...rolling);
  const axisMax =
    rawMax <= 10
      ? Math.ceil(rawMax / 2) * 2
      : Math.ceil(rawMax / 5) * 5;

  const yAxisW = 38;
  const padTop = 14;
  const padBottom = 22;
  const height = 166;
  const plotH = height - padTop - padBottom;
  const minColW = visibleData.length > 10 ? 30 : 24;
  const plotW = Math.max(chartWidth - yAxisW, visibleData.length * minColW);
  const svgW = yAxisW + plotW;
  const colW = plotW / visibleData.length;
  const barW = Math.max(8, Math.min(24, colW * 0.56));
  const yFor = (val: number) => padTop + plotH * (1 - val / axisMax);

  const avgPolyline = rolling
    .map((v, i) => `${(yAxisW + i * colW + colW / 2).toFixed(1)},${yFor(v).toFixed(1)}`)
    .join(' ');

  const suffix = metric === 'sets' ? 'sets' : unit;
  const activeVal = metric === 'sets' ? active.workingSets : active.tonnage;
  const activeAvg =
    metric === 'sets' ? active.rollingAvgSets : active.rollingAvgTonnage;

  return (
    <View style={styles.chartBlock}>
      <View style={styles.chartTopRow}>
        <View style={styles.readoutGroup} accessibilityLiveRegion="polite">
          <Text style={styles.readoutCaption}>
            WEEK OF {active.label.toUpperCase()} · {active.sessions}{' '}
            {active.sessions === 1 ? 'SESSION' : 'SESSIONS'}
          </Text>
          <View style={styles.readoutValueLine}>
            <Text style={styles.readoutBig}>
              {activeVal.toLocaleString()} {suffix}
            </Text>
            <Text style={styles.readoutSub}>
              4W avg {activeAvg.toLocaleString()} {suffix}
            </Text>
          </View>
        </View>
        <View style={styles.miniSwitch}>
          <SegmentedBar
            compact
            value={metric}
            onChange={onMetricChange}
            options={[
              { value: 'sets', label: 'Sets' },
              { value: 'tonnage', label: 'Tonnage' },
            ]}
          />
        </View>
      </View>

      <View
        onLayout={(e) => {
          const w = Math.floor(e.nativeEvent.layout.width);
          if (w > 0 && w !== chartWidth) setChartWidth(w);
        }}
      >
        <ChartScroll
          datasetKey={`w:${visibleData[0]?.weekStart ?? ''}:${visibleData[visibleData.length - 1]?.weekStart ?? ''}:${visibleData.length}`}
        >
          <View>
            <Svg width={svgW} height={height}>
              {[1, 0.5, 0].map((ratio) => {
                const y = padTop + plotH * (1 - ratio);
                const tickVal = Math.round(axisMax * ratio);
                return (
                  <G key={ratio}>
                    <Line
                      x1={yAxisW}
                      x2={svgW}
                      y1={y}
                      y2={y}
                      stroke={
                        ratio === 0 ? colors.borderStrong : colors.borderSubtle
                      }
                      strokeDasharray={ratio === 0 ? undefined : '3 4'}
                      strokeWidth={1}
                    />
                    <SvgText
                      x={yAxisW - 6}
                      y={y + 4}
                      fill={colors.inkMuted}
                      fontSize={10}
                      fontFamily={fonts.bodySemiBold}
                      textAnchor="end"
                    >
                      {formatCompact(tickVal)}
                    </SvgText>
                  </G>
                );
              })}

              {visibleData.map((d, i) => {
                const v = values[i];
                const barH = Math.max(v > 0 ? 3 : 0, (v / axisMax) * plotH);
                const x = yAxisW + i * colW + (colW - barW) / 2;
                const y = padTop + plotH - barH;
                const isSelected = i === activeIdx;
                return (
                  <Rect
                    key={d.weekStart}
                    x={x}
                    y={y}
                    width={barW}
                    height={barH}
                    rx={2}
                    fill={
                      isSelected
                        ? colors.crimsonPrimary
                        : colors.surfaceInteractive
                    }
                    stroke={isSelected ? undefined : colors.borderStrong}
                    strokeWidth={isSelected ? 0 : 1}
                  />
                );
              })}

              {visibleData.length > 1 && (
                <Polyline
                  points={avgPolyline}
                  fill="none"
                  stroke={colors.inkPrimary}
                  strokeWidth={2}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
              )}

              <Circle
                cx={yAxisW + activeIdx * colW + colW / 2}
                cy={yFor(rolling[activeIdx])}
                r={4}
                fill={colors.obsidianGround}
                stroke={colors.inkPrimary}
                strokeWidth={2}
              />

              {visibleData.map((d, i) => {
                const showLabel =
                  i === 0 ||
                  i === visibleData.length - 1 ||
                  i === activeIdx ||
                  (visibleData.length <= 6 && i % 2 === 0) ||
                  (visibleData.length > 6 && i % 3 === 0);
                if (!showLabel) return null;
                return (
                  <SvgText
                    key={`lbl-${d.weekStart}`}
                    x={yAxisW + i * colW + colW / 2}
                    y={height - 5}
                    fill={
                      i === activeIdx ? colors.inkPrimary : colors.inkMuted
                    }
                    fontSize={10}
                    fontFamily={fonts.bodySemiBold}
                    textAnchor="middle"
                  >
                    {d.label}
                  </SvgText>
                );
              })}
            </Svg>

            {visibleData.map((d, i) => (
              <Pressable
                key={`hit-${d.weekStart}`}
                accessibilityRole="button"
                accessibilityLabel={`Week of ${d.label}, ${values[i]} ${suffix}`}
                onPress={() => setSelectedWeekStart(d.weekStart)}
                style={{
                  position: 'absolute',
                  left: yAxisW + i * colW,
                  top: 0,
                  width: Math.max(colW, 24),
                  height,
                }}
              />
            ))}
          </View>
        </ChartScroll>
      </View>

      <View style={styles.legendRow}>
        <View style={styles.legendItem}>
          <View
            style={[
              styles.legendSwatch,
              { backgroundColor: colors.crimsonPrimary },
            ]}
          />
          <Text style={styles.legendText}>Selected week</Text>
        </View>
        <View style={styles.legendItem}>
          <View
            style={[
              styles.legendLine,
              { backgroundColor: colors.inkPrimary },
            ]}
          />
          <Text style={styles.legendText}>4-week rolling avg</Text>
        </View>
        {truncated && (
          <Text style={styles.legendText}>
            Latest {MAX_CHART_POINTS} of {data.length} weeks
          </Text>
        )}
      </View>
    </View>
  );
}

const HEAT_COLORS = [
  colors.surfaceRecessed,
  colors.borderStrong,
  colors.lightFocus,
  colors.moderateFocus,
  colors.crimsonPrimary,
] as const;

export function ConsistencyHeatmapView({
  data,
}: {
  data: ReturnType<typeof consistencyHeatmap>;
}) {
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const allCells = data.grid.flat();
  const activeDays = allCells.filter((c) => !c.isFuture && c.sets > 0);
  const activeCell =
    allCells.find((c) => c.dateKey === selectedKey) ??
    activeDays[activeDays.length - 1] ??
    allCells.find((c) => c.isToday) ??
    null;
  const activeDayIndex = activeCell
    ? activeDays.findIndex((c) => c.dateKey === activeCell.dateKey)
    : -1;

  function stepActiveDay(delta: -1 | 1) {
    if (!activeDays.length) return;
    if (activeDayIndex < 0) {
      setSelectedKey(activeDays[activeDays.length - 1].dateKey);
      return;
    }
    const nextIdx = Math.max(
      0,
      Math.min(activeDays.length - 1, activeDayIndex + delta)
    );
    setSelectedKey(activeDays[nextIdx].dateKey);
  }

  return (
    <View style={styles.chartBlock}>
      <View style={styles.telemetryGrid}>
        <View style={styles.telemetryCell}>
          <Text style={styles.telemetryCaption}>SESSIONS / WK</Text>
          <Text style={styles.telemetryNum}>{data.sessionsPerWeek}</Text>
        </View>
        <View style={styles.telemetryCell}>
          <Text style={styles.telemetryCaption}>AVG DURATION</Text>
          <Text style={styles.telemetryNum}>
            {data.avgDurationSeconds
              ? formatElapsedDuration(data.avgDurationSeconds)
              : '—'}
          </Text>
        </View>
        <View style={styles.telemetryCell}>
          <Text style={styles.telemetryCaption}>SETS / HOUR</Text>
          <Text style={styles.telemetryNum}>
            {data.setsPerHour !== null ? data.setsPerHour : '—'}
          </Text>
        </View>
        <View style={styles.telemetryCell}>
          <Text style={styles.telemetryCaption}>WK STREAK</Text>
          <Text style={styles.telemetryNum}>{data.currentWeekStreak}w</Text>
        </View>
      </View>

      <View
        style={styles.heatWrap}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <View style={styles.heatDays}>
          {['M', '', 'W', '', 'F', '', 'S'].map((lbl, idx) => (
            <View key={idx} style={styles.heatDayLabelBox}>
              <Text style={styles.heatDayLabel}>{lbl}</Text>
            </View>
          ))}
        </View>
        <View style={styles.heatCols}>
          {data.grid.map((col, wIdx) => (
            <View key={wIdx} style={styles.heatCol}>
              {col.map((cell) => {
                const isSelected = activeCell?.dateKey === cell.dateKey;
                return (
                  <View
                    key={cell.dateKey}
                    style={[
                      styles.heatCell,
                      {
                        backgroundColor: cell.isFuture
                          ? 'transparent'
                          : HEAT_COLORS[cell.intensity],
                        borderColor: isSelected
                          ? colors.inkPrimary
                          : cell.isToday
                            ? colors.inkSecondary
                            : cell.isFuture
                              ? colors.borderSubtle
                              : 'transparent',
                        borderWidth:
                          isSelected || cell.isToday || cell.isFuture ? 1 : 0,
                      },
                    ]}
                  />
                );
              })}
            </View>
          ))}
        </View>
      </View>

      <View style={styles.heatFooter}>
        <View style={styles.heatNavRow}>
          <Pressable
            disabled={activeDayIndex <= 0}
            accessibilityRole="button"
            accessibilityLabel="Previous training day"
            onPress={() => stepActiveDay(-1)}
            style={({ pressed }) => [
              styles.heatStepBtn,
              activeDayIndex <= 0 && styles.heatStepDisabled,
              pressed && styles.segmentItemPressed,
            ]}
          >
            <ChevronLeft size={16} color={colors.inkPrimary} />
          </Pressable>
          <Text
            style={[styles.heatSelection, { flex: 1 }]}
            accessibilityLiveRegion="polite"
          >
            {activeCell
              ? `${activeCell.dateKey} · ${activeCell.sets} qualifying ${
                  activeCell.sets === 1 ? 'set' : 'sets'
                }${
                  activeCell.sessions
                    ? ` · ${activeCell.sessions} ${
                        activeCell.sessions === 1 ? 'session' : 'sessions'
                      }`
                    : ''
                }`
              : 'No completed sessions in this 12-week window.'}
          </Text>
          <Pressable
            disabled={
              activeDayIndex < 0 || activeDayIndex >= activeDays.length - 1
            }
            accessibilityRole="button"
            accessibilityLabel="Next training day"
            onPress={() => stepActiveDay(1)}
            style={({ pressed }) => [
              styles.heatStepBtn,
              (activeDayIndex < 0 ||
                activeDayIndex >= activeDays.length - 1) &&
                styles.heatStepDisabled,
              pressed && styles.segmentItemPressed,
            ]}
          >
            <ChevronRight size={16} color={colors.inkPrimary} />
          </Pressable>
        </View>
        <View style={styles.heatScale}>
          <Text style={styles.legendText}>0</Text>
          {HEAT_COLORS.map((c, idx) => (
            <View
              key={idx}
              style={[
                styles.heatScaleSwatch,
                {
                  backgroundColor: c,
                  borderColor:
                    idx === 0 ? colors.borderSubtle : 'transparent',
                  borderWidth: idx === 0 ? 1 : 0,
                },
              ]}
            />
          ))}
          <Text style={styles.legendText}>25+</Text>
        </View>
      </View>
    </View>
  );
}

const ZONE_COLORS = {
  strength: colors.inkPrimary,
  hypertrophy: colors.crimsonPrimary,
  metabolic: colors.prGold,
} as const;

const EFFORT_COLORS = {
  working: colors.inkSecondary,
  failure: colors.failureOrange,
  dropset: colors.dropsetViolet,
} as const;

export function RepRangeSplitView({
  data,
}: {
  data: ReturnType<typeof repRangeAndEffortSplit>;
}) {
  if (!data.totalQualifyingSets) {
    return (
      <Text style={styles.emptyCopy}>
        No qualifying sets logged in this period.
      </Text>
    );
  }

  return (
    <View style={styles.chartBlock}>
      <View style={styles.stackedTrack}>
        {data.repZones.map((zone) =>
          zone.count > 0 ? (
            <View
              key={zone.key}
              style={{
                flex: zone.count,
                height: '100%',
                backgroundColor: ZONE_COLORS[zone.key],
              }}
            />
          ) : null
        )}
      </View>

      <View style={styles.breakdownList}>
        {data.repZones.map((zone) => (
          <View key={zone.key} style={styles.breakdownRow}>
            <View style={styles.breakdownLeft}>
              <View
                style={[
                  styles.legendSwatch,
                  { backgroundColor: ZONE_COLORS[zone.key] },
                ]}
              />
              <Text style={styles.breakdownLabel}>{zone.label}</Text>
              <Text style={styles.breakdownRange}>{zone.range} reps</Text>
            </View>
            <View style={styles.breakdownRight}>
              <Text style={styles.breakdownCount}>{zone.count}</Text>
              <Text style={styles.breakdownPct}>
                {Math.round(zone.share * 100)}%
              </Text>
            </View>
          </View>
        ))}
      </View>

      <View style={styles.effortDivider} />

      <Text style={styles.subSectionCaption}>SET EFFORT CATEGORIES</Text>
      <View style={styles.effortStrip}>
        {data.effortSplit.map((effort) => (
          <View key={effort.key} style={styles.effortCell}>
            <View style={styles.effortTop}>
              <View
                style={[
                  styles.effortDot,
                  { backgroundColor: EFFORT_COLORS[effort.key] },
                ]}
              />
              <Text style={styles.telemetryCaption}>
                {effort.label.toUpperCase()}
              </Text>
            </View>
            <Text style={styles.effortValue}>
              {effort.count}{' '}
              <Text style={styles.effortPct}>
                ({Math.round(effort.share * 100)}%)
              </Text>
            </Text>
          </View>
        ))}
      </View>
      {data.warmupSets > 0 && (
        <Text style={styles.footnote}>
          {data.warmupSets} warmup {data.warmupSets === 1 ? 'set' : 'sets'}{' '}
          logged and excluded from hypertrophy shares.
        </Text>
      )}
    </View>
  );
}

type ExerciseMetric = 'e1rm' | 'weight' | 'reps' | 'volume';

export function ExerciseTelemetryChart({
  points,
  unit,
  bodyweight,
}: {
  points: ReturnType<typeof exerciseTelemetrySeries>;
  unit: WeightUnit;
  bodyweight: boolean;
}) {
  const [metric, setMetric] = useState<ExerciseMetric>(
    bodyweight ? 'reps' : 'e1rm'
  );
  const [selectedId, setSelectedId] = useState<string>('');
  const [chartWidth, setChartWidth] = useState(296);

  const activeMetric: ExerciseMetric =
    bodyweight && (metric === 'e1rm' || metric === 'weight') ? 'reps' : metric;

  const metricOptions: { value: ExerciseMetric; label: string }[] = bodyweight
    ? [
        { value: 'reps', label: 'Reps' },
        { value: 'volume', label: 'Total Reps' },
      ]
    : [
        { value: 'e1rm', label: 'E1RM' },
        { value: 'weight', label: 'Load' },
        { value: 'reps', label: 'Reps' },
        { value: 'volume', label: 'Volume' },
      ];

  const visiblePoints =
    points.length > MAX_CHART_POINTS
      ? points.slice(-MAX_CHART_POINTS)
      : points;
  const truncated = points.length > visiblePoints.length;

  if (!visiblePoints.length) {
    return (
      <Text style={styles.emptyCopy}>
        No qualifying Sets logged for this Exercise yet.
      </Text>
    );
  }

  const foundPointIdx = selectedId
    ? visiblePoints.findIndex((p) => p.session.id === selectedId)
    : -1;
  const resolvedIdx =
    foundPointIdx >= 0 ? foundPointIdx : visiblePoints.length - 1;
  const active = visiblePoints[resolvedIdx];
  const first = points[0];
  const prev = resolvedIdx > 0 ? visiblePoints[resolvedIdx - 1] : null;
  const values = visiblePoints.map((p) => p[activeMetric]);
  const max = Math.max(...points.map((p) => p[activeMetric]));
  const visibleMax = Math.max(...values);
  const min = Math.min(...values);
  const padSpan =
    visibleMax === min
      ? Math.max(1, visibleMax * 0.1)
      : (visibleMax - min) * 0.12;
  const yMin = Math.max(0, min - padSpan);
  const yMax = visibleMax + padSpan;
  const suffix =
    activeMetric === 'reps' || (bodyweight && activeMetric === 'volume')
      ? 'reps'
      : unit;

  const yAxisW = 42;
  const padTop = 14;
  const padBottom = 22;
  const padRight = 14;
  const height = 176;
  const plotH = height - padTop - padBottom;
  const minStep = 34;
  const plotW = Math.max(
    chartWidth - yAxisW - padRight,
    Math.max(1, visiblePoints.length - 1) * minStep
  );
  const svgW = yAxisW + plotW + padRight;

  const coords = values.map((v, i) => ({
    x:
      visiblePoints.length === 1
        ? yAxisW + plotW / 2
        : yAxisW + (plotW * i) / (visiblePoints.length - 1),
    y:
      yMax === yMin
        ? padTop + plotH / 2
        : padTop + plotH * (1 - (v - yMin) / (yMax - yMin)),
  }));

  const baselineY = coords[0].y;
  const selectedCoord = coords[resolvedIdx];

  return (
    <View style={styles.chartBlock}>
      <SegmentedBar
        compact
        value={activeMetric}
        onChange={setMetric}
        options={metricOptions}
      />

      <View style={styles.exerciseReadout} accessibilityLiveRegion="polite">
        <View style={styles.exerciseReadoutTop}>
          <Text style={styles.readoutCaption}>
            {active.dateLabel.toUpperCase()} · {active.topSetLabel}
          </Text>
          {active.isPr && (
            <View style={styles.prTag}>
              <Text style={styles.prTagText}>PR</Text>
            </View>
          )}
        </View>
        <View style={styles.readoutValueLine}>
          <Text style={styles.readoutBig}>
            {active[activeMetric].toLocaleString()} {suffix}
          </Text>
          <Text style={styles.bestInline}>
            Best {max.toLocaleString()} {suffix}
          </Text>
        </View>
        <View style={styles.deltaRow}>
          <Text style={styles.deltaText}>
            vs start:{' '}
            <Text style={styles.deltaValue}>
              {formatDelta(active[activeMetric], first[activeMetric], suffix)}
            </Text>
          </Text>
          {prev && (
            <Text style={styles.deltaText}>
              vs prev:{' '}
              <Text style={styles.deltaValue}>
                {formatDelta(active[activeMetric], prev[activeMetric], suffix)}
              </Text>
            </Text>
          )}
        </View>
      </View>

      <View
        onLayout={(e) => {
          const w = Math.floor(e.nativeEvent.layout.width);
          if (w > 0 && w !== chartWidth) setChartWidth(w);
        }}
      >
        <ChartScroll
          datasetKey={`e:${visiblePoints[0]?.session.id ?? ''}:${visiblePoints[visiblePoints.length - 1]?.session.id ?? ''}:${visiblePoints.length}`}
        >
          <View>
            <Svg width={svgW} height={height}>
              {[1, 0.5, 0].map((ratio) => {
                const y = padTop + plotH * (1 - ratio);
                const tickVal = yMin + (yMax - yMin) * ratio;
                return (
                  <G key={ratio}>
                    <Line
                      x1={yAxisW}
                      x2={svgW - padRight}
                      y1={y}
                      y2={y}
                      stroke={
                        ratio === 0 ? colors.borderStrong : colors.borderSubtle
                      }
                      strokeDasharray={ratio === 0 ? undefined : '3 4'}
                      strokeWidth={1}
                    />
                    <SvgText
                      x={yAxisW - 6}
                      y={y + 4}
                      fill={colors.inkMuted}
                      fontSize={10}
                      fontFamily={fonts.bodySemiBold}
                      textAnchor="end"
                    >
                      {formatCompact(tickVal)}
                    </SvgText>
                  </G>
                );
              })}

              {visiblePoints.length > 1 && (
                <Line
                  x1={yAxisW}
                  x2={svgW - padRight}
                  y1={baselineY}
                  y2={baselineY}
                  stroke={colors.inkMuted}
                  strokeDasharray="2 4"
                  strokeWidth={1}
                />
              )}

              <Line
                x1={selectedCoord.x}
                x2={selectedCoord.x}
                y1={padTop}
                y2={padTop + plotH}
                stroke={colors.borderStrong}
                strokeDasharray="2 3"
                strokeWidth={1}
              />

              {visiblePoints.length > 1 && (
                <Polyline
                  points={coords
                    .map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`)
                    .join(' ')}
                  fill="none"
                  stroke={colors.crimsonPrimary}
                  strokeWidth={2.5}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
              )}

              {coords.map((c, i) => {
                const isSelected = i === resolvedIdx;
                const isPr = visiblePoints[i].isPr;
                return (
                  <Circle
                    key={visiblePoints[i].session.id}
                    cx={c.x}
                    cy={c.y}
                    r={isSelected ? 6 : isPr ? 4.5 : 3.5}
                    fill={
                      isSelected
                        ? colors.inkPrimary
                        : isPr
                          ? colors.prGold
                          : colors.surfaceCard
                    }
                    stroke={
                      isSelected
                        ? colors.crimsonPrimary
                        : isPr
                          ? colors.obsidianGround
                          : colors.crimsonPrimary
                    }
                    strokeWidth={isSelected ? 2.5 : 1.8}
                  />
                );
              })}

              {coords.map((c, i) => {
                const mid = Math.floor(visiblePoints.length / 2);
                const show =
                  i === 0 ||
                  i === visiblePoints.length - 1 ||
                  (visiblePoints.length >= 5 && i === mid);
                if (!show) return null;
                return (
                  <SvgText
                    key={`x-${visiblePoints[i].session.id}`}
                    x={c.x}
                    y={height - 5}
                    fill={
                      i === resolvedIdx ? colors.inkPrimary : colors.inkMuted
                    }
                    fontSize={10}
                    fontFamily={fonts.bodySemiBold}
                    textAnchor={
                      i === 0
                        ? 'start'
                        : i === visiblePoints.length - 1
                          ? 'end'
                          : 'middle'
                    }
                  >
                    {visiblePoints[i].dateLabel}
                  </SvgText>
                );
              })}
            </Svg>

            {coords.map((c, i) => (
              <Pressable
                key={`hit-${visiblePoints[i].session.id}`}
                accessibilityRole="button"
                accessibilityLabel={`${visiblePoints[i].dateLabel}, ${values[i]} ${suffix}`}
                onPress={() => setSelectedId(visiblePoints[i].session.id)}
                style={{
                  position: 'absolute',
                  left: c.x - touchTargets.minimum / 2,
                  top: c.y - touchTargets.minimum / 2,
                  width: touchTargets.minimum,
                  height: touchTargets.minimum,
                }}
              />
            ))}
          </View>
        </ChartScroll>
      </View>

      <View style={styles.legendRow}>
        <View style={styles.legendItem}>
          <View
            style={[
              styles.legendDot,
              { backgroundColor: colors.prGold },
            ]}
          />
          <Text style={styles.legendText}>PR session</Text>
        </View>
        <View style={styles.legendItem}>
          <View
            style={[
              styles.legendLine,
              { backgroundColor: colors.inkMuted },
            ]}
          />
          <Text style={styles.legendText}>Window baseline</Text>
        </View>
        {truncated && (
          <Text style={styles.legendText}>
            Latest {MAX_CHART_POINTS} of {points.length}
          </Text>
        )}
      </View>
    </View>
  );
}

export function MeasurementTrendChart({
  points,
  unitLabel,
  metricLabel,
}: {
  points: ReturnType<typeof measurementSeries>;
  unitLabel: string;
  metricLabel: string;
}) {
  const [selectedId, setSelectedId] = useState<string>('');
  const [chartWidth, setChartWidth] = useState(296);

  const visiblePoints =
    points.length > MAX_CHART_POINTS
      ? points.slice(-MAX_CHART_POINTS)
      : points;
  const truncated = points.length > visiblePoints.length;

  if (!visiblePoints.length) {
    return (
      <Text style={styles.emptyCopy}>
        Log at least one {metricLabel.toLowerCase()} check-in to plot trend
        history.
      </Text>
    );
  }

  const found = visiblePoints.findIndex((p) => p.entry.id === selectedId);
  const resolvedIdx = found >= 0 ? found : visiblePoints.length - 1;
  const active = visiblePoints[resolvedIdx];
  const first = points[0];
  const values = visiblePoints.map((p) => p.value);
  const max = Math.max(...values);
  const min = Math.min(...values);
  const padSpan = max === min ? Math.max(0.5, max * 0.05) : (max - min) * 0.16;
  const yMin = Math.max(0, min - padSpan);
  const yMax = max + padSpan;

  const yAxisW = 42;
  const padTop = 14;
  const padBottom = 22;
  const padRight = 14;
  const height = 166;
  const plotH = height - padTop - padBottom;
  const plotW = Math.max(
    chartWidth - yAxisW - padRight,
    Math.max(1, visiblePoints.length - 1) * 36
  );
  const svgW = yAxisW + plotW + padRight;

  const coords = values.map((v, i) => ({
    x:
      visiblePoints.length === 1
        ? yAxisW + plotW / 2
        : yAxisW + (plotW * i) / (visiblePoints.length - 1),
    y:
      yMax === yMin
        ? padTop + plotH / 2
        : padTop + plotH * (1 - (v - yMin) / (yMax - yMin)),
  }));
  const selectedCoord = coords[resolvedIdx];

  return (
    <View style={styles.chartBlock}>
      <View style={styles.exerciseReadout} accessibilityLiveRegion="polite">
        <Text style={styles.readoutCaption}>
          {metricLabel.toUpperCase()} · {active.dateLabel.toUpperCase()}
        </Text>
        <View style={styles.readoutValueLine}>
          <Text style={styles.readoutBig}>
            {active.value.toLocaleString()} {unitLabel}
          </Text>
          <Text style={styles.readoutSub}>
            vs start {formatDelta(active.value, first.value, unitLabel)}
          </Text>
        </View>
      </View>

      <View
        onLayout={(e) => {
          const w = Math.floor(e.nativeEvent.layout.width);
          if (w > 0 && w !== chartWidth) setChartWidth(w);
        }}
      >
        <ChartScroll
          datasetKey={`m:${metricLabel}:${visiblePoints[0]?.entry.id ?? ''}:${visiblePoints[visiblePoints.length - 1]?.entry.id ?? ''}:${visiblePoints.length}`}
        >
          <View>
            <Svg width={svgW} height={height}>
              {[1, 0.5, 0].map((ratio) => {
                const y = padTop + plotH * (1 - ratio);
                const tickVal = yMin + (yMax - yMin) * ratio;
                return (
                  <G key={ratio}>
                    <Line
                      x1={yAxisW}
                      x2={svgW - padRight}
                      y1={y}
                      y2={y}
                      stroke={
                        ratio === 0 ? colors.borderStrong : colors.borderSubtle
                      }
                      strokeDasharray={ratio === 0 ? undefined : '3 4'}
                      strokeWidth={1}
                    />
                    <SvgText
                      x={yAxisW - 6}
                      y={y + 4}
                      fill={colors.inkMuted}
                      fontSize={10}
                      fontFamily={fonts.bodySemiBold}
                      textAnchor="end"
                    >
                      {formatCompact(tickVal)}
                    </SvgText>
                  </G>
                );
              })}

              <Line
                x1={selectedCoord.x}
                x2={selectedCoord.x}
                y1={padTop}
                y2={padTop + plotH}
                stroke={colors.borderStrong}
                strokeDasharray="2 3"
                strokeWidth={1}
              />

              {visiblePoints.length > 1 && (
                <Polyline
                  points={coords
                    .map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`)
                    .join(' ')}
                  fill="none"
                  stroke={colors.crimsonPrimary}
                  strokeWidth={2.5}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
              )}

              {coords.map((c, i) => {
                const isSelected = i === resolvedIdx;
                return (
                  <Circle
                    key={visiblePoints[i].entry.id}
                    cx={c.x}
                    cy={c.y}
                    r={isSelected ? 6 : 4}
                    fill={isSelected ? colors.inkPrimary : colors.surfaceCard}
                    stroke={colors.crimsonPrimary}
                    strokeWidth={isSelected ? 2.5 : 2}
                  />
                );
              })}

              {coords.map((c, i) => {
                const show =
                  i === 0 ||
                  i === visiblePoints.length - 1 ||
                  i === resolvedIdx;
                if (!show) return null;
                return (
                  <SvgText
                    key={`mx-${visiblePoints[i].entry.id}`}
                    x={c.x}
                    y={height - 5}
                    fill={
                      i === resolvedIdx ? colors.inkPrimary : colors.inkMuted
                    }
                    fontSize={10}
                    fontFamily={fonts.bodySemiBold}
                    textAnchor={
                      i === 0
                        ? 'start'
                        : i === visiblePoints.length - 1
                          ? 'end'
                          : 'middle'
                    }
                  >
                    {visiblePoints[i].dateLabel}
                  </SvgText>
                );
              })}
            </Svg>

            {coords.map((c, i) => (
              <Pressable
                key={`mhit-${visiblePoints[i].entry.id}`}
                accessibilityRole="button"
                accessibilityLabel={`${visiblePoints[i].dateLabel}, ${values[i]} ${unitLabel}`}
                onPress={() => setSelectedId(visiblePoints[i].entry.id)}
                style={{
                  position: 'absolute',
                  left: c.x - touchTargets.minimum / 2,
                  top: c.y - touchTargets.minimum / 2,
                  width: touchTargets.minimum,
                  height: touchTargets.minimum,
                }}
              />
            ))}
          </View>
        </ChartScroll>
      </View>

      {truncated && (
        <Text style={styles.legendText}>
          Showing latest {MAX_CHART_POINTS} of {points.length} check-ins
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  segmentTrack: {
    flexDirection: 'row',
    backgroundColor: colors.surfaceRecessed,
    borderRadius: radii.control,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    padding: 3,
    gap: 3,
  },
  segmentTrackCompact: {
    borderRadius: radii.input,
    padding: 2,
    gap: 2,
  },
  segmentItem: {
    flex: 1,
    minHeight: touchTargets.minimum,
    borderRadius: radii.input - 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.sm,
  },
  segmentItemCompact: {
    minHeight: touchTargets.minimum,
    borderRadius: radii.badge + 2,
    paddingHorizontal: spacing.sm,
  },
  segmentItemActive: {
    backgroundColor: colors.surfaceInteractive,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  segmentItemPressed: {
    backgroundColor: colors.surfaceCard,
  },
  segmentLabel: {
    ...typography.bodyStrong,
    fontSize: 13,
    color: colors.inkSecondary,
  },
  segmentLabelCompact: {
    ...typography.micro,
    fontSize: 11,
    color: colors.inkSecondary,
  },
  segmentLabelActive: {
    color: colors.inkPrimary,
  },
  chartBlock: {
    gap: spacing.md,
  },
  chartTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.sm,
    flexWrap: 'wrap',
  },
  readoutGroup: {
    flex: 1,
    minWidth: 150,
    gap: 2,
  },
  readoutCaption: {
    ...typography.micro,
    color: colors.inkMuted,
    fontVariant: ['tabular-nums'],
  },
  readoutValueLine: {
    flexDirection: 'row',
    alignItems: 'baseline',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  readoutBig: {
    ...typography.metricLarge,
    fontSize: 26,
    color: colors.inkPrimary,
  },
  readoutSub: {
    ...typography.meta,
    color: colors.inkSecondary,
    fontVariant: ['tabular-nums'],
  },
  miniSwitch: {
    width: 136,
  },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.md,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  legendSwatch: {
    width: 10,
    height: 10,
    borderRadius: 2,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  legendLine: {
    width: 14,
    height: 2,
    borderRadius: 1,
  },
  legendText: {
    ...typography.micro,
    color: colors.inkMuted,
    fontVariant: ['tabular-nums'],
  },
  emptyCopy: {
    ...typography.meta,
    color: colors.inkSecondary,
  },
  telemetryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  telemetryCell: {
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
  telemetryCaption: {
    ...typography.micro,
    fontSize: 10,
    color: colors.inkMuted,
  },
  telemetryNum: {
    ...typography.metricLarge,
    fontSize: 22,
    lineHeight: 26,
    color: colors.inkPrimary,
  },
  heatWrap: {
    flexDirection: 'row',
    gap: 6,
    alignItems: 'stretch',
  },
  heatDays: {
    justifyContent: 'space-between',
    gap: 4,
  },
  heatDayLabelBox: {
    height: 16,
    justifyContent: 'center',
  },
  heatDayLabel: {
    ...typography.micro,
    fontSize: 9,
    color: colors.inkMuted,
    width: 12,
  },
  heatCols: {
    flex: 1,
    flexDirection: 'row',
    gap: 4,
  },
  heatCol: {
    flex: 1,
    gap: 4,
  },
  heatCell: {
    height: 16,
    borderRadius: 3,
  },
  heatFooter: {
    gap: spacing.sm,
  },
  heatNavRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  heatStepBtn: {
    width: touchTargets.minimum,
    height: touchTargets.minimum,
    borderRadius: radii.control,
    backgroundColor: colors.surfaceRecessed,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heatStepDisabled: {
    opacity: 0.35,
  },
  heatSelection: {
    ...typography.meta,
    color: colors.inkSecondary,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  heatScale: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 4,
  },
  heatScaleSwatch: {
    width: 10,
    height: 10,
    borderRadius: 2,
  },
  stackedTrack: {
    flexDirection: 'row',
    height: 12,
    borderRadius: radii.bar,
    overflow: 'hidden',
    backgroundColor: colors.surfaceRecessed,
    gap: 2,
  },
  breakdownList: {
    gap: spacing.xs,
  },
  breakdownRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  breakdownLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  breakdownLabel: {
    ...typography.bodyStrong,
    fontSize: 13,
    color: colors.inkPrimary,
  },
  breakdownRange: {
    ...typography.meta,
    color: colors.inkMuted,
    fontVariant: ['tabular-nums'],
  },
  breakdownRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  breakdownCount: {
    ...typography.bodyStrong,
    fontSize: 13,
    color: colors.inkPrimary,
    fontVariant: ['tabular-nums'],
  },
  breakdownPct: {
    ...typography.meta,
    color: colors.inkSecondary,
    width: 38,
    textAlign: 'right',
    fontVariant: ['tabular-nums'],
  },
  effortDivider: {
    height: 1,
    backgroundColor: colors.borderSubtle,
  },
  subSectionCaption: {
    ...typography.micro,
    color: colors.inkMuted,
  },
  effortStrip: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  effortCell: {
    flex: 1,
    backgroundColor: colors.surfaceRecessed,
    borderRadius: radii.input,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    padding: spacing.sm,
    gap: 4,
  },
  effortTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  effortDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  effortValue: {
    ...typography.bodyStrong,
    fontSize: 14,
    color: colors.inkPrimary,
    fontVariant: ['tabular-nums'],
  },
  effortPct: {
    ...typography.meta,
    color: colors.inkSecondary,
    fontVariant: ['tabular-nums'],
  },
  footnote: {
    ...typography.meta,
    color: colors.inkMuted,
  },
  exerciseReadout: {
    backgroundColor: colors.surfaceRecessed,
    borderRadius: radii.input,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    padding: spacing.md,
    gap: 4,
  },
  exerciseReadoutTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  prTag: {
    backgroundColor: colors.prGold,
    borderRadius: radii.badge,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  prTagText: {
    ...typography.micro,
    fontSize: 10,
    color: colors.obsidianGround,
  },
  bestInline: {
    ...typography.meta,
    color: colors.prGold,
    fontVariant: ['tabular-nums'],
  },
  deltaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
    marginTop: 2,
  },
  deltaText: {
    ...typography.meta,
    color: colors.inkMuted,
    fontVariant: ['tabular-nums'],
  },
  deltaValue: {
    color: colors.inkPrimary,
    fontFamily: fonts.bodySemiBold,
  },
});
