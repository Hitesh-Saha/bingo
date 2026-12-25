import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { InMemoryMatchRepository } from '../repositories/match.repository';
import { MatchService } from '../services/match.service';
import { MatchStartOutcome, RoomService } from '../services/room.service';

describe('quick play match-found countdown', () => {
  it('starts the matched game automatically after the countdown expires', async () => {
    const repo = new InMemoryMatchRepository();
    const matchService = new MatchService(repo);
    const roomService = new RoomService(matchService, 35, 0.15);

    const startedPromise = new Promise<MatchStartOutcome>((resolve) => {
      roomService.setMatchStartHandler(resolve);
    });

    const createdAt = Date.now();
    const matched = roomService.createMatchedRoom(
      { socketId: 's1', playerId: 'p1', playerName: 'Alice' },
      { socketId: 's2', playerId: 'p2', playerName: 'Bob' }
    );

    assert.equal(matched.room.status, 'ready');
    assert.equal(matched.countdownSeconds, 1);
    assert.ok(new Date(matched.startsAt).getTime() >= createdAt);

    let timeoutId: ReturnType<typeof setTimeout> | undefined;
    let outcome: MatchStartOutcome;
    try {
      outcome = await Promise.race([
        startedPromise,
        new Promise<never>((_, reject) => {
          timeoutId = setTimeout(
            () => reject(new Error('Timed out waiting for Quick Play match start')),
            1000
          );
        }),
      ]);
    } finally {
      if (timeoutId) clearTimeout(timeoutId);
      roomService.disposeAllTimers();
    }

    const elapsedMs = Date.now() - createdAt;
    assert.ok(elapsedMs >= 130, `Expected countdown delay before start, got ${elapsedMs}ms`);
    assert.equal(outcome.roomId, matched.roomId);
    assert.equal(outcome.room.status, 'playing');
    assert.equal(outcome.initialStates.length, 2);
  });

  it('cancels the countdown and returns the remaining opponent if a player leaves early', async () => {
    const repo = new InMemoryMatchRepository();
    const matchService = new MatchService(repo);
    const roomService = new RoomService(matchService, 35, 0.2);

    let started = false;
    roomService.setMatchStartHandler(() => {
      started = true;
    });

    const matched = roomService.createMatchedRoom(
      { socketId: 's1', playerId: 'p1', playerName: 'Alice' },
      { socketId: 's2', playerId: 'p2', playerName: 'Bob' }
    );

    const leaveResult = await roomService.leaveRoom({
      roomId: matched.roomId,
      playerId: 'p1',
      socketId: 's1',
    });

    assert.equal(leaveResult.room, null);
    assert.equal(leaveResult.cancelledQuickPlayOpponent?.playerId, 'p2');
    assert.equal(leaveResult.cancelledQuickPlayOpponent?.socketId, 's2');

    await new Promise((r) => setTimeout(r, 280));
    assert.equal(started, false, 'Countdown should have been cancelled when player left');
    assert.equal(roomService.activeRoomCount, 0);
    roomService.disposeAllTimers();
  });

  it('cancels the countdown and returns the remaining opponent if a player disconnects early', async () => {
    const repo = new InMemoryMatchRepository();
    const matchService = new MatchService(repo);
    const roomService = new RoomService(matchService, 35, 0.2);

    let started = false;
    roomService.setMatchStartHandler(() => {
      started = true;
    });

    roomService.createMatchedRoom(
      { socketId: 's1', playerId: 'p1', playerName: 'Alice' },
      { socketId: 's2', playerId: 'p2', playerName: 'Bob' }
    );

    const detached = roomService.detachSocket('s2');
    assert.ok(detached);
    assert.equal(detached.cancelledQuickPlayOpponent?.playerId, 'p1');
    assert.equal(detached.cancelledQuickPlayOpponent?.socketId, 's1');

    await new Promise((r) => setTimeout(r, 280));
    assert.equal(started, false, 'Countdown should have been cancelled on disconnect');
    assert.equal(roomService.activeRoomCount, 0);
    roomService.disposeAllTimers();
  });
});
