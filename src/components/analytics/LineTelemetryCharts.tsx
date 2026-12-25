import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, {
  Circle,
  G,
  Line,
  Polyline,
  Text as SvgText,
} from 'react-native-svg';
import { SegmentedBar } from '@/components/Controls';
import type { exerciseTelemetrySeries } from '@/domain/analytics';
import type { measurementSeries } from '@/domain/measurements';
import type { WeightUnit } from '@/domain/types';
import { colors, fonts, radii, spacing, typography } from '@/theme/tokens';

export const MAX_CHART_POINTS = 40;

export function formatCompact(value: number): string {
  if (Math.abs(value) >= 10000) {
    return `${(value / 1000).toFixed(1)}k`;
  }
  if (Math.abs(value) >= 1000) {
    return `${(value / 1000).toFixed(1).replace(/\.0$/, '')}k`;
  }
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

export function formatDelta(
  current: number,
  baseline: number,
  suffix: string
): string {
  const diff = Math.round((current - baseline) * 10) / 10;
  if (diff === 0) return `0 ${suffix}`;
  const sign = diff > 0 ? '+' : '−';
  const pctVal =
    baseline > 0
      ? Math.round(((current - baseline) * 1000) / baseline) / 10
      : 0;
  const pct =
    baseline > 0 && pctVal !== 0
      ? ` (${pctVal > 0 ? '+' : '−'}${Math.abs(pctVal)}%)`
      : '';
  return `${sign}${Math.abs(diff).toLocaleString()} ${suffix}${pct}`;
}

export function ChartScroll({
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

interface LinePoint {
  id: string;
  value: number;
  dateLabel: string;
  isPr?: boolean;
}

function SvgLineChart({
  points,
  selectedIdx,
  yMin,
  yMax,
  height,
  minStep,
  unitSuffix,
  datasetKey,
  showBaseline = false,
  showMidLabel = false,
  onSelect,
}: {
  points: readonly LinePoint[];
  selectedIdx: number;
  yMin: number;
  yMax: number;
  height: number;
  minStep: number;
  unitSuffix: string;
  datasetKey: string;
  showBaseline?: boolean;
  showMidLabel?: boolean;
  onSelect: (id: string) => void;
}) {
  const [chartWidth, setChartWidth] = useState(296);

  const yAxisW = 42;
  const padTop = 14;
  const padBottom = 22;
  const padRight = 14;
  const plotH = height - padTop - padBottom;
  const plotW = Math.max(
    chartWidth - yAxisW - padRight,
    Math.max(1, points.length - 1) * minStep
  );
  const svgW = yAxisW + plotW + padRight;

  const coords = points.map((p, i) => ({
    x:
      points.length === 1
        ? yAxisW + plotW / 2
        : yAxisW + (plotW * i) / (points.length - 1),
    y:
      yMax === yMin
        ? padTop + plotH / 2
        : padTop + plotH * (1 - (p.value - yMin) / (yMax - yMin)),
  }));

  const baselineY = coords[0].y;
  const selectedCoord = coords[selectedIdx];
  const last = points.length - 1;
  const mid = Math.floor(points.length / 2);

  return (
    <View
      onLayout={(e) => {
        const w = Math.floor(e.nativeEvent.layout.width);
        if (w > 0 && w !== chartWidth) setChartWidth(w);
      }}
    >
      <ChartScroll datasetKey={datasetKey}>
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

            {showBaseline && points.length > 1 && (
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

            {points.length > 1 && (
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
              const isSelected = i === selectedIdx;
              const isPr = Boolean(points[i].isPr);
              return (
                <Circle
                  key={points[i].id}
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
              const nearSelected =
                !showMidLabel &&
                selectedIdx !== 0 &&
                selectedIdx !== last &&
                Math.abs(i - selectedIdx) === 1;
              const show = showMidLabel
                ? i === 0 || i === last || (points.length >= 5 && i === mid)
                : i === selectedIdx ||
                  ((i === 0 || i === last) && !nearSelected);
              if (!show) return null;
              return (
                <SvgText
                  key={`x-${points[i].id}`}
                  x={c.x}
                  y={height - 5}
                  fill={i === selectedIdx ? colors.inkPrimary : colors.inkMuted}
                  fontSize={10}
                  fontFamily={fonts.bodySemiBold}
                  textAnchor={i === 0 ? 'start' : i === last ? 'end' : 'middle'}
                >
                  {points[i].dateLabel}
                </SvgText>
              );
            })}
          </Svg>

          {/* Partitioned full-height hit columns prevent adjacent-point overlap and edge overflow. */}
          {coords.map((c, i) => {
            const leftEdge =
              i === 0 ? yAxisW : (coords[i - 1].x + c.x) / 2;
            const rightEdge =
              i === last ? svgW : (c.x + coords[i + 1].x) / 2;
            return (
              <Pressable
                key={`hit-${points[i].id}`}
                accessibilityRole="button"
                accessibilityLabel={`${points[i].dateLabel}, ${points[i].value} ${unitSuffix}`}
                onPress={() => onSelect(points[i].id)}
                style={{
                  position: 'absolute',
                  left: leftEdge,
                  top: 0,
                  width: Math.max(1, rightEdge - leftEdge),
                  height,
                }}
              />
            );
          })}
        </View>
      </ChartScroll>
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

      <SvgLineChart
        points={visiblePoints.map((p) => ({
          id: p.session.id,
          value: p[activeMetric],
          dateLabel: p.dateLabel,
          isPr: p.isPr,
        }))}
        selectedIdx={resolvedIdx}
        yMin={yMin}
        yMax={yMax}
        height={176}
        minStep={34}
        unitSuffix={suffix}
        datasetKey={`e:${visiblePoints[0]?.session.id ?? ''}:${visiblePoints[visiblePoints.length - 1]?.session.id ?? ''}:${visiblePoints.length}`}
        showBaseline
        showMidLabel
        onSelect={setSelectedId}
      />

      <View style={styles.legendRow}>
        <View style={styles.legendItem}>
          <View
            style={[styles.legendDot, { backgroundColor: colors.prGold }]}
          />
          <Text style={styles.legendText}>PR session</Text>
        </View>
        <View style={styles.legendItem}>
          <View
            style={[styles.legendLine, { backgroundColor: colors.inkMuted }]}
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

      <SvgLineChart
        points={visiblePoints.map((p) => ({
          id: p.entry.id,
          value: p.value,
          dateLabel: p.dateLabel,
        }))}
        selectedIdx={resolvedIdx}
        yMin={yMin}
        yMax={yMax}
        height={166}
        minStep={36}
        unitSuffix={unitLabel}
        datasetKey={`m:${metricLabel}:${visiblePoints[0]?.entry.id ?? ''}:${visiblePoints[visiblePoints.length - 1]?.entry.id ?? ''}:${visiblePoints.length}`}
        onSelect={setSelectedId}
      />

      {truncated && (
        <Text style={styles.legendText}>
          Showing latest {MAX_CHART_POINTS} of {points.length} check-ins
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  chartBlock: {
    gap: spacing.md,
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
