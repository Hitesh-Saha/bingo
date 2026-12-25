import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { InMemoryMatchRepository } from '../repositories/match.repository';
import { MatchService } from '../services/match.service';
import { RoomService } from '../services/room.service';

describe('room.service full lifecycle', () => {
  it('handles room creation, joining, validation errors, and reconnection', async () => {
    const repo = new InMemoryMatchRepository();
    const roomService = new RoomService(new MatchService(repo));

    const missing = roomService.joinRoom({
      roomId: 'ZZZZZZ',
      socketId: 's1',
      playerId: 'p1_id',
      playerName: 'Alice',
    });
    assert.equal(missing.ok, false);
    assert.equal(missing.error.code, 'ROOM_NOT_FOUND');

    const created = roomService.createRoom({
      socketId: 's1',
      playerId: 'p1_id',
      playerName: 'Alice',
      avatarColor: '#FF5A5F',
      avatarIcon: 'crown',
      turnDurationSeconds: 15,
    });
    assert.equal(created.room.status, 'waiting');
    assert.equal(created.room.turnDurationSeconds, 15);
    assert.equal(created.draftBoard.length, 5);

    const joined = roomService.joinRoom({
      roomId: created.roomId,
      socketId: 's2',
      playerId: 'p2_id',
      playerName: 'Bob',
      avatarColor: '#FF5A5F', // should be deduplicated to a different color
      avatarIcon: 'dice',
    });
    assert.ok(joined.ok);
    assert.equal(joined.room.status, 'ready');
    assert.notEqual(
      joined.room.players[0].avatarColor,
      joined.room.players[1].avatarColor
    );

    const full = roomService.joinRoom({
      roomId: created.roomId,
      socketId: 's3',
      playerId: 'p3_id',
      playerName: 'Carol',
    });
    assert.equal(full.ok, false);
    assert.equal(full.error.code, 'ROOM_FULL');

    // Reconnect p1 with a new socketId and updated name
    const rejoined = roomService.joinRoom({
      roomId: created.roomId,
      socketId: 's1_new',
      playerId: 'p1_id',
      playerName: 'Alice2',
    });
    assert.ok(rejoined.ok);
    assert.equal(rejoined.room.players[0].name, 'Alice2');
    assert.ok(rejoined.draftBoard);

    roomService.disposeAllTimers();
  });

  it('handles draft board editing, ready toggles, turn timer, and startGame guards', () => {
    const repo = new InMemoryMatchRepository();
    const roomService = new RoomService(new MatchService(repo));

    const created = roomService.createRoom({
      socketId: 's1',
      playerId: 'p1_id',
      playerName: 'Alice',
    });

    // Cannot start with only 1 player
    const needTwo = roomService.startGame({ roomId: created.roomId, playerId: 'p1_id' });
    assert.equal(needTwo.ok, false);
    assert.equal(needTwo.error.code, 'NEED_TWO_PLAYERS');

    roomService.joinRoom({
      roomId: created.roomId,
      socketId: 's2',
      playerId: 'p2_id',
      playerName: 'Bob',
    });

    // Non-host cannot change timer or start
    const nonHostTimer = roomService.setTurnDuration({
      roomId: created.roomId,
      playerId: 'p2_id',
      turnDurationSeconds: 30,
    });
    assert.equal(nonHostTimer.ok, false);
    assert.equal(nonHostTimer.error.code, 'NOT_HOST');

    const nonHostStart = roomService.startGame({ roomId: created.roomId, playerId: 'p2_id' });
    assert.equal(nonHostStart.ok, false);
    assert.equal(nonHostStart.error.code, 'NOT_HOST');

    // Ready + swap resets ready
    const ready = roomService.setBoardReady({
      roomId: created.roomId,
      playerId: 'p1_id',
      ready: true,
    });
    assert.ok(ready.ok && ready.room.players[0].boardReady);

    const swapped = roomService.swapDraftBoardCells({
      roomId: created.roomId,
      playerId: 'p1_id',
      from: { row: 0, col: 0 },
      to: { row: 4, col: 4 },
    });
    assert.ok(swapped.ok);
    assert.equal(swapped.room.players[0].boardReady, false);

    const reshuffled = roomService.reshuffleDraftBoard({
      roomId: created.roomId,
      playerId: 'p1_id',
    });
    assert.ok(reshuffled.ok);
    assert.equal(new Set(reshuffled.draftBoard.flat()).size, 25);

    const hostTimer = roomService.setTurnDuration({
      roomId: created.roomId,
      playerId: 'p1_id',
      turnDurationSeconds: 30,
    });
    assert.ok(hostTimer.ok && hostTimer.room.turnDurationSeconds === 30);

    const started = roomService.startGame({ roomId: created.roomId, playerId: 'p1_id' });
    assert.ok(started.ok);
    assert.equal(started.initialStates[0].state.turnDurationSeconds, 30);
    // Strict privacy invariant: no opponent board or bingo count exposed
    assert.equal('opponentBoard' in started.initialStates[0].state, false);
    assert.equal('opponentBingoCount' in started.initialStates[0].state, false);

    // Cannot reshuffle / swap / start / change timer once playing
    assert.equal(
      roomService.reshuffleDraftBoard({ roomId: created.roomId, playerId: 'p1_id' }).ok,
      false
    );
    assert.equal(
      roomService.setTurnDuration({
        roomId: created.roomId,
        playerId: 'p1_id',
        turnDurationSeconds: 15,
      }).ok,
      false
    );
    assert.equal(roomService.startGame({ roomId: created.roomId, playerId: 'p1_id' }).ok, false);

    roomService.disposeAllTimers();
  });

  it('plays through turns, rejects invalid moves, finishes with winner, and supports rematch', async () => {
    const repo = new InMemoryMatchRepository();
    const roomService = new RoomService(new MatchService(repo));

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

    // Cannot select before playing
    const earlyMove = await roomService.selectNumber({
      roomId: created.roomId,
      playerId: 'p1_id',
      number: 1,
    });
    assert.equal(earlyMove.ok, false);
    assert.equal(earlyMove.error.code, 'NOT_PLAYING');

    const started = roomService.startGame({ roomId: created.roomId, playerId: 'p1_id' });
    assert.ok(started.ok);

    let turnPlayerId = started.initialStates[0].state.currentTurnPlayerId;
    const otherId = turnPlayerId === 'p1_id' ? 'p2_id' : 'p1_id';

    // Out-of-turn rejected
    const outOfTurn = await roomService.selectNumber({
      roomId: created.roomId,
      playerId: otherId,
      number: 1,
    });
    assert.equal(outOfTurn.ok, false);
    assert.equal(outOfTurn.error.code, 'NOT_YOUR_TURN');

    // First valid move
    const firstMove = await roomService.selectNumber({
      roomId: created.roomId,
      playerId: turnPlayerId,
      number: 1,
    });
    assert.ok(firstMove.ok && firstMove.type === 'updated');
    turnPlayerId = firstMove.updates[0].state.currentTurnPlayerId;

    // Duplicate number rejected
    const dupMove = await roomService.selectNumber({
      roomId: created.roomId,
      playerId: turnPlayerId,
      number: 1,
    });
    assert.equal(dupMove.ok, false);
    assert.equal(dupMove.error.code, 'ALREADY_CALLED');

    // Finish match by playing numbers 2..25
    let finished = false;
    for (let num = 2; num <= 25 && !finished; num++) {
      const outcome = await roomService.selectNumber({
        roomId: created.roomId,
        playerId: turnPlayerId,
        number: num,
      });
      assert.ok(outcome.ok);
      if (outcome.type === 'finished') {
        finished = true;
        assert.equal(outcome.payload.resultType, 'win');
        assert.equal(outcome.payload.revealedBoards.length, 2);
      } else {
        turnPlayerId = outcome.updates[0].state.currentTurnPlayerId;
      }
    }
    assert.equal(finished, true);
    assert.equal((await repo.listMatches({ limit: 10 })).length, 1);

    // Rematch resets state with fresh boards
    const rematch = roomService.rematch({ roomId: created.roomId, playerId: 'p2_id' });
    assert.ok(rematch.ok);
    assert.equal(rematch.room.status, 'playing');
    assert.equal(rematch.room.calledNumbers.length, 0);

    roomService.disposeAllTimers();
  });

  it('enforces emote cooldown and validates sender participation', () => {
    const repo = new InMemoryMatchRepository();
    const roomService = new RoomService(new MatchService(repo));

    const created = roomService.createRoom({
      socketId: 's1',
      playerId: 'p1_id',
      playerName: 'Alice',
    });

    const okEmote = roomService.sendEmote({
      roomId: created.roomId,
      playerId: 'p1_id',
      emoteId: 'fire',
    });
    assert.ok(okEmote.ok && okEmote.emote.emoji === '🔥');

    const cooldown = roomService.sendEmote({
      roomId: created.roomId,
      playerId: 'p1_id',
      emoteId: 'gg',
    });
    assert.equal(cooldown.ok, false);
    assert.equal(cooldown.error.code, 'RATE_LIMITED');

    const outsider = roomService.sendEmote({
      roomId: created.roomId,
      playerId: 'outsider',
      emoteId: 'fire',
    });
    assert.equal(outsider.ok, false);
    assert.equal(outsider.error.code, 'NOT_PARTICIPANT');

    roomService.disposeAllTimers();
  });

  it('supports bot match creation, host promotion on waiting leave, forfeit on active leave, and stale cleanup', async () => {
    const repo = new InMemoryMatchRepository();
    const roomService = new RoomService(new MatchService(repo));

    // Bot match starts immediately and cleans up when human leaves
    const botMatch = roomService.createBotMatch({
      socketId: 's_bot',
      playerId: 'p1_id',
      playerName: 'Alice',
      difficulty: 'medium',
      turnDurationSeconds: 15,
    });
    assert.equal(botMatch.room.status, 'playing');
    assert.equal(botMatch.room.players[1].isBot, true);
    assert.equal(botMatch.room.players[1].avatarIcon, 'gamepad');
    const botLeave = await roomService.leaveRoom({
      roomId: botMatch.roomId,
      playerId: 'p1_id',
      socketId: 's_bot',
    });
    assert.equal(botLeave.room, null);
    assert.equal(roomService.activeRoomCount, 0);

    // Waiting/ready leave promotes remaining player to host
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
    const hostLeft = await roomService.leaveRoom({
      roomId: created.roomId,
      playerId: 'p1_id',
      socketId: 's1',
    });
    assert.ok(hostLeft.room);
    assert.equal(hostLeft.room.status, 'waiting');
    assert.equal(hostLeft.room.hostId, 'p2_id');
    assert.equal(hostLeft.room.players[0].isHost, true);

    // Active leave awards forfeit win
    roomService.joinRoom({
      roomId: created.roomId,
      socketId: 's1b',
      playerId: 'p1_id',
      playerName: 'Alice',
    });
    roomService.startGame({ roomId: created.roomId, playerId: 'p2_id' });
    const forfeitLeave = await roomService.leaveRoom({
      roomId: created.roomId,
      playerId: 'p2_id',
      socketId: 's2',
    });
    assert.ok(forfeitLeave.forfeitFinished);
    assert.equal(forfeitLeave.forfeitFinished.payload.resultType, 'forfeit');
    assert.equal(forfeitLeave.forfeitFinished.payload.winnerId, 'p1_id');

    // Stale room cleanup removes disconnected rooms past maxAgeMs
    roomService.detachSocket('s1b');
    roomService.cleanupStaleRooms(-1);
    assert.equal(roomService.activeRoomCount, 0);

    // Unknown socket detach returns null
    assert.equal(roomService.detachSocket('unknown-socket'), null);
    roomService.disposeAllTimers();
  });

  it('rejects manual startGame while a Quick Play countdown is active', () => {
    const repo = new InMemoryMatchRepository();
    const roomService = new RoomService(new MatchService(repo), 35, 5);

    const matched = roomService.createMatchedRoom(
      { socketId: 's1', playerId: 'p1_id', playerName: 'Alice' },
      { socketId: 's2', playerId: 'p2_id', playerName: 'Bob' }
    );

    const manualStart = roomService.startGame({
      roomId: matched.roomId,
      playerId: 'p1_id',
    });
    assert.equal(manualStart.ok, false);
    assert.equal(manualStart.error.code, 'MATCH_STARTING');

    roomService.disposeAllTimers();
  });
});
