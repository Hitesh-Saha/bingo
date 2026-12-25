import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { InMemoryMatchRepository } from '../repositories/match.repository';
import { MatchService } from '../services/match.service';
import { RoomService } from '../services/room.service';

describe('avatar icons & quick chat', () => {
  it('propagates custom avatarIcon through room creation, join, and game state', () => {
    const repo = new InMemoryMatchRepository();
    const matchService = new MatchService(repo);
    const roomService = new RoomService(matchService);

    const created = roomService.createRoom({
      socketId: 's1',
      playerId: 'p1_id',
      playerName: 'Alice',
      avatarIcon: 'crown',
    });
    assert.equal(created.room.players[0].avatarIcon, 'crown');

    const joined = roomService.joinRoom({
      roomId: created.roomId,
      socketId: 's2',
      playerId: 'p2_id',
      playerName: 'Bob',
      avatarIcon: 'rocket',
    });
    assert.ok(joined.ok);
    assert.equal(joined.room.players[1].avatarIcon, 'rocket');

    const started = roomService.startGame({ roomId: created.roomId, playerId: 'p1_id' });
    assert.ok(started.ok);
    assert.equal(started.initialStates[0].state.players[0].avatarIcon, 'crown');
    assert.equal(started.initialStates[0].state.players[1].avatarIcon, 'rocket');
    roomService.disposeAllTimers();
  });

  it('allows quick banter in lobby and in-game with cooldown protection', () => {
    const repo = new InMemoryMatchRepository();
    const matchService = new MatchService(repo);
    const roomService = new RoomService(matchService);

    const created = roomService.createRoom({
      socketId: 's1',
      playerId: 'p1_id',
      playerName: 'Alice',
      avatarIcon: 'flash',
    });
    roomService.joinRoom({
      roomId: created.roomId,
      socketId: 's2',
      playerId: 'p2_id',
      playerName: 'Bob',
      avatarIcon: 'dice',
    });

    // Lobby pre-game banter
    const lobbyChat = roomService.sendQuickChat({
      roomId: created.roomId,
      playerId: 'p1_id',
      chatId: 'ready',
    });
    assert.ok(lobbyChat.ok);
    assert.equal(lobbyChat.chat.text, 'Ready?');
    assert.equal(lobbyChat.chat.senderIcon, 'flash');

    // Immediate second message from same player is rate-limited
    const spam = roomService.sendQuickChat({
      roomId: created.roomId,
      playerId: 'p1_id',
      chatId: 'no_mercy',
    });
    assert.equal(spam.ok, false);
    assert.equal(spam.error.code, 'RATE_LIMITED');

    // Opponent can still send immediately
    const reply = roomService.sendQuickChat({
      roomId: created.roomId,
      playerId: 'p2_id',
      chatId: 'best_of_3',
    });
    assert.ok(reply.ok);
    assert.equal(reply.chat.text, 'Best of 3?');
    assert.equal(reply.chat.senderIcon, 'dice');

    // Non-participant is rejected
    const outsider = roomService.sendQuickChat({
      roomId: created.roomId,
      playerId: 'outsider',
      chatId: 'no_mercy',
    });
    assert.equal(outsider.ok, false);
    assert.equal(outsider.error.code, 'NOT_PARTICIPANT');

    roomService.disposeAllTimers();
  });
});
