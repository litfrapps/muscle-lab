import { useEffect, useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { ChevronDown, ChevronUp, ScanFace, Target, X } from 'lucide-react-native';
import {
  DraggableSheetContainer,
  PressScale,
  useSlidingIndicator,
} from '@/components/Motion';
import { useActiveSession } from '@/data/ActiveSessionProvider';
import { MOTION_EASING } from '@/theme/motion';
import { triggerLightHaptic, triggerSelectionHaptic } from '@/utils/haptics';
import type { Exercise, MuscleGroup } from '@/domain/types';
import {
  periodSessions,
  type AnalyticsPeriod,
} from '@/domain/analytics';
import {
  COVERAGE_PERIODS, muscleCoverage,
} from '@/domain/volume';
import { colors, fonts, radii, spacing, touchTargets, typography } from '@/theme/tokens';
import { anatomy } from './anatomy';
import { ui } from './Controls';
import { svgPressProps } from './svgPressProps';

const focusColors = {
  'No direct sets': colors.noDirectSets,
  Light: colors.lightFocus,
  Moderate: colors.moderateFocus,
  High: colors.crimsonPrimary,
};
const sets = (n: number) => n + (n === 1 ? ' set' : ' sets');

function AnimatedCoverageBar({
  ratio,
  color,
  index,
}: {
  ratio: number;
  color: string;
  index: number;
}) {
  const reduced = useReducedMotion();
  const scaleX = useSharedValue(reduced ? ratio : 0);

  useEffect(() => {
    if (reduced) {
      scaleX.set(ratio);
      return;
    }
    scaleX.set(0);
    scaleX.set(
      withDelay(
        Math.min(index, 11) * 24,
        withTiming(ratio, { duration: 300, easing: MOTION_EASING.easeOut })
      )
    );
  }, [index, ratio, reduced, scaleX]);

  const fillStyle = useAnimatedStyle(() => ({
    transform: [{ scaleX: scaleX.get() }],
  }));

  return (
    <Animated.View
      style={[
        styles.fill,
        { backgroundColor: color },
        fillStyle,
      ]}
    />
  );
}

export function MuscleCoverage({
  catalog,
  now,
  close,
  initialPeriod = 'Last 7 days',
  periods = COVERAGE_PERIODS,
}: {
  catalog: Map<string, Exercise>;
  now: Date;
  close: () => void;
  initialPeriod?: AnalyticsPeriod;
  periods?: readonly AnalyticsPeriod[];
}) {
  const { completedSessions, settings } = useActiveSession();
  const insets = useSafeAreaInsets();
  const unit = settings.preferredUnit;
  const [period, setPeriod] = useState<AnalyticsPeriod>(initialPeriod);
  const { onItemLayout, indicatorStyle, hasLayout } =
    useSlidingIndicator(period);
  const [selected, select] = useState<MuscleGroup>();
  const [expanded, expand] = useState<MuscleGroup[]>([]);
  const { width, height, fontScale } = useWindowDimensions();
  const compact = width < 380;
  const inset = compact ? 10 : spacing.md;
  const rowStyle = [styles.row, { paddingHorizontal: inset, gap: compact ? 5 : spacing.sm }];
  const diagramHeight = Math.max(190, Math.min(300, height * 0.3));
  const { rows, workingSets, tonnage, unmapped } = useMemo(
    () => muscleCoverage(periodSessions(completedSessions, period, now), catalog, unit),
    [completedSessions, period, now, catalog, unit]
  );
  const current = rows.find(row => row.group === selected);
  const missing = rows.filter(row => !row.direct).map(row => row.group);
  const max = rows[0].direct;
  const leaders = rows.filter(row => row.direct === max).map(row => row.group);
  const load = (n: number) => n.toLocaleString(undefined, { maximumFractionDigits: 1 }) + ' ' + unit;

  return (
    <Modal visible transparent statusBarTranslucent animationType="none" onRequestClose={close}>
      <GestureHandlerRootView style={styles.flex}>
        <DraggableSheetContainer
          onClose={close}
          onSnapBack={() => triggerLightHaptic(settings.hapticsEnabled)}
          containerStyle={[
            ui.modalAnimated,
            compact && { paddingHorizontal: spacing.sm },
            {
              paddingTop: Math.max(spacing.screen, insets.top + spacing.sm),
              paddingBottom: Math.max(spacing.screen, insets.bottom + spacing.sm),
            },
          ]}
          panelStyle={[ui.panel, styles.panel, compact && { paddingHorizontal: spacing.md }]}
            header={
              <>
                <View style={ui.line}>
                  <ScanFace size={23} color={colors.crimsonPrimary} />
                  <Text accessibilityRole="header" style={styles.title}>Muscle coverage</Text>
                  <PressScale scaleDown={0.94} accessibilityRole="button" accessibilityLabel="Close muscle coverage"
                    style={styles.close} onPress={close}>
                    <X color={colors.inkSecondary} size={20} />
                  </PressScale>
                </View>
                <View style={styles.periods}>
                  <Animated.View pointerEvents="none" style={[styles.periodIndicator, indicatorStyle]} />
                  {periods.map(option => (
                    <Pressable key={option} accessibilityRole="tab"
                      accessibilityState={{ selected: period === option }}
                      onLayout={onItemLayout(option)}
                      style={[styles.tab, period === option && !hasLayout && styles.active]}
                      onPress={() => {
                        if (period !== option) {
                          triggerSelectionHaptic(settings.hapticsEnabled);
                          setPeriod(option);
                          select(undefined);
                          expand([]);
                        }
                      }}>
                      <Text style={[styles.name, period !== option && styles.muted]}>{option}</Text>
                    </Pressable>
                  ))}
                </View>
              </>
            }
          >
            <ScrollView key={period} showsVerticalScrollIndicator={false}>
            <View style={[ui.line, styles.stats]}>
              {[
                ['Working sets', workingSets.toLocaleString()],
                ['Tonnage', load(tonnage)],
                ['Direct work', (rows.length - missing.length) + ' / ' + rows.length],
              ].map(([label, value]) => (
                <View key={label} style={styles.stat}>
                  <Text style={styles.caption}>{label}</Text>
                  <Text style={[styles.metric, compact && { fontSize: 22 }]}>{value}</Text>
                </View>
              ))}
            </View>
            <View style={styles.figures} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              {anatomy.map((side, i) => (
                <Svg key={i} viewBox={i * 724 + ' 55 724 1330'} width="47%" height={diagramHeight}>
                  {side.map(([group, d]) => {
                    const row = rows.find(r => r.group === group);
                    return (
                      <Path key={group ?? 'base'} d={d}
                        fill={row ? focusColors[row.level] : colors.anatomyBase}
                        stroke={group === selected ? colors.inkPrimary : colors.surfaceCard}
                        strokeWidth={group === selected ? 8 : 3}
                        {...svgPressProps(group ? () => select(group) : undefined)} />
                    );
                  })}
                </Svg>
              ))}
            </View>
            <View style={[ui.line, styles.legend]}>
              {Object.entries(focusColors).map(([label, color]) => (
                <View style={styles.key} key={label}>
                  <View style={[styles.swatch, { backgroundColor: color }]} />
                  <Text style={styles.keyLabel}>{label}</Text>
                </View>
              ))}
            </View>
            <Text accessibilityLiveRegion="polite" style={styles.selection}>
              {current ? <><Text style={styles.name}>{current.group}</Text> · {sets(current.direct)} · {current.secondary} secondary · {load(current.tonnage)}</>
                : workingSets ? 'Tap a muscle to see its sets' : 'No working sets in this period.'}
            </Text>
            <View style={rowStyle}>
              <Text style={[styles.caption, styles.flex]}>Muscle group</Text>
              <Text style={[styles.caption, styles.share]}>Share</Text>
              <Text style={[styles.caption, styles.count]}>Sets</Text>
              <View style={styles.arrow} />
            </View>
            {rows.map((row, rowIndex) => {
              const { group, direct, secondary, level } = row;
              const open = expanded.includes(group);
              const Chevron = open ? ChevronUp : ChevronDown;
              const share = Math.round(row.share * 100) + '%';
              const ratio = max ? direct / max : 0;
              return (
                <View key={group} style={[styles.group, open && styles.highlight]}>
                  <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }}
                    accessibilityLabel={group + ', ' + share + ', ' + sets(direct) + ' direct, ' + level}
                    style={({ pressed }) => [rowStyle, styles.summary, pressed && styles.highlight]}
                    onPress={() => {
                      select(group);
                      expand(open ? expanded.filter(g => g !== group) : [...expanded, group]);
                    }}>
                    <View style={[styles.flex, styles.barCell]}>
                      <Text style={[styles.name, { width: 74 * fontScale }]}>{group}</Text>
                      <View style={styles.track}>
                        <AnimatedCoverageBar
                          ratio={ratio}
                          color={focusColors[level]}
                          index={rowIndex}
                        />
                      </View>
                    </View>
                    <Text style={[styles.name, styles.muted, styles.share]}>{share}</Text>
                    <Text style={[styles.name, styles.count]}>{direct}</Text>
                    <Chevron size={18} color={open ? colors.inkPrimary : colors.inkSecondary} />
                  </Pressable>
                  {open && (
                    <View style={[styles.details, { paddingHorizontal: inset }]}>
                      <Text style={styles.name}>{sets(direct)} direct · {secondary} secondary · {load(row.tonnage)}</Text>
                      {!row.total && <Text style={ui.meta}>No work logged in this period.</Text>}
                      {Array.from(row.details, ([name, detail]) => (
                        <View key={name} style={ui.line}>
                          <Text style={[ui.meta, styles.flex]}>{name}</Text>
                          <Text style={ui.meta}>
                            {[detail.direct && sets(detail.direct), detail.secondary && detail.secondary + ' secondary'].filter(Boolean).join(' · ')}
                          </Text>
                        </View>
                      ))}
                      <View style={[ui.line, styles.group, styles.total]}>
                        <Text style={[ui.meta, styles.flex]}>Effective volume</Text>
                        <Text style={styles.name}>{sets(row.total)}</Text>
                      </View>
                    </View>
                  )}
                </View>
              );
            })}
            <View style={styles.notes}>
              {!!max && <View style={ui.line}>
                <Target size={20} color={colors.danger} />
                <Text style={[ui.body, styles.flex]}>
                  {missing.length ? 'No direct sets for ' + missing.join(', ') + '. ' : 'All groups had direct work. '}
                  {leaders.join(', ')} {leaders.length === 1 ? 'leads' : 'tied'} with {sets(max)}{leaders.length > 1 && ' each'}.
                </Text>
              </View>}
              {!!unmapped && <Text style={ui.meta}>{sets(unmapped)} could not be matched to a muscle group.</Text>}
              <Text style={ui.meta}>
                Share counts direct working sets. Bars compare each group with the highest set count. Secondary sets add ½ each to effective volume and count toward coverage on Home.
              </Text>
              <Text style={ui.meta}>
                Light is under 8%, moderate is 8% to under 18%, and high is 18% or more. These describe your split, not training targets.
              </Text>
            </View>
          </ScrollView>
        </DraggableSheetContainer>
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  muted: { color: colors.inkSecondary },
  panel: { maxWidth: 460, paddingTop: spacing.sm, gap: spacing.xs },
  title: { ...ui.title, fontFamily: fonts.displayBold, textTransform: 'uppercase', flex: 1 },
  close: { width: touchTargets.minimum, height: touchTargets.minimum, alignItems: 'center', justifyContent: 'center', marginRight: -10 },
  periods: { flexDirection: 'row', position: 'relative', borderBottomWidth: 1, borderColor: colors.borderStrong },
  periodIndicator: { position: 'absolute', left: 0, bottom: -1, height: 3, backgroundColor: colors.crimsonPrimary },
  tab: { flex: 1, minHeight: touchTargets.minimum, alignItems: 'center', justifyContent: 'center', borderBottomWidth: 3, borderColor: 'transparent' },
  active: { borderColor: colors.crimsonPrimary },
  name: { ...ui.body, fontFamily: fonts.bodyBold, fontSize: 13, lineHeight: 18 },
  stats: { justifyContent: 'space-between', marginTop: spacing.md },
  stat: { flexShrink: 1 },
  caption: { ...typography.micro, textTransform: 'uppercase', color: colors.inkSecondary },
  metric: { ...typography.metricLarge, fontSize: 26, color: colors.inkPrimary },
  figures: { flexDirection: 'row', justifyContent: 'space-evenly', marginVertical: spacing.md },
  legend: { justifyContent: 'space-evenly', gap: spacing.xs },
  key: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  keyLabel: { ...ui.meta, fontSize: 11 },
  swatch: { width: 14, height: 8, borderRadius: 2 },
  selection: { ...ui.meta, color: colors.inkPrimary, textAlign: 'center', padding: spacing.md, marginVertical: spacing.md, backgroundColor: colors.surfaceElevated, borderRadius: radii.input },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 36 },
  summary: { minHeight: 46, paddingVertical: spacing.sm },
  arrow: { width: 18 },
  group: { borderTopWidth: 1, borderColor: colors.borderSubtle },
  highlight: { backgroundColor: colors.surfaceElevated },
  barCell: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' },
  track: { flex: 1, minWidth: 20, height: 9, backgroundColor: colors.borderStrong, borderRadius: 2, overflow: 'hidden' },
  fill: { width: '100%', height: '100%', transformOrigin: 'left' },
  share: { textAlign: 'center', width: 46 },
  count: { textAlign: 'center', width: 34 },
  details: { gap: spacing.xs, paddingBottom: spacing.md },
  total: { paddingTop: spacing.sm, marginTop: spacing.xs },
  notes: { marginTop: spacing.card, gap: spacing.md },
});
