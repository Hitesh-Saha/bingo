import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { InMemoryMatchRepository } from '../repositories/match.repository';
import { MatchService } from '../services/match.service';
import { MoveOutcome, RoomService } from '../services/room.service';

describe('disconnect auto-forfeit grace timer', () => {
  it('cancels the forfeit timer when the player reconnects before expiration', async () => {
    const repo = new InMemoryMatchRepository();
    const matchService = new MatchService(repo);
    const roomService = new RoomService(matchService, 0.25);

    let autoOutcome: MoveOutcome | null = null;
    roomService.setAutoMoveHandler((outcome) => {
      autoOutcome = outcome;
    });

    const created = roomService.createRoom({
      socketId: 's1',
      playerId: 'p1_id',
      playerName: 'Alice',
    });
    roomService.joinRoom({
      roomId: created.roomId,
      socketId: 's2',
      playerId: 'p2_id',
      playerName: 'Bob',
    });
    const started = roomService.startGame({ roomId: created.roomId, playerId: 'p1_id' });
    assert.ok(started.ok);

    // Player 1 disconnects -> grace deadline returned
    const detached = roomService.detachSocket('s1');
    assert.ok(detached?.forfeitDeadlineAt, 'Expected forfeitDeadlineAt on mid-match disconnect');

    // Player 1 reconnects before 250ms grace window expires
    const rejoined = roomService.joinRoom({
      roomId: created.roomId,
      socketId: 's1_new',
      playerId: 'p1_id',
      playerName: 'Alice',
    });
    assert.ok(rejoined.ok && rejoined.activeGame);

    await new Promise((r) => setTimeout(r, 350));
    assert.equal(autoOutcome, null, 'Forfeit timer should have been cancelled on reconnect');
    roomService.disposeAllTimers();
  });

  it('awards a forfeit win to the opponent when the grace timer expires', async () => {
    const repo = new InMemoryMatchRepository();
    const matchService = new MatchService(repo);
    const roomService = new RoomService(matchService, 0.15);

    const finishedPromise = new Promise<MoveOutcome>((resolve) => {
      roomService.setAutoMoveHandler(resolve);
    });

    const created = roomService.createRoom({
      socketId: 's1',
      playerId: 'p1_id',
      playerName: 'Alice',
    });
    roomService.joinRoom({
      roomId: created.roomId,
      socketId: 's2',
      playerId: 'p2_id',
      playerName: 'Bob',
    });
    const started = roomService.startGame({ roomId: created.roomId, playerId: 'p1_id' });
    assert.ok(started.ok);

    const detached = roomService.detachSocket('s1');
    assert.ok(detached?.forfeitDeadlineAt);

    let timeoutId: ReturnType<typeof setTimeout> | undefined;
    let outcome: MoveOutcome;
    try {
      outcome = await Promise.race([
        finishedPromise,
        new Promise<never>((_, reject) => {
          timeoutId = setTimeout(
            () => reject(new Error('Timed out waiting for disconnect forfeit')),
            1000
          );
        }),
      ]);
    } finally {
      if (timeoutId) clearTimeout(timeoutId);
      roomService.disposeAllTimers();
    }

    assert.ok(outcome.ok && outcome.type === 'finished');
    assert.equal(outcome.payload.resultType, 'forfeit');
    assert.equal(outcome.payload.winnerId, 'p2_id');

    const saved = await repo.listMatches({ limit: 10 });
    assert.equal(saved.length, 1);
    assert.equal(saved[0].resultType, 'forfeit');
    assert.equal(saved[0].winnerId, 'p2_id');
  });
});
