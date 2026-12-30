import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, G, Line, Path } from 'react-native-svg';
import { anatomy } from '@/components/anatomy';
import { svgPressProps } from '@/components/svgPressProps';
import {
  MEASUREMENT_LOCATIONS,
  MEASUREMENT_SITES,
  type MeasurementLocationSpec,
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

const SITE_BY_KEY = new Map<MeasurementSiteKey, MeasurementSiteSpec>(
  MEASUREMENT_SITES.map((site) => [site.key, site])
);

function getSite(key: MeasurementSiteKey): MeasurementSiteSpec {
  return SITE_BY_KEY.get(key) ?? MEASUREMENT_SITES[0];
}

function locationForSiteKey(key: MeasurementSiteKey): MeasurementLocationSpec {
  return (
    MEASUREMENT_LOCATIONS.find((loc) =>
      loc.kind === 'single'
        ? loc.siteKey === key
        : loc.relaxedKey === key || loc.flexedKey === key
    ) ?? MEASUREMENT_LOCATIONS[0]
  );
}

function primaryKeyOf(loc: MeasurementLocationSpec): MeasurementSiteKey {
  return loc.kind === 'single' ? loc.siteKey : loc.relaxedKey;
}

function SiteSvgDiagram({
  activeLocation,
  height,
  onSelectSite,
}: {
  activeLocation: MeasurementLocationSpec;
  height: number;
  onSelectSite?: (key: MeasurementSiteKey) => void;
}) {
  const frontPaths = anatomy[0];
  const activeSite = getSite(primaryKeyOf(activeLocation));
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

        {MEASUREMENT_LOCATIONS.map((loc) => {
          if (loc.id === activeLocation.id) return null;
          const siteKey = primaryKeyOf(loc);
          const l = getSite(siteKey).guide.line;
          return (
            <G key={loc.id}>
              <Line
                x1={l.x1}
                y1={l.y1}
                x2={l.x2}
                y2={l.y2}
                stroke={colors.inkMuted}
                strokeWidth={4}
                strokeDasharray="10 10"
                opacity={0.45}
                {...svgPressProps(onSelectSite ? () => onSelectSite(siteKey) : undefined)}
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
  const location = locationForSiteKey(selectedSiteKey);
  const singleSite =
    location.kind === 'single' ? getSite(location.siteKey) : null;
  const relaxedSite =
    location.kind === 'dual' ? getSite(location.relaxedKey) : null;
  const flexedSite =
    location.kind === 'dual' ? getSite(location.flexedKey) : null;

  return (
    <View style={styles.container}>
      {!compact && onSelectSite && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipRow}
        >
          {MEASUREMENT_LOCATIONS.map((item) => {
            const active = item.id === location.id;
            return (
              <Pressable
                key={item.id}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                onPress={() => onSelectSite(primaryKeyOf(item))}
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
          activeLocation={location}
          height={compact ? 170 : 230}
          onSelectSite={onSelectSite}
        />

        <View style={styles.protocol}>
          <View style={styles.protocolHeader}>
            <Text style={styles.siteTitle}>{location.label}</Text>
            <Text style={styles.regionTag}>{location.region.toUpperCase()}</Text>
          </View>

          {singleSite ? (
            <>
              <View style={styles.cueBlock}>
                <Text style={styles.cueLabel}>LANDMARK</Text>
                <Text style={styles.cueText}>{singleSite.guide.landmark}</Text>
              </View>

              <View style={styles.cueBlock}>
                <Text style={styles.cueLabel}>POSTURE</Text>
                <Text style={styles.cueText}>{singleSite.guide.posture}</Text>
              </View>

              <View style={styles.cueBlock}>
                <Text style={styles.cueLabel}>TAPE STANDARD</Text>
                <Text style={styles.cueText}>{singleSite.guide.tapeCue}</Text>
              </View>
            </>
          ) : (
            relaxedSite &&
            flexedSite && (
              <>
                <View style={styles.cueBlock}>
                  <Text style={styles.cueLabel}>RELAXED</Text>
                  <Text style={styles.cueText}>
                    {relaxedSite.guide.landmark} {relaxedSite.guide.posture}
                  </Text>
                </View>

                <View style={styles.cueBlock}>
                  <Text style={styles.cueLabel}>FLEXED</Text>
                  <Text style={styles.cueText}>
                    {flexedSite.guide.landmark} {flexedSite.guide.posture}
                  </Text>
                </View>

                <View style={styles.cueBlock}>
                  <Text style={styles.cueLabel}>TAPE STANDARD</Text>
                  {relaxedSite.guide.tapeCue === flexedSite.guide.tapeCue ? (
                    <Text style={styles.cueText}>
                      {relaxedSite.guide.tapeCue}
                    </Text>
                  ) : (
                    <>
                      <Text style={styles.cueText}>
                        Relaxed: {relaxedSite.guide.tapeCue}
                      </Text>
                      <Text style={styles.cueText}>
                        Flexed: {flexedSite.guide.tapeCue}
                      </Text>
                    </>
                  )}
                </View>
              </>
            )
          )}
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
