import assert from 'node:assert/strict';
import { io as createClient, Socket } from 'socket.io-client';
import {
  DraftBoardAck,
  GameEmoteBroadcast,
  GameFinishedPayload,
  GamePersonalState,
  QueueJoinAck,
  QueueMatchedPayload,
  RoomCreateAck,
  RoomJoinAck,
  SOCKET_EVENTS,
  SimpleAck,
} from '@bingo/contracts';

const SERVER_URL = process.env.SERVER_URL ?? 'http://127.0.0.1:4000';

function waitForEvent<T>(socket: Socket, event: string, timeoutMs = 5000): Promise<T> {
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
    socket.timeout(5000).emit(event, payload, (err: Error | null, res: T) => {
      if (err) reject(err);
      else resolve(res);
    });
  });
}

async function main() {
  const s1 = createClient(SERVER_URL, { transports: ['websocket'] });
  const s2 = createClient(SERVER_URL, { transports: ['websocket'] });

  await Promise.all([
    waitForEvent(s1, 'connect'),
    waitForEvent(s2, 'connect'),
  ]);

  const p1 = { playerId: 'test-player-1', playerName: 'Alice' };
  const p2 = { playerId: 'test-player-2', playerName: 'Bob' };

  // 1. Create room
  const createRes = await emitWithAck<RoomCreateAck>(s1, SOCKET_EVENTS.ROOM_CREATE, p1);
  assert.ok(createRes.ok, 'Room creation failed');
  const roomId = createRes.roomId;
  console.log(`[e2e] Room created: ${roomId}`);

  // 2. Join room
  const joinRes = await emitWithAck<RoomJoinAck>(s2, SOCKET_EVENTS.ROOM_JOIN, {
    ...p2,
    roomId,
  });
  assert.ok(joinRes.ok, 'Room join failed');
  assert.equal(joinRes.room.status, 'ready');
  assert.ok(createRes.draftBoard.length === 5, 'Creator should receive initial draft board');
  assert.ok(joinRes.draftBoard && joinRes.draftBoard.length === 5, 'Guest should receive draft board');

  // 2b. Test lobby Timer setting, reshuffle, cell swap, and board lock-in
  const timerAck = await emitWithAck<SimpleAck>(s1, SOCKET_EVENTS.ROOM_SET_TURN_TIMER, {
    roomId,
    playerId: p1.playerId,
    turnDurationSeconds: 15,
  });
  assert.ok(timerAck.ok, 'Setting turn timer failed');

  const reshuffleAck = await emitWithAck<DraftBoardAck>(s1, SOCKET_EVENTS.ROOM_RESHUFFLE_BOARD, {
    roomId,
    playerId: p1.playerId,
  });
  assert.ok(reshuffleAck.ok, 'Reshuffle failed');

  const swapAck = await emitWithAck<DraftBoardAck>(s1, SOCKET_EVENTS.ROOM_SWAP_CELLS, {
    roomId,
    playerId: p1.playerId,
    from: { row: 0, col: 0 },
    to: { row: 4, col: 4 },
  });
  assert.ok(swapAck.ok, 'Swap cells failed');
  assert.equal(swapAck.draftBoard[0][0], reshuffleAck.draftBoard[4][4]);
  assert.equal(swapAck.draftBoard[4][4], reshuffleAck.draftBoard[0][0]);

  const readyAck = await emitWithAck<SimpleAck>(s1, SOCKET_EVENTS.ROOM_SET_READY, {
    roomId,
    playerId: p1.playerId,
    ready: true,
  });
  assert.ok(readyAck.ok, 'Set ready failed');

  // 3. Start game & verify personalized private payloads + custom draft board used
  const p1StartPromise = waitForEvent<GamePersonalState>(s1, SOCKET_EVENTS.GAME_STARTED);
  const p2StartPromise = waitForEvent<GamePersonalState>(s2, SOCKET_EVENTS.GAME_STARTED);
  const startAck = await emitWithAck<SimpleAck>(s1, SOCKET_EVENTS.ROOM_START, {
    roomId,
    playerId: p1.playerId,
  });
  assert.ok(startAck.ok, 'Game start failed');

  let s1State = await p1StartPromise;
  let s2State = await p2StartPromise;

  assert.equal(s1State.turnDurationSeconds, 15, 'Turn duration should reflect lobby choice');
  assert.ok(s1State.turnDeadlineAt, 'Turn deadline must be present');
  assert.deepEqual(s1State.myBoard, swapAck.draftBoard, 'Match must use player customized draft board');

  // 3b. Verify real-time emote broadcast to both players
  const p1Emote = waitForEvent<GameEmoteBroadcast>(s1, SOCKET_EVENTS.GAME_EMOTE);
  const p2Emote = waitForEvent<GameEmoteBroadcast>(s2, SOCKET_EVENTS.GAME_EMOTE);
  const emoteAck = await emitWithAck<SimpleAck>(s1, SOCKET_EVENTS.GAME_SEND_EMOTE, {
    roomId,
    playerId: p1.playerId,
    emoteId: 'fire',
  });
  assert.ok(emoteAck.ok, 'Send emote failed');
  const [em1, em2] = await Promise.all([p1Emote, p2Emote]);
  assert.equal(em1.emoji, '🔥');
  assert.equal(em2.senderId, p1.playerId);
  console.log('[e2e] Verified draft board swap, 15s timer, and live emote broadcast');

  // Verify privacy invariant: no opponent board/progress keys leaked
  assert.equal('opponentBoard' in s1State, false);
  assert.equal('opponentBingoCount' in s1State, false);
  assert.equal('opponentBoard' in s2State, false);
  assert.notDeepEqual(s1State.myBoard, s2State.myBoard, 'Boards should be independently shuffled');

  // 4. Play until a winner is declared
  let finishedPayload: GameFinishedPayload | null = null;
  s1.once(SOCKET_EVENTS.GAME_FINISHED, (payload: GameFinishedPayload) => {
    finishedPayload = payload;
  });

  const called = new Set<number>();
  let moves = 0;

  while (!finishedPayload && moves < 25) {
    const currentTurnId = s1State.currentTurnPlayerId;
    const activeSocket = currentTurnId === p1.playerId ? s1 : s2;
    const activeState = currentTurnId === p1.playerId ? s1State : s2State;

    // Pick next uncalled number from active player's board
    const nextNum = activeState.myBoard.flat().find((n) => !called.has(n));
    assert.ok(nextNum !== undefined, 'Expected an uncalled number');

    // Also test out-of-turn rejection once
    if (moves === 0) {
      const wrongSocket = currentTurnId === p1.playerId ? s2 : s1;
      const wrongPlayerId = currentTurnId === p1.playerId ? p2.playerId : p1.playerId;
      const badAck = await emitWithAck<SimpleAck>(wrongSocket, SOCKET_EVENTS.GAME_SELECT_NUMBER, {
        roomId,
        playerId: wrongPlayerId,
        number: nextNum,
      });
      assert.equal(badAck.ok, false, 'Out-of-turn move must be rejected');
    }

    const p1Next = Promise.race([
      waitForEvent<GamePersonalState>(s1, SOCKET_EVENTS.GAME_UPDATED),
      waitForEvent<GameFinishedPayload>(s1, SOCKET_EVENTS.GAME_FINISHED),
    ]);
    const p2Next = Promise.race([
      waitForEvent<GamePersonalState>(s2, SOCKET_EVENTS.GAME_UPDATED),
      waitForEvent<GameFinishedPayload>(s2, SOCKET_EVENTS.GAME_FINISHED),
    ]);

    const moveAck = await emitWithAck<SimpleAck>(activeSocket, SOCKET_EVENTS.GAME_SELECT_NUMBER, {
      roomId,
      playerId: currentTurnId,
      number: nextNum,
    });
    assert.ok(moveAck.ok, 'Valid move rejected');
    called.add(nextNum);
    moves++;

    const [r1, r2] = await Promise.all([p1Next, p2Next]);
    if ('winnerId' in r1) {
      finishedPayload = r1;
      break;
    } else {
      s1State = r1 as GamePersonalState;
      s2State = r2 as GamePersonalState;
      assert.equal('opponentBingoCount' in s1State, false);
      assert.equal('opponentBoard' in s2State, false);
    }
  }

  assert.ok(finishedPayload, 'Expected match to finish with a winner');
  assert.equal(finishedPayload.revealedBoards.length, 2, 'Both final boards must be revealed');
  assert.ok(
    finishedPayload.revealedBoards.some((b) => b.bingoCount === 5),
    'Winner must have 5 BINGO letters crossed'
  );
  console.log(
    `[e2e] Winner: ${finishedPayload.winnerName} in ${finishedPayload.totalMoves} moves (${finishedPayload.durationSeconds}s)`
  );

  // 5. Verify ts-rest /api/history and /api/stats
  const historyRes = await fetch(`${SERVER_URL}/api/history?limit=10`);
  assert.equal(historyRes.status, 200);
  const historyData = (await historyRes.json()) as { matches: Array<{ id: string; winnerId: string }> };
  assert.ok(
    historyData.matches.some((m) => m.id === finishedPayload!.matchId),
    'Completed match must appear in /api/history'
  );

  const statsRes = await fetch(`${SERVER_URL}/api/stats/${finishedPayload.winnerId}`);
  assert.equal(statsRes.status, 200);
  const statsData = (await statsRes.json()) as {
    stats: { wins: number; bestStreak: number; achievements: string[] };
  };
  assert.ok(statsData.stats.wins >= 1, 'Winner stats should record at least 1 win');
  assert.ok(statsData.stats.bestStreak >= 1, 'Winner stats should track streak');
  assert.ok(
    statsData.stats.achievements.includes('first_win'),
    'Winner should unlock first_win badge'
  );

  const lbRes = await fetch(`${SERVER_URL}/api/leaderboard?sortBy=wins&limit=10`);
  assert.equal(lbRes.status, 200);
  const lbData = (await lbRes.json()) as { entries: Array<{ playerId: string; wins: number }> };
  assert.ok(
    lbData.entries.some((e) => e.playerId === finishedPayload!.winnerId),
    'Winner must appear on /api/leaderboard'
  );

  // 6. Verify leaving mid-match awards a forfeit win to the opponent (and NOT sent to leaver)
  const fCreate = await emitWithAck<RoomCreateAck>(s1, SOCKET_EVENTS.ROOM_CREATE, p1);
  assert.ok(fCreate.ok, 'Forfeit room creation failed');
  const fRoomId = fCreate.roomId;

  const fJoin = await emitWithAck<RoomJoinAck>(s2, SOCKET_EVENTS.ROOM_JOIN, {
    ...p2,
    roomId: fRoomId,
  });
  assert.ok(fJoin.ok, 'Forfeit room join failed');

  const p1ForfeitStart = waitForEvent<GamePersonalState>(s1, SOCKET_EVENTS.GAME_STARTED);
  const p2ForfeitStart = waitForEvent<GamePersonalState>(s2, SOCKET_EVENTS.GAME_STARTED);
  const fStartAck = await emitWithAck<SimpleAck>(s1, SOCKET_EVENTS.ROOM_START, {
    roomId: fRoomId,
    playerId: p1.playerId,
  });
  assert.ok(fStartAck.ok, 'Forfeit room start failed');
  await Promise.all([p1ForfeitStart, p2ForfeitStart]);

  let leaverReceivedFinished = false;
  const onLeaverFinished = () => {
    leaverReceivedFinished = true;
  };
  s1.once(SOCKET_EVENTS.GAME_FINISHED, onLeaverFinished);
  const opponentWinPromise = waitForEvent<GameFinishedPayload>(s2, SOCKET_EVENTS.GAME_FINISHED);

  const leaveAck = await emitWithAck<SimpleAck>(s1, SOCKET_EVENTS.ROOM_LEAVE, {
    roomId: fRoomId,
    playerId: p1.playerId,
  });
  assert.ok(leaveAck.ok, 'Leave ack failed');

  const forfeitResult = await opponentWinPromise;
  assert.equal(forfeitResult.resultType, 'forfeit');
  assert.equal(forfeitResult.winnerId, p2.playerId);
  assert.equal(forfeitResult.revealedBoards.length, 2);
  await new Promise((r) => setTimeout(r, 150));
  s1.off(SOCKET_EVENTS.GAME_FINISHED, onLeaverFinished);
  assert.equal(leaverReceivedFinished, false, 'Leaver should not receive game:finished');

  const historyRes2 = await fetch(`${SERVER_URL}/api/history?limit=10`);
  assert.equal(historyRes2.status, 200);
  const historyData2 = (await historyRes2.json()) as {
    matches: Array<{ id: string; resultType: string; winnerId: string }>;
  };
  assert.ok(
    historyData2.matches.some(
      (m) => m.id === forfeitResult.matchId && m.resultType === 'forfeit' && m.winnerId === p2.playerId
    ),
    'Forfeit match must be persisted in /api/history'
  );
  console.log(`[e2e] Forfeit win verified: ${forfeitResult.winnerName} won by forfeit`);

  // 7. Verify Quick Play Matchmaking pairs two waiting players with a countdown before start
  const qJoin1 = await emitWithAck<QueueJoinAck>(s1, SOCKET_EVENTS.QUEUE_JOIN, p1);
  assert.ok(qJoin1.ok && qJoin1.status === 'searching', 'First player should wait in queue');

  const p1Matched = waitForEvent<QueueMatchedPayload>(s1, SOCKET_EVENTS.QUEUE_MATCHED);
  const p2Matched = waitForEvent<QueueMatchedPayload>(s2, SOCKET_EVENTS.QUEUE_MATCHED);
  const p1QuickStart = waitForEvent<GamePersonalState>(s1, SOCKET_EVENTS.GAME_STARTED, 10000);
  const p2QuickStart = waitForEvent<GamePersonalState>(s2, SOCKET_EVENTS.GAME_STARTED, 10000);

  const qJoin2 = await emitWithAck<QueueJoinAck>(s2, SOCKET_EVENTS.QUEUE_JOIN, p2);
  assert.ok(qJoin2.ok && qJoin2.status === 'matched', 'Second player should match immediately');

  const matchedAt = Date.now();
  const [m1, m2] = await Promise.all([p1Matched, p2Matched]);
  assert.equal(m1.roomId, m2.roomId);
  assert.equal(m1.countdownSeconds, 5);
  assert.ok(m1.startsAt && m2.startsAt, 'Expected startsAt timestamp on queue:matched');

  const [qs1, qs2] = await Promise.all([p1QuickStart, p2QuickStart]);
  const elapsedMs = Date.now() - matchedAt;
  assert.equal(qs1.roomId, qs2.roomId);
  assert.ok(elapsedMs >= 4500, `Expected Quick Play countdown before start, got ${elapsedMs}ms`);
  console.log(`[e2e] Quick Play matched & countdown verified: room ${m1.roomId} (${elapsedMs}ms)`);

  // Clean up quick play room
  await emitWithAck<SimpleAck>(s1, SOCKET_EVENTS.ROOM_LEAVE, {
    roomId: m1.roomId,
    playerId: p1.playerId,
  });

  // 8. Verify Solo vs. AI Bot (hard) starts immediately and bot plays autonomously
  const botStartPromise = waitForEvent<GamePersonalState>(s1, SOCKET_EVENTS.GAME_STARTED);
  const botCreateRes = await emitWithAck<RoomCreateAck>(s1, SOCKET_EVENTS.BOT_CREATE, {
    ...p1,
    difficulty: 'hard',
    turnDurationSeconds: 15,
  });
  assert.ok(botCreateRes.ok, 'Bot match creation failed');
  const botGame = await botStartPromise;
  const botPlayer = botGame.players.find((p) => p.isBot);
  assert.ok(botPlayer && botPlayer.name === 'Master Bot', 'Expected Master Bot opponent');

  const botMovePromise = waitForEvent<GamePersonalState>(s1, SOCKET_EVENTS.GAME_UPDATED, 5000);
  if (botGame.currentTurnPlayerId === p1.playerId) {
    // Human goes first -> pick a number and wait for Master Bot's autonomous reply
    const firstPick = botGame.myBoard[0][0];
    const ack = await emitWithAck<SimpleAck>(s1, SOCKET_EVENTS.GAME_SELECT_NUMBER, {
      roomId: botGame.roomId,
      playerId: p1.playerId,
      number: firstPick,
    });
    assert.ok(ack.ok, 'Human move vs bot failed');
    await botMovePromise; // confirms human move processed
    const afterBot = await waitForEvent<GamePersonalState>(s1, SOCKET_EVENTS.GAME_UPDATED, 5000);
    assert.equal(afterBot.lastCalledByPlayerId, botPlayer.id, 'Master Bot should reply automatically');
  } else {
    const afterBot = await botMovePromise;
    assert.equal(afterBot.lastCalledByPlayerId, botPlayer.id, 'Master Bot should open automatically');
  }
  await emitWithAck<SimpleAck>(s1, SOCKET_EVENTS.ROOM_LEAVE, {
    roomId: botGame.roomId,
    playerId: p1.playerId,
  });
  console.log('[e2e] Solo vs. AI Bot (hard) autonomous move verified');

  s1.disconnect();
  s2.disconnect();
  console.log('[e2e] ALL ASSERTIONS PASSED');
}

main().catch((err) => {
  console.error('[e2e] FAILED:', err);
  process.exit(1);
});
