export const colors = {
  obsidianGround: '#08080A',
  surfaceRecessed: '#101014',
  surfaceCard: '#141419',
  surfaceElevated: '#1C1C23',
  surfaceInteractive: '#23232C',
  borderSubtle: '#22222B',
  borderStrong: '#32323F',
  inkPrimary: '#F5F5F7',
  inkSecondary: '#A1A1AE',
  inkMuted: '#6E6E7C',
  crimsonPrimary: '#FF1E27',
  crimsonPressed: '#D9161E',
  prGold: '#F5B841',
  completeGreen: '#22C55E',
  warmupAmber: '#F59E0B',
  failureOrange: '#FB923C',
  dropsetViolet: '#A78BFA',
  danger: '#FF646B',
  anatomyBase: '#464651',
  noDirectSets: '#747481',
  lightFocus: '#FFD1AC',
  moderateFocus: '#FF8056',
  scrim: 'rgba(8, 8, 10, 0.78)',
} as const;

export const fonts = {
  displayBold: 'BarlowCondensed-Bold',
  displaySemiBold: 'BarlowCondensed-SemiBold',
  bodyMedium: 'PlusJakartaSans-Medium',
  bodySemiBold: 'PlusJakartaSans-SemiBold',
  bodyBold: 'PlusJakartaSans-Bold',
} as const;

const TABULAR_NUMS = ['tabular-nums'] as const;

export const typography = {
  displayHero: {
    fontFamily: fonts.displayBold,
    fontSize: 34,
    lineHeight: 37,
    letterSpacing: 0.68,
    fontVariant: [...TABULAR_NUMS],
  },
  metricLarge: {
    fontFamily: fonts.displayBold,
    fontSize: 28,
    lineHeight: 31,
    letterSpacing: 0.28,
    fontVariant: [...TABULAR_NUMS],
  },
  screenTitle: {
    fontFamily: fonts.displaySemiBold,
    fontSize: 24,
    lineHeight: 28,
    letterSpacing: 0.48,
  },
  sectionHeader: {
    fontFamily: fonts.displaySemiBold,
    fontSize: 16,
    lineHeight: 19,
    letterSpacing: 0.96,
    textTransform: 'uppercase' as const,
  },
  ctaLabel: {
    fontFamily: fonts.displayBold,
    fontSize: 19,
    lineHeight: 22,
    letterSpacing: 0.95,
    textTransform: 'uppercase' as const,
  },
  bodyStrong: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 15,
    lineHeight: 20,
  },
  body: {
    fontFamily: fonts.bodyMedium,
    fontSize: 14,
    lineHeight: 20,
  },
  numericInput: {
    fontFamily: fonts.bodyBold,
    fontSize: 16,
    lineHeight: 19,
    fontVariant: [...TABULAR_NUMS],
  },
  meta: {
    fontFamily: fonts.bodyMedium,
    fontSize: 12,
    lineHeight: 17,
  },
  micro: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 11,
    lineHeight: 15,
    letterSpacing: 0.44,
  },
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  card: 16,
  screen: 16,
  section: 24,
  bottomSafe: 32,
} as const;

export const radii = {
  bar: 4,
  badge: 6,
  input: 10,
  control: 12,
  card: 16,
  sheet: 22,
  pill: 999,
} as const;

export const touchTargets = {
  minimum: 44,
  setCheck: 44,
  primaryCta: 52,
} as const;

export const tokens = {
  colors,
  fonts,
  typography,
  spacing,
  radii,
  touchTargets,
} as const;
