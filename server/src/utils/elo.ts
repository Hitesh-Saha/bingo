import {
  DEFAULT_ELO_RATING,
  MIN_ELO_RATING,
  MIN_WIN_ELO_GAIN,
  RANK_TIERS,
  RANK_TIER_RANGES,
  RankTier,
  getRankTier,
  getRankTierRange,
} from '@bingo/contracts';

export {
  DEFAULT_ELO_RATING,
  MIN_ELO_RATING,
  MIN_WIN_ELO_GAIN,
  RANK_TIERS,
  RANK_TIER_RANGES,
  RankTier,
  getRankTier,
  getRankTierRange,
};

export const BASE_WIN_ELO_GAIN = 60;
export const BASE_LOSS_ELO_DROP = 35;
export const MIN_LOSS_ELO_DROP = 20;
export const MAX_LOSS_ELO_DROP = 75;

export interface EloMatchContext {
  durationSeconds?: number;
  totalMoves?: number;
  winnerBingoCount?: number;
  loserBingoCount?: number;
  simultaneousBingo?: boolean;
  resultType?: 'win' | 'forfeit';
}

export interface EloResult {
  winnerNextElo: number;
  loserNextElo: number;
  winnerDelta: number;
  loserDelta: number;
  breakdown: {
    speedBonus: number;
    moveBonus: number;
    marginBonus: number;
    clutchBonus: number;
    opponentAdj: number;
  };
}

function getSpeedBonus(durationSeconds?: number): number {
  if (durationSeconds === undefined || !Number.isFinite(durationSeconds)) return 0;
  if (durationSeconds < 60) return 35;
  if (durationSeconds < 90) return 25;
  if (durationSeconds < 150) return 15;
  if (durationSeconds < 240) return 8;
  return 0;
}

function getMoveEfficiencyBonus(totalMoves?: number): number {
  if (totalMoves === undefined || !Number.isFinite(totalMoves)) return 0;
  if (totalMoves <= 12) return 25;
  if (totalMoves <= 16) return 15;
  if (totalMoves <= 20) return 8;
  return 0;
}

/**
 * Dynamic Elo rating update for a completed PvP match.
 * - Winners always gain at least MIN_WIN_ELO_GAIN (50 ELO), scaled up by match speed,
 *   move efficiency, BINGO line margin, simultaneous tie-break clutch, and opponent strength.
 * - Losers drop ELO (20–75, scaled by opponent strength & margin), clamped at MIN_ELO_RATING (0).
 * - Forfeits grant the minimum +50 win gain (to prevent quick-quit farming) and apply the base loss.
 */
export function calculateEloResult(
  winnerElo: number,
  loserElo: number,
  context: EloMatchContext = {}
): EloResult {
  const safeWinner = Math.max(
    MIN_ELO_RATING,
    Number.isFinite(winnerElo) ? winnerElo : DEFAULT_ELO_RATING
  );
  const safeLoser = Math.max(
    MIN_ELO_RATING,
    Number.isFinite(loserElo) ? loserElo : DEFAULT_ELO_RATING
  );

  // Wider scale (800) fits the 0 -> 5500+ rank span smoothly
  const expectedWinner = 1 / (1 + Math.pow(10, (safeLoser - safeWinner) / 800));
  const opponentAdj = Math.round(40 * (0.5 - expectedWinner));

  const margin = Math.max(
    0,
    (context.winnerBingoCount ?? 5) - (context.loserBingoCount ?? 0)
  );

  if (context.resultType === 'forfeit') {
    const winnerNextElo = safeWinner + MIN_WIN_ELO_GAIN;
    const loserNextElo = Math.max(MIN_ELO_RATING, safeLoser - BASE_LOSS_ELO_DROP);
    return {
      winnerNextElo,
      loserNextElo,
      winnerDelta: winnerNextElo - safeWinner,
      loserDelta: loserNextElo - safeLoser,
      breakdown: {
        speedBonus: 0,
        moveBonus: 0,
        marginBonus: 0,
        clutchBonus: 0,
        opponentAdj: 0,
      },
    };
  }

  const speedBonus = getSpeedBonus(context.durationSeconds);
  const moveBonus = getMoveEfficiencyBonus(context.totalMoves);
  const marginBonus = Math.min(25, margin * 5);
  const clutchBonus = context.simultaneousBingo ? 15 : 0;

  const rawWinGain =
    BASE_WIN_ELO_GAIN +
    speedBonus +
    moveBonus +
    marginBonus +
    clutchBonus +
    opponentAdj;
  const winnerDelta = Math.max(MIN_WIN_ELO_GAIN, Math.round(rawWinGain));

  // Losing hurts less against stronger opponents or in close matches
  const lossOppAdj = Math.round(25 * (expectedWinner - 0.5));
  const lossMarginPenalty = Math.min(15, margin * 3);
  const loserDrop = Math.max(
    MIN_LOSS_ELO_DROP,
    Math.min(MAX_LOSS_ELO_DROP, BASE_LOSS_ELO_DROP + lossOppAdj + lossMarginPenalty)
  );

  const winnerNextElo = Math.max(MIN_ELO_RATING, safeWinner + winnerDelta);
  const loserNextElo = Math.max(MIN_ELO_RATING, safeLoser - loserDrop);

  return {
    winnerNextElo,
    loserNextElo,
    winnerDelta: winnerNextElo - safeWinner,
    loserDelta: loserNextElo - safeLoser,
    breakdown: {
      speedBonus,
      moveBonus,
      marginBonus,
      clutchBonus,
      opponentAdj,
    },
  };
}
