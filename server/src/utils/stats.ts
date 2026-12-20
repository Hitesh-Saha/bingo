import {
  AchievementId,
  Board,
  LeaderboardEntry,
  LeaderboardSort,
  MatchRecord,
  PlayerStats,
} from '@bingo/contracts';
import { detectCompletedLines } from '../services/game-engine.service';

/**
 * Checks whether a player completed 2+ lines on any single called number
 * by replaying the match's call order against their final board.
 */
export function hasDoubleStrike(
  board: Board | null | undefined,
  calledNumbers: readonly number[]
): boolean {
  if (!board || calledNumbers.length < 5) {
    return false;
  }

  const seen = new Set<number>();
  let prevLineCount = 0;

  for (const num of calledNumbers) {
    seen.add(num);
    const nextLineCount = detectCompletedLines(board, seen).length;
    if (nextLineCount - prevLineCount >= 2) {
      return true;
    }
    prevLineCount = nextLineCount;
  }

  return false;
}

function computeStreaks(
  playerId: string,
  chronologicalMatches: readonly MatchRecord[]
): { currentStreak: number; bestStreak: number } {
  let running = 0;
  let best = 0;

  for (const match of chronologicalMatches) {
    if (match.winnerId === playerId) {
      running++;
      if (running > best) best = running;
    } else {
      running = 0;
    }
  }

  return { currentStreak: running, bestStreak: best };
}

export function computePlayerStats(playerId: string, rows: readonly MatchRecord[]): PlayerStats {
  const gamesPlayed = rows.length;
  const wins = rows.filter((m) => m.winnerId === playerId).length;
  const losses = gamesPlayed - wins;
  const winRate = gamesPlayed > 0 ? Math.round((wins / gamesPlayed) * 100) : 0;

  // Sort oldest -> newest to compute accurate current and best streaks
  const chronological = [...rows].sort(
    (a, b) => new Date(a.endedAt).getTime() - new Date(b.endedAt).getTime()
  );
  const { currentStreak, bestStreak } = computeStreaks(playerId, chronological);

  const winningDurations = rows
    .filter((m) => m.winnerId === playerId)
    .map((m) => m.durationSeconds);

  const fastestWinSeconds =
    winningDurations.length > 0 ? Math.min(...winningDurations) : null;

  const averageDurationSeconds =
    gamesPlayed > 0
      ? Math.round(rows.reduce((sum, m) => sum + m.durationSeconds, 0) / gamesPlayed)
      : null;

  // Evaluate unlockable achievement badges
  const unlocked = new Set<AchievementId>();
  if (wins >= 1) unlocked.add('first_win');
  if (fastestWinSeconds !== null && fastestWinSeconds < 60) unlocked.add('speed_demon');
  if (bestStreak >= 3) unlocked.add('streak_3');
  if (bestStreak >= 5) unlocked.add('streak_5');
  if (gamesPlayed >= 10) unlocked.add('veteran_10');

  for (const m of rows) {
    if (m.winnerId === playerId && m.simultaneousBingo) {
      unlocked.add('clutch_winner');
    }
    if (
      m.winnerId === playerId &&
      m.gameMode === 'bot' &&
      m.botDifficulty === 'hard'
    ) {
      unlocked.add('bot_slayer');
    }
    if (!unlocked.has('double_strike')) {
      const board = m.player1Id === playerId ? m.player1Board : m.player2Board;
      if (hasDoubleStrike(board, m.calledNumbers)) {
        unlocked.add('double_strike');
      }
    }
  }

  return {
    playerId,
    gamesPlayed,
    wins,
    losses,
    winRate,
    currentStreak,
    bestStreak,
    fastestWinSeconds,
    averageDurationSeconds,
    achievements: Array.from(unlocked),
  };
}

export function sortLeaderboard(
  entries: LeaderboardEntry[],
  sortBy: LeaderboardSort
): LeaderboardEntry[] {
  return [...entries].sort((a, b) => {
    if (sortBy === 'streak') {
      if (b.bestStreak !== a.bestStreak) return b.bestStreak - a.bestStreak;
      return b.wins - a.wins;
    }
    if (sortBy === 'fastest') {
      const af = a.fastestWinSeconds ?? Number.MAX_SAFE_INTEGER;
      const bf = b.fastestWinSeconds ?? Number.MAX_SAFE_INTEGER;
      if (af !== bf) return af - bf;
      return b.wins - a.wins;
    }
    if (b.wins !== a.wins) return b.wins - a.wins;
    if (b.winRate !== a.winRate) return b.winRate - a.winRate;
    return b.bestStreak - a.bestStreak;
  });
}

export function computeLeaderboardFromMatches(
  rows: readonly MatchRecord[],
  options: { sortBy: LeaderboardSort; limit: number; includeBots: boolean }
): LeaderboardEntry[] {
  const profiles = new Map<
    string,
    {
      displayName: string;
      avatarColor: string;
      isBot: boolean;
      matches: MatchRecord[];
    }
  >();

  for (const m of rows) {
    const participants = [
      { id: m.player1Id, name: m.player1Name, color: m.player1AvatarColor, isBot: m.player1IsBot },
      { id: m.player2Id, name: m.player2Name, color: m.player2AvatarColor, isBot: m.player2IsBot },
    ];
    for (const p of participants) {
      if (!options.includeBots && p.isBot) continue;
      const existing = profiles.get(p.id);
      if (existing) {
        existing.displayName = p.name;
        existing.avatarColor = p.color;
        existing.matches.push(m);
      } else {
        profiles.set(p.id, {
          displayName: p.name,
          avatarColor: p.color,
          isBot: p.isBot,
          matches: [m],
        });
      }
    }
  }

  const entries: LeaderboardEntry[] = [];
  for (const [playerId, info] of profiles.entries()) {
    const stats = computePlayerStats(playerId, info.matches);
    entries.push({
      playerId,
      displayName: info.displayName,
      avatarColor: info.avatarColor,
      isGuest: !info.isBot && playerId.startsWith('guest_'),
      isBot: info.isBot,
      gamesPlayed: stats.gamesPlayed,
      wins: stats.wins,
      losses: stats.losses,
      winRate: stats.winRate,
      currentStreak: stats.currentStreak,
      bestStreak: stats.bestStreak,
      fastestWinSeconds: stats.fastestWinSeconds,
    });
  }

  return sortLeaderboard(entries, options.sortBy).slice(0, options.limit);
}
