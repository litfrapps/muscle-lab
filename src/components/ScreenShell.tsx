import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Polygon } from 'react-native-svg';
import { useRepository } from '@/data/RepositoryProvider';
import { colors, radii, spacing, typography } from '@/theme/tokens';

interface ScreenShellProps {
  title?: string;
  subtitle?: string;
  headerLeft?: ReactNode;
  headerRight?: ReactNode;
  children: ReactNode;
}

export function ScreenShell({
  title,
  subtitle,
  headerLeft,
  headerRight,
  children,
}: ScreenShellProps) {
  const { isSimulated } = useRepository();
  const showHeader = Boolean(title || subtitle || headerLeft || headerRight);
  return (
    <SafeAreaView
      style={styles.safeArea}
      edges={showHeader && !isSimulated ? ['top'] : []}
    >
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.content,
          !showHeader && styles.contentCompactTop,
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {showHeader ? (
          <View style={styles.header}>
            {headerLeft ? (
              <View style={styles.headerLeft}>{headerLeft}</View>
            ) : null}
            <View style={styles.headerText}>
              {title ? <Text style={styles.title}>{title}</Text> : null}
              {subtitle ? (
                <Text style={styles.subtitle}>{subtitle}</Text>
              ) : null}
            </View>
            {headerRight ? (
              <View style={styles.headerRight}>{headerRight}</View>
            ) : null}
          </View>
        ) : null}
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}

interface SurfaceCardProps {
  label?: string;
  children: ReactNode;
}

export function SurfaceCard({ label, children }: SurfaceCardProps) {
  return (
    <View style={styles.card}>
      {label ? <Text style={styles.cardLabel}>{label}</Text> : null}
      {children}
    </View>
  );
}

export function SectionRail({ title }: { title: string }) {
  return (
    <View style={styles.sectionRail}>
      <Text accessibilityRole="header" style={styles.sectionRailTitle}>
        {title}
      </Text>
      <View
        style={styles.railDecor}
        aria-hidden
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <View style={styles.railLine}>
          <View style={styles.railLineBase} />
          <View style={styles.railLineCrimson} />
        </View>
        <Svg width={17} height={11} viewBox="0 0 17 11">
          <Polygon points="2.5,0 5.5,0 3,11 0,11" fill={colors.crimsonPrimary} />
          <Polygon points="8,0 11,0 8.5,11 5.5,11" fill={colors.crimsonPrimary} />
          <Polygon
            points="13.5,0 16.5,0 14,11 11,11"
            fill={colors.crimsonPrimary}
          />
        </Svg>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.obsidianGround,
  },
  scroll: {
    flex: 1,
  },
  content: {
    paddingHorizontal: spacing.screen,
    paddingTop: spacing.card,
    paddingBottom: spacing.bottomSafe,
    gap: spacing.card,
    maxWidth: 720,
    width: '100%',
    alignSelf: 'center',
  },
  contentCompactTop: {
    paddingTop: spacing.md,
    gap: spacing.md,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  headerText: {
    flex: 1,
    gap: spacing.xs,
  },
  headerLeft: {
    flexShrink: 0,
  },
  headerRight: {
    flexShrink: 0,
  },
  title: {
    ...typography.displayHero,
    color: colors.inkPrimary,
  },
  subtitle: {
    ...typography.meta,
    color: colors.inkSecondary,
  },
  card: {
    backgroundColor: colors.surfaceCard,
    borderColor: colors.borderSubtle,
    borderWidth: 1,
    borderRadius: radii.card,
    padding: spacing.card,
    gap: spacing.md,
  },
  cardLabel: {
    ...typography.sectionHeader,
    fontVariant: ['tabular-nums'],
    color: colors.inkSecondary,
  },
  sectionRail: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: -spacing.sm,
  },
  sectionRailTitle: {
    ...typography.sectionHeader,
    fontVariant: ['tabular-nums'],
    color: colors.inkPrimary,
  },
  railDecor: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  railLine: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    height: 1,
  },
  railLineBase: {
    flex: 1,
    height: 1,
    backgroundColor: colors.borderStrong,
  },
  railLineCrimson: {
    width: 28,
    height: 1,
    backgroundColor: colors.crimsonPrimary,
  },
});
