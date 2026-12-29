import {
  DEFAULT_ELO_RATING,
  RANK_TIERS,
  RANK_TIER_RANGES,
  RankTier,
  RankTierRange,
  getNextRankRangeProgress,
  getRankTierRange,
} from '@bingo/contracts';

export { DEFAULT_ELO_RATING, RANK_TIERS, RankTier };

export interface RankTierInfo extends RankTierRange {
  bg: string;
  icon: 'shield' | 'medal' | 'trophy' | 'diamond' | 'flame';
}

const RANK_VISUALS: Record<
  RankTier,
  { bg: string; icon: 'shield' | 'medal' | 'trophy' | 'diamond' | 'flame' }
> = {
  bronze: { bg: 'rgba(205, 127, 50, 0.18)', icon: 'shield' },
  silver: { bg: 'rgba(203, 213, 225, 0.18)', icon: 'medal' },
  gold: { bg: 'rgba(255, 212, 59, 0.18)', icon: 'trophy' },
  diamond: { bg: 'rgba(56, 189, 248, 0.18)', icon: 'diamond' },
  legend: { bg: 'rgba(244, 114, 182, 0.2)', icon: 'flame' },
};

export const RANK_TIER_DEFINITIONS: readonly RankTierInfo[] = RANK_TIER_RANGES.map(
  (r) => ({ ...r, ...RANK_VISUALS[r.tier] })
);

export function getRankTierInfo(elo: number): RankTierInfo {
  const base = getRankTierRange(elo);
  return { ...base, ...RANK_VISUALS[base.tier] };
}

export function getNextRankProgress(elo: number): {
  current: RankTierInfo;
  next: RankTierInfo | null;
  progress: number;
  pointsNeeded: number;
} {
  const { current, next, progress, pointsNeeded } = getNextRankRangeProgress(elo);
  return {
    current: { ...current, ...RANK_VISUALS[current.tier] },
    next: next ? { ...next, ...RANK_VISUALS[next.tier] } : null,
    progress,
    pointsNeeded,
  };
}
