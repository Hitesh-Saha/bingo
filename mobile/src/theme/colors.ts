import { BingoLetter } from '@bingo/contracts';

export const COLORS = {
  // Deep royal-arcade felt backdrop
  bgDeep: '#120C2B',
  bgMid: '#1C1440',
  bgGlow: '#2A1D61',

  // Elevated card panels
  panel: '#231A4E',
  panelLight: '#2F2466',
  panelBorder: '#433587',
  panelInset: '#161033',

  // Typography
  textPrimary: '#FFFFFF',
  textSecondary: '#C8BFE8',
  textMuted: '#8B7EC2',
  textDark: '#1C1440',

  // Accent & action colors
  gold: '#FFD43B',
  goldLip: '#D99B00',
  goldSoft: 'rgba(255, 212, 59, 0.18)',

  emerald: '#12B886',
  emeraldLip: '#097A58',
  emeraldBright: '#38D9A9',

  amber: '#FF922B',
  amberLip: '#C95A00',

  coral: '#FF5A5F',
  coralLip: '#C92A2A',

  blue: '#3B82F6',
  blueLip: '#1D4ED8',

  purple: '#A855F7',
  purpleLip: '#7E22CE',

  // Board tile states
  tileIdleBg: '#FFF8E8',
  tileIdleLip: '#D4C29E',
  tileIdleHighlight: '#FFFFFF',

  tileCrossedBg: '#10B981',
  tileCrossedLip: '#047857',

  tileLineBg: '#FBBF24',
  tileLineLip: '#B45309',

  tileLastRing: '#FF5A5F',
} as const;

export const BINGO_TILE_PALETTE: Record<
  BingoLetter,
  { bg: string; lip: string; text: string }
> = {
  B: { bg: '#FF5A5F', lip: '#C92A2A', text: '#FFFFFF' },
  I: { bg: '#3B82F6', lip: '#1D4ED8', text: '#FFFFFF' },
  N: { bg: '#F59E0B', lip: '#B45309', text: '#1C1440' },
  G: { bg: '#10B981', lip: '#047857', text: '#FFFFFF' },
  O: { bg: '#A855F7', lip: '#7E22CE', text: '#FFFFFF' },
};

export const SHADOWS = {
  panel: {
    shadowColor: '#060314',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.45,
    shadowRadius: 16,
    elevation: 10,
  },
  glowGold: {
    shadowColor: '#FFD43B',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.55,
    shadowRadius: 14,
    elevation: 8,
  },
  glowEmerald: {
    shadowColor: '#12B886',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.5,
    shadowRadius: 12,
    elevation: 7,
  },
} as const;
