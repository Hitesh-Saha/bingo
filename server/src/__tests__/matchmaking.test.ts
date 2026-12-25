import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { MatchmakingService } from '../services/matchmaking.service';

describe('matchmaking.service', () => {
  it('enqueues the first player and pairs FIFO when a second distinct player joins', () => {
    const mm = new MatchmakingService();
    assert.equal(mm.waitingCount, 0);

    const first = mm.enqueue({
      socketId: 's1',
      playerId: 'p1_id',
      playerName: 'Alice',
      avatarColor: '#FF5A5F',
      avatarIcon: 'crown',
    });
    assert.equal(first, null);
    assert.equal(mm.waitingCount, 1);

    const matched = mm.enqueue({
      socketId: 's2',
      playerId: 'p2_id',
      playerName: 'Bob',
      avatarColor: '#3B82F6',
      avatarIcon: 'rocket',
    });
    assert.ok(matched);
    assert.equal(matched.playerId, 'p1_id');
    assert.equal(matched.socketId, 's1');
    assert.equal(matched.avatarIcon, 'crown');
    assert.equal(mm.waitingCount, 0);
  });

  it('deduplicates re-enqueue by playerId or socketId and never self-matches', () => {
    const mm = new MatchmakingService();
    assert.equal(
      mm.enqueue({ socketId: 's1', playerId: 'p1_id', playerName: 'Alice' }),
      null
    );
    assert.equal(
      mm.enqueue({ socketId: 's1_new', playerId: 'p1_id', playerName: 'Alice' }),
      null
    );
    assert.equal(mm.waitingCount, 1);

    assert.equal(
      mm.enqueue({ socketId: 's1_new', playerId: 'p2_id', playerName: 'Bob' }),
      null
    );
    assert.equal(mm.waitingCount, 1);
  });

  it('removes queued players by playerId or socketId accurately', () => {
    const mm = new MatchmakingService();
    mm.enqueue({ socketId: 's1', playerId: 'p1_id', playerName: 'Alice' });

    assert.equal(mm.removeByPlayerId('missing'), false);
    assert.equal(mm.removeBySocketId('missing'), false);

    assert.equal(mm.removeByPlayerId('p1_id'), true);
    assert.equal(mm.waitingCount, 0);

    mm.enqueue({ socketId: 's2', playerId: 'p2_id', playerName: 'Bob' });
    assert.equal(mm.waitingCount, 1);
    assert.equal(mm.removeBySocketId('s2'), true);
    assert.equal(mm.waitingCount, 0);
  });
});
