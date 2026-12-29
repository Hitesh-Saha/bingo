import {
  AchievementId,
  BOARD_THEME_IDS,
  BoardThemeId,
  DEFAULT_BOARD_THEME_ID,
  DEFAULT_ELO_RATING,
  FREE_BOARD_THEME_IDS,
  GRID_SIZE,
  PLAYER_TAG_ALPHABET,
  PLAYER_TAG_LENGTH,
  RANK_TIER_RANGES,
  RankTier,
  RankTierRange,
  THEME_REQUIRED_ACHIEVEMENT,
} from '../constants/game.constants';
import { LineId } from '../schemas';

export function getLineCells(lineId: LineId): Array<{ row: number; col: number }> {
  if (lineId.startsWith('row-')) {
    const row = Number(lineId.split('-')[1]);
    return Array.from({ length: GRID_SIZE }, (_, col) => ({ row, col }));
  }
  if (lineId.startsWith('col-')) {
    const col = Number(lineId.split('-')[1]);
    return Array.from({ length: GRID_SIZE }, (_, row) => ({ row, col }));
  }
  if (lineId === 'diag-main') {
    return Array.from({ length: GRID_SIZE }, (_, i) => ({ row: i, col: i }));
  }
  return Array.from({ length: GRID_SIZE }, (_, i) => ({
    row: i,
    col: GRID_SIZE - 1 - i,
  }));
}

export function formatDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

const VALID_THEME_SET = new Set<string>(BOARD_THEME_IDS);

export function sanitizeBoardThemeId(val: unknown): BoardThemeId {
  return typeof val === 'string' && VALID_THEME_SET.has(val)
    ? (val as BoardThemeId)
    : DEFAULT_BOARD_THEME_ID;
}

export function computeUnlockedThemesFromAchievements(
  achievements: readonly AchievementId[]
): BoardThemeId[] {
  const unlocked = new Set<BoardThemeId>(FREE_BOARD_THEME_IDS);
  const achSet = new Set<string>(achievements);

  for (const themeId of BOARD_THEME_IDS) {
    const req = THEME_REQUIRED_ACHIEVEMENT[themeId];
    if (req && achSet.has(req)) {
      unlocked.add(themeId);
    }
  }

  return Array.from(unlocked);
}

export function mergeUnlockedThemes(
  ...groups: Array<readonly string[] | null | undefined>
): BoardThemeId[] {
  const merged = new Set<BoardThemeId>(FREE_BOARD_THEME_IDS);
  for (const group of groups) {
    if (!Array.isArray(group)) continue;
    for (const raw of group) {
      if (VALID_THEME_SET.has(raw)) {
        merged.add(raw as BoardThemeId);
      }
    }
  }
  return Array.from(merged);
}

export function isThemeUnlockedForPlayer(
  themeId: BoardThemeId,
  unlockedThemes: readonly string[]
): boolean {
  if (FREE_BOARD_THEME_IDS.includes(themeId)) {
    return true;
  }
  return unlockedThemes.includes(themeId);
}

export function getRankTierRange(elo: number): RankTierRange {
  const safe = Number.isFinite(elo) ? elo : DEFAULT_ELO_RATING;
  for (let i = RANK_TIER_RANGES.length - 1; i >= 0; i--) {
    if (safe >= RANK_TIER_RANGES[i].minElo) {
      return RANK_TIER_RANGES[i];
    }
  }
  return RANK_TIER_RANGES[0];
}

export function getRankTier(elo: number): RankTier {
  return getRankTierRange(elo).tier;
}

export function getNextRankRangeProgress(elo: number): {
  current: RankTierRange;
  next: RankTierRange | null;
  progress: number;
  pointsNeeded: number;
} {
  const current = getRankTierRange(elo);
  const idx = RANK_TIER_RANGES.findIndex((r) => r.tier === current.tier);
  const next = idx < RANK_TIER_RANGES.length - 1 ? RANK_TIER_RANGES[idx + 1] : null;
  if (!next) {
    return { current, next: null, progress: 1, pointsNeeded: 0 };
  }
  const span = Math.max(1, next.minElo - current.minElo);
  const progress = Math.max(0, Math.min(1, (elo - current.minElo) / span));
  return {
    current,
    next,
    progress,
    pointsNeeded: Math.max(0, next.minElo - elo),
  };
}

export function normalizePlayerTag(raw: string): string {
  return raw.trim().replace(/^#+/, '').replace(/\s+/g, '').toUpperCase();
}

export function formatPlayerTag(tag: string): string {
  const normalized = normalizePlayerTag(tag);
  return normalized ? `#${normalized}` : '';
}

export function isValidPlayerTag(raw: string): boolean {
  const normalized = normalizePlayerTag(raw);
  return /^[A-Z0-9]{4,10}$/.test(normalized);
}

/**
 * Generates a deterministic 6-character hashtag ID from a player ID.
 * Used as a stable fallback when a DB row hasn't been assigned a random tag yet.
 */
export function generateDeterministicPlayerTag(playerId: string): string {
  let hash = 2166136261;
  for (let i = 0; i < playerId.length; i++) {
    hash ^= playerId.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  let value = hash >>> 0;
  let tag = '';
  for (let i = 0; i < PLAYER_TAG_LENGTH; i++) {
    tag += PLAYER_TAG_ALPHABET[value % PLAYER_TAG_ALPHABET.length];
    value = Math.floor(value / PLAYER_TAG_ALPHABET.length) ^ ((hash >>> (i * 3)) & 0xff);
    value = value >>> 0;
  }
  return tag;
}
