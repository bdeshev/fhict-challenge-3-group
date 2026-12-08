import { useColorScheme } from 'react-native';

export const spacing = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 };
export const radius = { sm: 8, md: 12, lg: 16, xl: 24 };
export const typography = {
  title: { fontSize: 28, fontWeight: '700' as const },
  heading: { fontSize: 20, fontWeight: '600' as const },
  body: { fontSize: 16, fontWeight: '400' as const },
  small: { fontSize: 13, fontWeight: '400' as const },
};

export const terminal = {
  colors: {
    blue: '#0000ff',
    white: '#ffffff',
    red: '#ff0000',
  },
  unselectedOpacity: 0.6,
  disabledOpacity: 0.35,
  padding: {
    horizontal: 20,
    vertical: 40,
  },
  fonts: {
    shareTechMono: 'ShareTechMono',
    minecraft: 'Minecraft',
  },
  fontSizes: {
    small: 14,
    body: 18,
    large: 22,
    title: 32,
  },
  typing: {
    charMs: 25,
    minCharMs: 20,
    maxCharMs: 35,
    cursorBlinkMs: 500,
  },
} as const;

export type TerminalColorName = keyof typeof terminal.colors;

export const bootTiming = {
  jitterRatio: 0.2,
  sections: {
    header: { charMs: 20, lineMs: 25, pauseMs: 45 },
    init: { charMs: 20, lineMs: 40, pauseMs: 70 },
    calibration: { charMs: 25, lineMs: 60, pauseMs: 160 },
    syncing: { charMs: 20, lineMs: 45, pauseMs: 90 },
    final: { charMs: 20, lineMs: 25, pauseMs: 50 },
  },
  jitter(delayMs: number, random: () => number = Math.random): number {
    const offset = (random() * 2 - 1) * bootTiming.jitterRatio;
    return Math.max(0, Math.round(delayMs * (1 + offset)));
  },
} as const;

const light = {
  primary: '#2E7D32',
  primaryLight: '#A5D6A7',
  background: '#F5F7F4',
  card: '#FFFFFF',
  text: '#1A1A1A',
  muted: '#6B7280',
  border: '#E5E7EB',
  danger: '#D32F2F',
  success: '#388E3C',
  shadow: '#000000',
};

const dark = {
  primary: '#66BB6A',
  primaryLight: '#2E5A31',
  background: '#121212',
  card: '#1E1E1E',
  text: '#F5F5F5',
  muted: '#9CA3AF',
  border: '#2D2D2D',
  danger: '#EF5350',
  success: '#66BB6A',
  shadow: '#000000',
};

export function useTheme() {
  const scheme = useColorScheme();
  const colors = scheme === 'dark' ? dark : light;
  return { colors, spacing, radius, typography, isDark: scheme === 'dark' };
}
