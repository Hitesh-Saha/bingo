import http from 'node:http';
import { AddressInfo } from 'node:net';
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { io as createClient, Socket } from 'socket.io-client';
import {
  GamePersonalState,
  QueueJoinAck,
  QueueMatchCancelledPayload,
  QueueMatchedPayload,
  RoomChatBroadcast,
  RoomCreateAck,
  RoomJoinAck,
  SOCKET_EVENTS,
  SimpleAck,
} from '@bingo/contracts';
import { createApp } from '../app';
import { InMemoryMatchRepository } from '../repositories/match.repository';
import { MatchService } from '../services/match.service';
import { RoomService } from '../services/room.service';
import { createSocketServer } from '../sockets';

function waitForEvent<T>(socket: Socket, event: string, timeoutMs = 3000): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timed out waiting for ${event}`)), timeoutMs);
    socket.once(event, (data: T) => {
      clearTimeout(timer);
      resolve(data);
    });
  });
}

function emitWithAck<T>(socket: Socket, event: string, payload: unknown): Promise<T> {
  return new Promise((resolve, reject) => {
    socket.timeout(3000).emit(event, payload, (err: Error | null, res: T) => {
      if (err) reject(err);
      else resolve(res);
    });
  });
}

describe('socket handlers integration', () => {
  let server: http.Server;
  let roomService: RoomService;
  let s1: Socket;
  let s2: Socket;

  before(async () => {
    const repo = new InMemoryMatchRepository();
    const matchService = new MatchService(repo);
    roomService = new RoomService(matchService, 35, 0.2);
    server = http.createServer(createApp(matchService, roomService));
    createSocketServer(server, roomService);

    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const addr = server.address() as AddressInfo;
    const url = `http://127.0.0.1:${addr.port}`;

    s1 = createClient(url, { transports: ['websocket'] });
    s2 = createClient(url, { transports: ['websocket'] });
    await Promise.all([waitForEvent(s1, 'connect'), waitForEvent(s2, 'connect')]);
  });

  after(async () => {
    s1.disconnect();
    s2.disconnect();
    roomService.disposeAllTimers();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('rejects invalid Zod payloads cleanly via ack', async () => {
    const badCreate = await emitWithAck<RoomCreateAck>(s1, SOCKET_EVENTS.ROOM_CREATE, {});
    assert.equal(badCreate.ok, false);
    assert.equal(badCreate.error.code, 'INVALID_PAYLOAD');

    const badChat = await emitWithAck<SimpleAck>(s1, SOCKET_EVENTS.ROOM_SEND_CHAT, {
      roomId: 'AB23CD',
      playerId: 'p1_id',
      chatId: 'not_allowed',
    });
    assert.equal(badChat.ok, false);
    assert.equal(badChat.error.code, 'INVALID_PAYLOAD');

    const badQueue = await emitWithAck<QueueJoinAck>(s1, SOCKET_EVENTS.QUEUE_JOIN, {});
    assert.equal(badQueue.ok, false);
    assert.equal(badQueue.error.code, 'INVALID_PAYLOAD');
  });

  it('broadcasts avatar icons and quick banter chat in lobby and game', async () => {
    const created = await emitWithAck<RoomCreateAck>(s1, SOCKET_EVENTS.ROOM_CREATE, {
      playerId: 'sock_p1',
      playerName: 'Alice',
      avatarIcon: 'crown',
    });
    assert.ok(created.ok);

    const joined = await emitWithAck<RoomJoinAck>(s2, SOCKET_EVENTS.ROOM_JOIN, {
      roomId: created.roomId,
      playerId: 'sock_p2',
      playerName: 'Bob',
      avatarIcon: 'rocket',
    });
    assert.ok(joined.ok);
    assert.equal(joined.room.players[0].avatarIcon, 'crown');
    assert.equal(joined.room.players[1].avatarIcon, 'rocket');

    const c1 = waitForEvent<RoomChatBroadcast>(s1, SOCKET_EVENTS.ROOM_CHAT);
    const c2 = waitForEvent<RoomChatBroadcast>(s2, SOCKET_EVENTS.ROOM_CHAT);
    const chatAck = await emitWithAck<SimpleAck>(s1, SOCKET_EVENTS.ROOM_SEND_CHAT, {
      roomId: created.roomId,
      playerId: 'sock_p1',
      chatId: 'ready',
    });
    assert.ok(chatAck.ok);
    const [msg1, msg2] = await Promise.all([c1, c2]);
    assert.equal(msg1.text, 'Ready?');
    assert.equal(msg2.senderIcon, 'crown');

    await emitWithAck<SimpleAck>(s1, SOCKET_EVENTS.ROOM_LEAVE, {
      roomId: created.roomId,
      playerId: 'sock_p1',
    });
    await emitWithAck<SimpleAck>(s2, SOCKET_EVENTS.ROOM_LEAVE, {
      roomId: created.roomId,
      playerId: 'sock_p2',
    });
  });

  it('pairs Quick Play players with countdown and handles early cancellation + requeue', async () => {
    // 1. Pair and cancel during countdown
    const q1 = await emitWithAck<QueueJoinAck>(s1, SOCKET_EVENTS.QUEUE_JOIN, {
      playerId: 'qp_p1',
      playerName: 'Alice',
      avatarIcon: 'flash',
    });
    assert.ok(q1.ok && q1.status === 'searching');

    const m1P = waitForEvent<QueueMatchedPayload>(s1, SOCKET_EVENTS.QUEUE_MATCHED);
    const m2P = waitForEvent<QueueMatchedPayload>(s2, SOCKET_EVENTS.QUEUE_MATCHED);
    const q2 = await emitWithAck<QueueJoinAck>(s2, SOCKET_EVENTS.QUEUE_JOIN, {
      playerId: 'qp_p2',
      playerName: 'Bob',
      avatarIcon: 'dice',
    });
    assert.ok(q2.ok && q2.status === 'matched');
    const [m1, m2] = await Promise.all([m1P, m2P]);
    assert.equal(m1.opponentIcon, 'dice');
    assert.equal(m2.opponentIcon, 'flash');
    assert.ok(m1.startsAt && m1.countdownSeconds >= 1);

    const cancelP = waitForEvent<QueueMatchCancelledPayload>(s1, SOCKET_EVENTS.QUEUE_MATCH_CANCELLED);
    await emitWithAck<SimpleAck>(s2, SOCKET_EVENTS.ROOM_LEAVE, {
      roomId: m2.roomId,
      playerId: 'qp_p2',
    });
    const cancelled = await cancelP;
    assert.equal(cancelled.requeued, true);

    // 2. Rejoined p2 immediately matches requeued p1 and game starts after countdown
    const start1P = waitForEvent<GamePersonalState>(s1, SOCKET_EVENTS.GAME_STARTED, 2000);
    const start2P = waitForEvent<GamePersonalState>(s2, SOCKET_EVENTS.GAME_STARTED, 2000);
    const q2Again = await emitWithAck<QueueJoinAck>(s2, SOCKET_EVENTS.QUEUE_JOIN, {
      playerId: 'qp_p2',
      playerName: 'Bob',
    });
    assert.ok(q2Again.ok && q2Again.status === 'matched');
    const [st1, st2] = await Promise.all([start1P, start2P]);
    assert.equal(st1.roomId, st2.roomId);

    await emitWithAck<SimpleAck>(s1, SOCKET_EVENTS.ROOM_LEAVE, {
      roomId: st1.roomId,
      playerId: 'qp_p1',
    });
  });
});
