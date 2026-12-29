import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { MatchRecord } from '@bingo/contracts';
import { InMemoryMatchRepository } from '../repositories/match.repository';
import { MatchService } from '../services/match.service';
import { MatchmakingService, allowedEloGap } from '../services/matchmaking.service';
import { PresenceService } from '../services/presence.service';
import { isValidExpoPushToken } from '../services/push.service';
import { calculateEloResult, getRankTier } from '../utils/elo';

function makePvpMatch(id: string, winnerId: string, gameMode: 'pvp' | 'bot' = 'pvp'): MatchRecord {
  const now = new Date().toISOString();
  return {
    id,
    roomCode: 'AB23CD',
    gameMode,
    botDifficulty: gameMode === 'bot' ? 'hard' : null,
    turnDurationSeconds: 20,
    player1Id: 'p1_id',
    player1Name: 'Alice',
    player1AvatarColor: '#FF5A5F',
    player1IsBot: false,
    player1BingoCount: winnerId === 'p1_id' ? 5 : 2,
    player2Id: gameMode === 'bot' ? 'bot_hard' : 'p2_id',
    player2Name: gameMode === 'bot' ? 'Master Bot' : 'Bob',
    player2AvatarColor: '#3B82F6',
    player2IsBot: gameMode === 'bot',
    player2BingoCount: winnerId === 'p1_id' ? 2 : 5,
    winnerId,
    winnerName: winnerId === 'p1_id' ? 'Alice' : 'Bob',
    resultType: 'win',
    simultaneousBingo: false,
    totalMoves: 15,
    calledNumbers: [1, 2, 3, 4, 5],
    player1Board: null,
    player2Board: null,
    startedAt: now,
    endedAt: now,
    durationSeconds: 45,
  };
}

describe('ELO rating, ranks, presence, push & social', () => {
  it('computes new rank tiers and dynamic Elo deltas accurately', () => {
    assert.equal(getRankTier(0), 'bronze');
    assert.equal(getRankTier(999), 'bronze');
    assert.equal(getRankTier(1000), 'silver');
    assert.equal(getRankTier(1999), 'silver');
    assert.equal(getRankTier(2000), 'gold');
    assert.equal(getRankTier(3499), 'gold');
    assert.equal(getRankTier(3500), 'diamond');
    assert.equal(getRankTier(5499), 'diamond');
    assert.equal(getRankTier(5500), 'legend');

    // Fast dominant win earns significantly more than a slow close win
    const fastDominant = calculateEloResult(1000, 1000, {
      durationSeconds: 45,
      totalMoves: 12,
      winnerBingoCount: 5,
      loserBingoCount: 1,
    });
    const slowClose = calculateEloResult(1000, 1000, {
      durationSeconds: 300,
      totalMoves: 24,
      winnerBingoCount: 5,
      loserBingoCount: 4,
    });
    assert.ok(fastDominant.winnerDelta > slowClose.winnerDelta);
    assert.ok(fastDominant.winnerDelta >= 120);
    assert.ok(slowClose.winnerDelta >= 50);
    assert.ok(fastDominant.loserDelta < 0);
    assert.ok(slowClose.loserDelta < 0);
    assert.ok(fastDominant.loserDelta < slowClose.loserDelta, 'Bigger margin costs more ELO');

    // Clutch tie-break grants bonus
    const clutch = calculateEloResult(1000, 1000, {
      durationSeconds: 100,
      totalMoves: 19,
      winnerBingoCount: 5,
      loserBingoCount: 5,
      simultaneousBingo: true,
    });
    assert.equal(clutch.breakdown.clutchBonus, 15);

    // Even beating a much weaker player grants at least +50
    const favored = calculateEloResult(3000, 200, {
      durationSeconds: 320,
      totalMoves: 24,
      winnerBingoCount: 5,
      loserBingoCount: 4,
    });
    assert.equal(favored.winnerDelta, 50);

    // Beating a much stronger player earns more than beating an equal one
    const upset = calculateEloResult(500, 2500, {
      durationSeconds: 120,
      totalMoves: 18,
      winnerBingoCount: 5,
      loserBingoCount: 3,
    });
    const even = calculateEloResult(1000, 1000, {
      durationSeconds: 120,
      totalMoves: 18,
      winnerBingoCount: 5,
      loserBingoCount: 3,
    });
    assert.ok(upset.winnerDelta > even.winnerDelta);

    // Forfeit grants minimum +50 gain and base drop
    const forfeit = calculateEloResult(1000, 1000, { resultType: 'forfeit' });
    assert.equal(forfeit.winnerDelta, 50);
    assert.equal(forfeit.loserDelta, -35);

    // Floor at 0 ELO
    const floor = calculateEloResult(500, 10);
    assert.equal(floor.loserNextElo, 0);
  });

  it('pairs evenly matched players in Quick Play and widens gap over wait time', () => {
    assert.equal(allowedEloGap(0), 150);
    assert.equal(allowedEloGap(5000), 225);
    assert.equal(allowedEloGap(35000), Number.POSITIVE_INFINITY);

    const mm = new MatchmakingService();
    const t0 = 100000;
    assert.equal(mm.enqueue({ socketId: 's1', playerId: 'p1', playerName: 'Low', eloRating: 1000 }, t0), null);
    assert.equal(mm.enqueue({ socketId: 's2', playerId: 'p2', playerName: 'High', eloRating: 1400 }, t0), null);

    // Close to 1000 -> matches p1 instead of p2
    const matched = mm.enqueue({ socketId: 's3', playerId: 'p3', playerName: 'Mid', eloRating: 1050 }, t0 + 1000);
    assert.equal(matched?.playerId, 'p1');

    // After 35s wait, wide rating gap pairs cleanly
    const wide = mm.enqueue({ socketId: 's4', playerId: 'p4', playerName: 'VeryLow', eloRating: 900 }, t0 + 35000);
    assert.equal(wide?.playerId, 'p2');
  });

  it('tracks multi-socket player online presence accurately', () => {
    const presence = new PresenceService();
    assert.equal(presence.register('alice', 'sock1').becameOnline, true);
    assert.equal(presence.register('alice', 'sock2').becameOnline, false);
    assert.equal(presence.isOnline('alice'), true);
    assert.equal(presence.unregister('sock1')?.wentOffline, false);
    assert.equal(presence.isOnline('alice'), true);
    assert.equal(presence.unregister('sock2')?.wentOffline, true);
    assert.equal(presence.isOnline('alice'), false);
  });

  it('validates Expo push tokens strictly', () => {
    assert.equal(isValidExpoPushToken('ExponentPushToken[abc123]'), true);
    assert.equal(isValidExpoPushToken('ExpoPushToken[xyz]'), true);
    assert.equal(isValidExpoPushToken('random-string'), false);
    assert.equal(isValidExpoPushToken(null), false);
  });

  it('updates Elo on PvP matches only and manages friends + recent opponents', async () => {
    const repo = new InMemoryMatchRepository();
    const service = new MatchService(repo);

    await service.recordMatch(makePvpMatch('m1', 'p1_id', 'pvp'));
    const r1 = await service.getPlayerRating('p1_id');
    const r2 = await service.getPlayerRating('p2_id');
    assert.ok(r1.eloRating >= 50);
    assert.equal(r2.eloRating, 0, 'New loser starts at 0 and stays clamped at 0');

    // Bot match does NOT change Elo
    const beforeBot = r1.eloRating;
    await service.recordMatch(makePvpMatch('m2', 'p1_id', 'bot'));
    assert.equal((await service.getPlayerRating('p1_id')).eloRating, beforeBot);

    // Social graph shows p2 as recent opponent before adding as friend
    const beforeFriend = await service.getSocialGraph('p1_id', new Set(['p2_id']));
    assert.equal(beforeFriend.friends.length, 0);
    assert.equal(beforeFriend.recentOpponents[0].playerId, 'p2_id');
    assert.equal(beforeFriend.recentOpponents[0].isOnline, true);

    await service.addFriend('p1_id', 'p2_id');
    const afterFriend = await service.getSocialGraph('p1_id', new Set(['p2_id']));
    assert.equal(afterFriend.friends.length, 1);
    assert.equal(afterFriend.recentOpponents.length, 0);

    await service.removeFriend('p1_id', 'p2_id');
    const afterRemove = await service.getSocialGraph('p1_id', new Set());
    assert.equal(afterRemove.friends.length, 0);
  });

  it('supports hashtag ID search, friend requests (accept/decline/cancel/auto-accept), and player cards', async () => {
    const repo = new InMemoryMatchRepository();
    const service = new MatchService(repo);
    await service.recordMatch(makePvpMatch('m_req_1', 'p1_id', 'pvp'));

    const p2Profile = await service.getPlayerFullProfile('p2_id');
    assert.ok(p2Profile.playerTag && p2Profile.playerTag.length === 6);

    // Search by hashtag ID (case-insensitive, with leading #)
    const found = await service.searchPlayerByTag(
      `#${p2Profile.playerTag!.toLowerCase()}`,
      'p1_id',
      new Set(['p2_id'])
    );
    assert.ok(found);
    assert.equal(found.playerId, 'p2_id');
    assert.equal(found.friendshipStatus, 'none');
    assert.equal(found.isOnline, true);

    // Send request p1 -> p2
    const sent = await service.sendFriendRequest('p1_id', { targetTag: p2Profile.playerTag }, new Set());
    assert.equal(sent.ok, true);
    if (!sent.ok) return;
    assert.equal(sent.autoAccepted, false);
    assert.equal(sent.social.outgoingRequests.length, 1);

    // Duplicate pending request returns 409
    const dup = await service.sendFriendRequest('p1_id', { targetPlayerId: 'p2_id' }, new Set());
    assert.equal(dup.ok, false);
    if (!dup.ok) assert.equal(dup.status, 409);

    // p2 sees incoming request on card & social graph
    const p2CardFromP1 = await service.getPlayerCard('p1_id', 'p2_id', new Set());
    assert.equal(p2CardFromP1?.friendshipStatus, 'incoming_pending');
    assert.equal(p2CardFromP1?.pendingRequestId, sent.request.id);

    // p1 cancels request
    const cancelled = await service.cancelFriendRequest('p1_id', sent.request.id, new Set());
    assert.equal(cancelled.ok, true);
    const p1SocialAfterCancel = await service.getSocialGraph('p1_id', new Set());
    assert.equal(p1SocialAfterCancel.outgoingRequests.length, 0);

    // Send again p1 -> p2, then p2 sends p2 -> p1 => auto-accepts bidirectionally!
    const sent2 = await service.sendFriendRequest('p1_id', { targetPlayerId: 'p2_id' }, new Set());
    assert.equal(sent2.ok, true);
    const reverse = await service.sendFriendRequest('p2_id', { targetPlayerId: 'p1_id' }, new Set());
    assert.equal(reverse.ok, true);
    if (reverse.ok) {
      assert.equal(reverse.autoAccepted, true);
    }

    const p1AfterAccept = await service.getSocialGraph('p1_id', new Set());
    const p2AfterAccept = await service.getSocialGraph('p2_id', new Set());
    assert.equal(p1AfterAccept.friends.length, 1);
    assert.equal(p2AfterAccept.friends.length, 1);

    const cardFriend = await service.getPlayerCard('p2_id', 'p1_id', new Set());
    assert.equal(cardFriend?.friendshipStatus, 'friend');
    assert.ok(cardFriend!.stats.gamesPlayed >= 1);
    assert.ok(cardFriend!.unlockedBoardThemes.length >= 2);
  });
});
