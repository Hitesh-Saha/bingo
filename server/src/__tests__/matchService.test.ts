import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { MatchRecord } from '@bingo/contracts';
import {
  InMemoryMatchRepository,
  MatchRepository,
} from '../repositories/match.repository';
import { MatchService } from '../services/match.service';

function makeMatch(overrides: Partial<MatchRecord>): MatchRecord {
  const now = new Date().toISOString();
  return {
    id: overrides.id ?? 'match_1',
    roomCode: 'AB23CD',
    gameMode: 'pvp',
    botDifficulty: null,
    turnDurationSeconds: 20,
    player1Id: 'p1_id',
    player1Name: 'Alice',
    player1AvatarColor: '#FF5A5F',
    player1IsBot: false,
    player1BingoCount: 5,
    player2Id: 'p2_id',
    player2Name: 'Bob',
    player2AvatarColor: '#3B82F6',
    player2IsBot: false,
    player2BingoCount: 3,
    winnerId: 'p1_id',
    winnerName: 'Alice',
    resultType: 'win',
    simultaneousBingo: false,
    totalMoves: 16,
    calledNumbers: [1, 2, 3],
    player1Board: null,
    player2Board: null,
    startedAt: now,
    endedAt: now,
    durationSeconds: 45,
    ...overrides,
  };
}

describe('InMemoryMatchRepository & MatchService', () => {
  it('stores matches newest-first, filters by participant, and finds by id', async () => {
    const repo = new InMemoryMatchRepository();
    const service = new MatchService(repo);
    assert.equal(service.storageMode, 'memory');

    await service.recordMatch(
      makeMatch({ id: 'm1', player1Id: 'p1_id', player2Id: 'p2_id', endedAt: '2026-01-01T10:00:00.000Z' })
    );
    await service.recordMatch(
      makeMatch({ id: 'm2', player1Id: 'p3_id', player2Id: 'p2_id', winnerId: 'p2_id', winnerName: 'Bob', endedAt: '2026-01-01T11:00:00.000Z' })
    );

    const all = await service.getHistory({ limit: 10 });
    assert.deepEqual(all.map((m) => m.id), ['m2', 'm1']);

    const p1Only = await service.getHistory({ playerId: 'p1_id', limit: 10 });
    assert.deepEqual(p1Only.map((m) => m.id), ['m1']);

    const limited = await service.getHistory({ limit: 1 });
    assert.equal(limited.length, 1);

    assert.equal((await service.getMatchById('m1'))?.id, 'm1');
    assert.equal(await service.getMatchById('does-not-exist'), null);
  });

  it('computes player stats, streaks, achievements, and leaderboard', async () => {
    const repo = new InMemoryMatchRepository();
    const service = new MatchService(repo);

    await service.recordMatch(
      makeMatch({
        id: 'm1',
        winnerId: 'p1_id',
        winnerName: 'Alice',
        durationSeconds: 30,
        simultaneousBingo: true,
        endedAt: '2026-01-01T10:00:00.000Z',
      })
    );
    await service.recordMatch(
      makeMatch({
        id: 'm2',
        winnerId: 'p1_id',
        winnerName: 'Alice',
        durationSeconds: 70,
        endedAt: '2026-01-01T10:05:00.000Z',
      })
    );

    const stats = await service.getPlayerStats('p1_id');
    assert.equal(stats.gamesPlayed, 2);
    assert.equal(stats.wins, 2);
    assert.equal(stats.losses, 0);
    assert.equal(stats.winRate, 100);
    assert.equal(stats.currentStreak, 2);
    assert.equal(stats.bestStreak, 2);
    assert.equal(stats.fastestWinSeconds, 30);
    assert.equal(stats.averageDurationSeconds, 50);
    assert.ok(stats.achievements.includes('first_win'));
    assert.ok(stats.achievements.includes('speed_demon'));
    assert.ok(stats.achievements.includes('clutch_winner'));

    const lb = await service.getLeaderboard({ sortBy: 'wins', limit: 10, includeBots: false });
    assert.equal(lb[0].playerId, 'p1_id');
    assert.equal(lb[0].wins, 2);
  });

  it('swallows persistence errors inside recordMatch without crashing gameplay', async () => {
    let closeCalled = false;
    const failingRepo: MatchRepository = {
      mode: 'memory',
      async saveMatch() {
        throw new Error('DB down');
      },
      async listMatches() {
        return [];
      },
      async getMatchById() {
        return null;
      },
      async getLeaderboard() {
        return [];
      },
      async getPlayerThemes() {
        return {
          selectedBoardTheme: 'classic_arcade',
          unlockedBoardThemes: ['classic_arcade', 'neon_arcade'],
        };
      },
      async savePlayerThemes() {
        return {
          selectedBoardTheme: 'classic_arcade',
          unlockedBoardThemes: ['classic_arcade', 'neon_arcade'],
        };
      },
      async getRankedLeaderboard() {
        return [];
      },
      async getPlayerRating() {
        return { eloRating: 1000, peakEloRating: 1000, rankTier: 'bronze' };
      },
      async getOrAssignPlayerTag() {
        return 'TEST01';
      },
      async findPlayerByTag() {
        return null;
      },
      async getPlayerRecord() {
        return null;
      },
      async getPushToken() {
        return null;
      },
      async savePushToken() {},
      async getFriendIds() {
        return [];
      },
      async addFriend() {},
      async removeFriend() {},
      async listFriendRequests() {
        return [];
      },
      async createOrUpdateFriendRequest() {
        throw new Error('not implemented');
      },
      async respondFriendRequest() {
        return null;
      },
      async cancelFriendRequest() {
        return null;
      },
      async getPlayerSocialSummaries() {
        return new Map();
      },
      async close() {
        closeCalled = true;
      },
    };

    const service = new MatchService(failingRepo);
    await assert.doesNotReject(() => service.recordMatch(makeMatch({ id: 'm_fail' })));
    await service.close();
    assert.equal(closeCalled, true);
  });
});
