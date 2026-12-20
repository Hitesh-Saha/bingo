import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { MatchRecord } from '@bingo/contracts';
import {
  computeLeaderboardFromMatches,
  computePlayerStats,
  hasDoubleStrike,
} from '../utils/stats';

function makeMatch(overrides: Partial<MatchRecord>): MatchRecord {
  return {
    id: overrides.id ?? 'm1',
    roomCode: 'ABC234',
    gameMode: 'pvp',
    botDifficulty: null,
    turnDurationSeconds: 20,
    player1Id: 'alice',
    player1Name: 'Alice',
    player1AvatarColor: '#3B82F6',
    player1IsBot: false,
    player1BingoCount: 5,
    player2Id: 'bob',
    player2Name: 'Bob',
    player2AvatarColor: '#FF5A5F',
    player2IsBot: false,
    player2BingoCount: 3,
    winnerId: 'alice',
    winnerName: 'Alice',
    resultType: 'win',
    simultaneousBingo: false,
    totalMoves: 18,
    calledNumbers: [],
    player1Board: null,
    player2Board: null,
    startedAt: '2026-12-20T10:00:00.000Z',
    endedAt: '2026-12-20T10:01:00.000Z',
    durationSeconds: 60,
    ...overrides,
  };
}

describe('stats & achievements', () => {
  it('detects double_strike when one number completes 2 intersecting lines', () => {
    const board = [
      [1, 2, 3, 4, 5],
      [6, 7, 8, 9, 10],
      [11, 12, 13, 14, 15],
      [16, 17, 18, 19, 20],
      [21, 22, 23, 24, 25],
    ];
    // Calls finish row-0 AND col-0 simultaneously when number 1 is called last
    const calls = [2, 3, 4, 5, 6, 11, 16, 21, 1];
    assert.equal(hasDoubleStrike(board, calls), true);

    // Calling only one row never triggers double strike
    assert.equal(hasDoubleStrike(board, [1, 2, 3, 4, 5]), false);
  });

  it('computes current/best streaks and unlocks achievements accurately', () => {
    const matches: MatchRecord[] = [
      makeMatch({ id: 'm1', endedAt: '2026-12-20T10:01:00Z', durationSeconds: 45, simultaneousBingo: true }),
      makeMatch({ id: 'm2', endedAt: '2026-12-20T10:05:00Z', durationSeconds: 70 }),
      makeMatch({
        id: 'm3',
        endedAt: '2026-12-20T10:10:00Z',
        gameMode: 'bot',
        botDifficulty: 'hard',
        player2Id: 'bot_hard',
        player2Name: 'Master Bot',
        player2IsBot: true,
        durationSeconds: 90,
      }),
      makeMatch({
        id: 'm4',
        endedAt: '2026-12-20T10:15:00Z',
        winnerId: 'bob',
        winnerName: 'Bob',
        durationSeconds: 80,
      }),
    ];

    const alice = computePlayerStats('alice', matches);
    assert.equal(alice.wins, 3);
    assert.equal(alice.losses, 1);
    assert.equal(alice.bestStreak, 3);
    assert.equal(alice.currentStreak, 0);
    assert.equal(alice.fastestWinSeconds, 45);
    assert.ok(alice.achievements.includes('first_win'));
    assert.ok(alice.achievements.includes('speed_demon'));
    assert.ok(alice.achievements.includes('clutch_winner'));
    assert.ok(alice.achievements.includes('streak_3'));
    assert.ok(alice.achievements.includes('bot_slayer'));
  });

  it('sorts leaderboard correctly by wins, streak, and fastest win and excludes bots by default', () => {
    const matches: MatchRecord[] = [
      makeMatch({ id: '1', winnerId: 'alice', winnerName: 'Alice', durationSeconds: 80 }),
      makeMatch({ id: '2', winnerId: 'alice', winnerName: 'Alice', durationSeconds: 75 }),
      makeMatch({ id: '3', winnerId: 'bob', winnerName: 'Bob', durationSeconds: 32 }),
      makeMatch({
        id: '4',
        player2Id: 'bot_hard',
        player2Name: 'Master Bot',
        player2IsBot: true,
        winnerId: 'bot_hard',
        winnerName: 'Master Bot',
        durationSeconds: 20,
      }),
    ];

    const byWins = computeLeaderboardFromMatches(matches, { sortBy: 'wins', limit: 10, includeBots: false });
    assert.equal(byWins.length, 2);
    assert.equal(byWins[0].playerId, 'alice');

    const byFastest = computeLeaderboardFromMatches(matches, { sortBy: 'fastest', limit: 10, includeBots: false });
    assert.equal(byFastest[0].playerId, 'bob');
    assert.equal(byFastest[0].fastestWinSeconds, 32);

    const withBots = computeLeaderboardFromMatches(matches, { sortBy: 'fastest', limit: 10, includeBots: true });
    assert.equal(withBots[0].playerId, 'bot_hard');
  });
});
