/**
 * Design system tokens for LaciLoka POS Offline.
 * Single source of truth derived from docs/design_system.md.
 */

export const colors = {
  primary: '#0D7377',
  primaryDark: '#095256',
  primarySoft: '#E6F4F4',
  accent: '#F59E0B',
  accentDark: '#D97706',
  obsidian: '#090C10',
  canvas: '#F4F7F8',
  card: '#FFFFFF',
  border: '#E2E8F0',
  textPrimary: '#0F172A',
  textSecondary: '#64748B',
  success: '#16A34A',
  danger: '#DC2626',
  // Semantic surfaces & WCAG AA text pairings (preserving all 13 core DESIGN_SYSTEM tokens above)
  successSoft: '#DCFCE7',
  successText: '#15803D',
  warningSoft: '#FEF3C7',
  warningText: '#92400E',
  dangerSoft: '#FEE2E2',
  dangerBorder: '#FECACA',
  dangerText: '#B91C1C',
  dangerLight: '#FCA5A5',
  textMutedOnDark: '#CBD5E1',
  disabledBg: '#E2E8F0',
  disabledText: '#475569',
  overlay: 'rgba(9, 12, 16, 0.55)',
  overlayDark: 'rgba(9, 12, 16, 0.72)',
} as const;

export const fontFamilies = {
  regular: 'PlusJakartaSans_400Regular',
  medium: 'PlusJakartaSans_500Medium',
  semiBold: 'PlusJakartaSans_600SemiBold',
  bold: 'PlusJakartaSans_700Bold',
  extraBold: 'PlusJakartaSans_800ExtraBold',
} as const;

export const typography = {
  display: {
    fontSize: 26,
    lineHeight: 32,
    fontFamily: fontFamilies.extraBold,
    fontWeight: '800' as const,
  },
  h1: {
    fontSize: 20,
    lineHeight: 28,
    fontFamily: fontFamilies.bold,
    fontWeight: '700' as const,
  },
  h2: {
    fontSize: 16,
    lineHeight: 22,
    fontFamily: fontFamilies.bold,
    fontWeight: '700' as const,
  },
  bodyBold: {
    fontSize: 14,
    lineHeight: 20,
    fontFamily: fontFamilies.semiBold,
    fontWeight: '600' as const,
  },
  body: {
    fontSize: 14,
    lineHeight: 20,
    fontFamily: fontFamilies.regular,
    fontWeight: '400' as const,
  },
  caption: {
    fontSize: 12,
    lineHeight: 16,
    fontFamily: fontFamilies.medium,
    fontWeight: '500' as const,
  },
} as const;

export const tabularNumsStyle = {
  fontVariant: ['tabular-nums'] as ('tabular-nums')[],
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

export const radius = {
  sm: 8,
  md: 12,
  lg: 16,
  pill: 999,
} as const;

export const touchTarget = {
  minHeight: 48,
  minWidth: 48,
} as const;

export const headerControl = {
  height: 36,
  minWidth: 36,
  paddingHorizontal: 10,
  iconSize: 16,
  fontSize: 12,
  borderRadius: radius.sm,
} as const;

export const theme = {
  colors,
  fontFamilies,
  typography,
  tabularNumsStyle,
  spacing,
  radius,
  touchTarget,
  headerControl,
} as const;

export type Theme = typeof theme;
