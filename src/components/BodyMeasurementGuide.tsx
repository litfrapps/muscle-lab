import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, G, Line, Path } from 'react-native-svg';
import { anatomy } from '@/components/anatomy';
import { svgPressProps } from '@/components/svgPressProps';
import {
  MEASUREMENT_SITES,
  type MeasurementSiteKey,
  type MeasurementSiteSpec,
} from '@/domain/measurements';
import {
  colors,
  radii,
  spacing,
  touchTargets,
  typography,
} from '@/theme/tokens';

function SiteSvgDiagram({
  activeSite,
  height,
  onSelectSite,
}: {
  activeSite: MeasurementSiteSpec;
  height: number;
  onSelectSite?: (key: MeasurementSiteKey) => void;
}) {
  const frontPaths = anatomy[0];
  const { x1, y1, x2, y2 } = activeSite.guide.line;
  const tickHalf = 14;

  return (
    <View style={styles.svgFrame}>
      <Svg
        viewBox="0 55 724 1330"
        width={Math.round((height * 724) / 1330)}
        height={height}
      >
        {frontPaths.map(([group, d], idx) => (
          <Path
            key={`${group ?? 'base'}-${idx}`}
            d={d}
            fill={colors.anatomyBase}
            stroke={colors.surfaceRecessed}
            strokeWidth={3}
          />
        ))}

        {MEASUREMENT_SITES.map((site) => {
          const isActive = site.key === activeSite.key;
          const l = site.guide.line;
          if (isActive) return null;
          return (
            <G key={site.key}>
              <Line
                x1={l.x1}
                y1={l.y1}
                x2={l.x2}
                y2={l.y2}
                stroke={colors.inkMuted}
                strokeWidth={4}
                strokeDasharray="10 10"
                opacity={0.45}
                {...svgPressProps(onSelectSite ? () => onSelectSite(site.key) : undefined)}
              />
            </G>
          );
        })}

        <G>
          <Line
            x1={x1}
            y1={y1}
            x2={x2}
            y2={y2}
            stroke={colors.crimsonPrimary}
            strokeWidth={11}
            strokeDasharray="18 10"
            strokeLinecap="round"
          />
          <Line
            x1={x1}
            y1={y1 - tickHalf}
            x2={x1}
            y2={y1 + tickHalf}
            stroke={colors.inkPrimary}
            strokeWidth={7}
            strokeLinecap="round"
          />
          <Line
            x1={x2}
            y1={y2 - tickHalf}
            x2={x2}
            y2={y2 + tickHalf}
            stroke={colors.inkPrimary}
            strokeWidth={7}
            strokeLinecap="round"
          />
          <Circle
            cx={(x1 + x2) / 2}
            cy={y1}
            r={13}
            fill={colors.obsidianGround}
            stroke={colors.crimsonPrimary}
            strokeWidth={7}
          />
        </G>
      </Svg>
    </View>
  );
}

export function BodyMeasurementGuide({
  selectedSiteKey,
  onSelectSite,
  compact = false,
}: {
  selectedSiteKey: MeasurementSiteKey;
  onSelectSite?: (key: MeasurementSiteKey) => void;
  compact?: boolean;
}) {
  const site =
    MEASUREMENT_SITES.find((s) => s.key === selectedSiteKey) ??
    MEASUREMENT_SITES[0];

  return (
    <View style={styles.container}>
      {!compact && onSelectSite && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipRow}
        >
          {MEASUREMENT_SITES.map((item) => {
            const active = item.key === site.key;
            return (
              <Pressable
                key={item.key}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                onPress={() => onSelectSite(item.key)}
                style={[styles.chip, active && styles.chipActive]}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>
                  {item.shortLabel}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      )}

      <View style={[styles.bodyLayout, compact && styles.bodyLayoutCompact]}>
        <SiteSvgDiagram
          activeSite={site}
          height={compact ? 170 : 230}
          onSelectSite={onSelectSite}
        />

        <View style={styles.protocol}>
          <View style={styles.protocolHeader}>
            <Text style={styles.siteTitle}>{site.label}</Text>
            <Text style={styles.regionTag}>{site.region.toUpperCase()}</Text>
          </View>

          <View style={styles.cueBlock}>
            <Text style={styles.cueLabel}>LANDMARK</Text>
            <Text style={styles.cueText}>{site.guide.landmark}</Text>
          </View>

          <View style={styles.cueBlock}>
            <Text style={styles.cueLabel}>POSTURE</Text>
            <Text style={styles.cueText}>{site.guide.posture}</Text>
          </View>

          <View style={styles.cueBlock}>
            <Text style={styles.cueLabel}>TAPE STANDARD</Text>
            <Text style={styles.cueText}>{site.guide.tapeCue}</Text>
          </View>
        </View>
      </View>

      {!compact && (
        <Text style={styles.consistencyNote}>
          Measure under consistent conditions—ideally morning, fasted, before
          training—using a non-stretch fiberglass tape.
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.md,
  },
  chipRow: {
    gap: spacing.xs,
    paddingVertical: 2,
  },
  chip: {
    minHeight: 36,
    paddingHorizontal: spacing.md,
    borderRadius: radii.pill,
    backgroundColor: colors.surfaceRecessed,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipActive: {
    backgroundColor: colors.inkPrimary,
    borderColor: colors.inkPrimary,
  },
  chipText: {
    ...typography.micro,
    color: colors.inkSecondary,
  },
  chipTextActive: {
    color: colors.obsidianGround,
  },
  bodyLayout: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  bodyLayoutCompact: {
    backgroundColor: colors.surfaceRecessed,
    borderRadius: radii.input,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    padding: spacing.sm,
  },
  svgFrame: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceRecessed,
    borderRadius: radii.input,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.xs,
    minWidth: 108,
  },
  protocol: {
    flex: 1,
    gap: spacing.sm,
  },
  protocolHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.xs,
    flexWrap: 'wrap',
  },
  siteTitle: {
    ...typography.screenTitle,
    fontSize: 20,
    color: colors.inkPrimary,
  },
  regionTag: {
    ...typography.micro,
    fontSize: 10,
    color: colors.crimsonPrimary,
  },
  cueBlock: {
    gap: 2,
  },
  cueLabel: {
    ...typography.micro,
    fontSize: 10,
    color: colors.inkMuted,
  },
  cueText: {
    ...typography.meta,
    color: colors.inkPrimary,
    lineHeight: 18,
  },
  consistencyNote: {
    ...typography.meta,
    color: colors.inkMuted,
    minHeight: touchTargets.minimum / 2,
  },
});
