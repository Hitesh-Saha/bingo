import { Server, Socket } from 'socket.io';
import {
  BotCreatePayloadSchema,
  DEFAULT_ELO_RATING,
  DraftBoardAck,
  GameSelectNumberPayloadSchema,
  GameSendEmotePayloadSchema,
  InviteDeclinePayloadSchema,
  InviteSendPayloadSchema,
  PresenceRegisterPayloadSchema,
  QueueJoinAck,
  QueueJoinPayloadSchema,
  QueueLeavePayloadSchema,
  RoomCreateAck,
  RoomCreatePayloadSchema,
  RoomJoinAck,
  RoomJoinPayloadSchema,
  RoomPlayerActionSchema,
  RoomSendChatPayloadSchema,
  RoomSetReadyPayloadSchema,
  RoomSetTurnTimerPayloadSchema,
  RoomSwapCellsPayloadSchema,
  SOCKET_EVENTS,
  SimpleAck,
} from '@bingo/contracts';
import { MatchService } from '../services/match.service';
import { MatchmakingService } from '../services/matchmaking.service';
import { PresenceService } from '../services/presence.service';
import { sendExpoPushNotification } from '../services/push.service';
import { MoveOutcome, PendingOpponentRef, RoomService } from '../services/room.service';

function handleCancelledQuickPlay(
  io: Server,
  matchmakingService: MatchmakingService,
  roomId: string,
  opponent: PendingOpponentRef | null | undefined
): void {
  if (!opponent) return;
  const opponentSocket = io.sockets.sockets.get(opponent.socketId);
  if (!opponentSocket) return;

  opponentSocket.leave(roomId);
  const requeuedOpponent = matchmakingService.enqueue({
    socketId: opponent.socketId,
    playerId: opponent.playerId,
    playerName: opponent.playerName,
    avatarColor: opponent.avatarColor,
    avatarIcon: opponent.avatarIcon,
  });

  // Normally they simply return to searching; if someone else is already waiting, notify them cleanly
  if (requeuedOpponent) {
    io.to(opponent.socketId).emit(SOCKET_EVENTS.QUEUE_MATCH_CANCELLED, {
      roomId,
      reason: 'Opponent left before the match started.',
      requeued: false,
    });
    matchmakingService.enqueue({
      socketId: requeuedOpponent.socketId,
      playerId: requeuedOpponent.playerId,
      playerName: requeuedOpponent.playerName,
      avatarColor: requeuedOpponent.avatarColor,
      avatarIcon: requeuedOpponent.avatarIcon,
    });
    return;
  }

  io.to(opponent.socketId).emit(SOCKET_EVENTS.QUEUE_MATCH_CANCELLED, {
    roomId,
    reason: 'Opponent left before the match started.',
    requeued: true,
  });
}

export function emitMoveOutcome(io: Server, outcome: MoveOutcome): void {
  if (!outcome.ok) return;

  if (outcome.type === 'finished') {
    io.to(outcome.roomId).emit(SOCKET_EVENTS.GAME_FINISHED, outcome.payload);
    return;
  }

  // Personalized update per socket so opponent progress stays completely hidden
  for (const update of outcome.updates) {
    if (update.socketId) {
      io.to(update.socketId).emit(SOCKET_EVENTS.GAME_UPDATED, update.state);
    }
  }
}

export function registerRoomSocketHandlers(
  io: Server,
  socket: Socket,
  roomService: RoomService,
  matchmakingService: MatchmakingService,
  presenceService: PresenceService = new PresenceService(),
  matchService?: MatchService
): void {
  socket.on(SOCKET_EVENTS.PRESENCE_REGISTER, (rawPayload: unknown) => {
    const parsed = PresenceRegisterPayloadSchema.safeParse(rawPayload);
    if (!parsed.success) return;
    const { becameOnline } = presenceService.register(parsed.data.playerId, socket.id);
    if (becameOnline) {
      io.emit(SOCKET_EVENTS.PRESENCE_UPDATED, {
        playerId: parsed.data.playerId,
        online: true,
      });
    }
  });

  socket.on(
    SOCKET_EVENTS.INVITE_SEND,
    async (
      rawPayload: unknown,
      ack?: (res: RoomCreateAck) => void
    ) => {
      const parsed = InviteSendPayloadSchema.safeParse(rawPayload);
      if (!parsed.success) {
        ack?.({
          ok: false,
          error: {
            code: 'INVALID_PAYLOAD',
            message: parsed.error.issues[0]?.message ?? 'Invalid invite payload.',
          },
        });
        return;
      }

      const data = parsed.data;
      if (data.fromPlayerId === data.toPlayerId) {
        ack?.({
          ok: false,
          error: { code: 'SELF_INVITE', message: 'You cannot invite yourself.' },
        });
        return;
      }

      const created = roomService.createRoom({
        socketId: socket.id,
        playerId: data.fromPlayerId,
        playerName: data.fromPlayerName,
        avatarColor: data.fromAvatarColor,
        avatarIcon: data.fromAvatarIcon,
      });

      socket.join(created.roomId);
      ack?.({
        ok: true,
        roomId: created.roomId,
        room: created.room,
        draftBoard: created.draftBoard,
      });
      socket.emit(SOCKET_EVENTS.ROOM_UPDATED, created.room);
      socket.emit(SOCKET_EVENTS.ROOM_DRAFT_BOARD, created.draftBoard);

      const invitePayload = {
        roomId: created.roomId,
        fromPlayerId: data.fromPlayerId,
        fromPlayerName: data.fromPlayerName,
        fromAvatarColor: created.room.players[0].avatarColor,
        fromAvatarIcon: created.room.players[0].avatarIcon,
        kind: data.kind,
        sentAt: new Date().toISOString(),
      };

      const targetSocketIds = presenceService.getSocketIds(data.toPlayerId);
      for (const sid of targetSocketIds) {
        io.to(sid).emit(SOCKET_EVENTS.INVITE_RECEIVED, invitePayload);
      }

      // Send Expo push notification (always attempt if token exists so backgrounded phones alert!)
      if (matchService) {
        const token = await matchService.getPushToken(data.toPlayerId).catch(() => null);
        if (token) {
          void sendExpoPushNotification({
            to: token,
            title: data.kind === 'rematch' ? 'BINGO Rematch Challenge!' : 'BINGO Room Invite!',
            body:
              data.kind === 'rematch'
                ? `${data.fromPlayerName} challenged you to a rematch!`
                : `${data.fromPlayerName} invited you to join room ${created.roomId}.`,
            data: {
              type: 'game_invite',
              roomId: created.roomId,
              fromPlayerId: data.fromPlayerId,
              kind: data.kind,
            },
          });
        }
      }
    }
  );

  socket.on(SOCKET_EVENTS.INVITE_DECLINE, (rawPayload: unknown) => {
    const parsed = InviteDeclinePayloadSchema.safeParse(rawPayload);
    if (!parsed.success) return;
    const targetSocketIds = presenceService.getSocketIds(parsed.data.toPlayerId);
    for (const sid of targetSocketIds) {
      io.to(sid).emit(SOCKET_EVENTS.INVITE_DECLINED, {
        roomId: parsed.data.roomId,
        declinerName: parsed.data.declinerName ?? 'Your friend',
      });
    }
  });
  socket.on(
    SOCKET_EVENTS.ROOM_CREATE,
    (rawPayload: unknown, ack?: (res: RoomCreateAck) => void) => {
      const parsed = RoomCreatePayloadSchema.safeParse(rawPayload);
      if (!parsed.success) {
        const error = {
          code: 'INVALID_PAYLOAD',
          message: parsed.error.issues[0]?.message ?? 'Invalid room create payload',
        };
        ack?.({ ok: false, error });
        socket.emit(SOCKET_EVENTS.ERROR_EVENT, error);
        return;
      }

      const result = roomService.createRoom({
        socketId: socket.id,
        playerId: parsed.data.playerId,
        playerName: parsed.data.playerName,
        avatarColor: parsed.data.avatarColor,
        avatarIcon: parsed.data.avatarIcon,
        turnDurationSeconds: parsed.data.turnDurationSeconds,
      });

      socket.join(result.roomId);
      ack?.({
        ok: true,
        roomId: result.roomId,
        room: result.room,
        draftBoard: result.draftBoard,
      });
      socket.emit(SOCKET_EVENTS.ROOM_UPDATED, result.room);
      socket.emit(SOCKET_EVENTS.ROOM_DRAFT_BOARD, result.draftBoard);
    }
  );

  socket.on(
    SOCKET_EVENTS.ROOM_JOIN,
    (rawPayload: unknown, ack?: (res: RoomJoinAck) => void) => {
      const parsed = RoomJoinPayloadSchema.safeParse(rawPayload);
      if (!parsed.success) {
        const error = {
          code: 'INVALID_PAYLOAD',
          message: parsed.error.issues[0]?.message ?? 'Invalid room join payload',
        };
        ack?.({ ok: false, error });
        socket.emit(SOCKET_EVENTS.ERROR_EVENT, error);
        return;
      }

      const result = roomService.joinRoom({
        roomId: parsed.data.roomId,
        socketId: socket.id,
        playerId: parsed.data.playerId,
        playerName: parsed.data.playerName,
        avatarColor: parsed.data.avatarColor,
        avatarIcon: parsed.data.avatarIcon,
      });

      if (!result.ok) {
        ack?.({ ok: false, error: result.error });
        socket.emit(SOCKET_EVENTS.ERROR_EVENT, result.error);
        return;
      }

      socket.join(result.room.roomId);
      ack?.({
        ok: true,
        room: result.room,
        draftBoard: result.draftBoard,
        activeGame: result.activeGame,
        finishedGame: result.finishedGame,
      });

      io.to(result.room.roomId).emit(SOCKET_EVENTS.ROOM_UPDATED, result.room);
      if (result.draftBoard) {
        socket.emit(SOCKET_EVENTS.ROOM_DRAFT_BOARD, result.draftBoard);
      }
      socket.to(result.room.roomId).emit(SOCKET_EVENTS.PLAYER_CONNECTION_CHANGED, {
        roomId: result.room.roomId,
        playerId: parsed.data.playerId,
        connected: true,
        forfeitDeadlineAt: null,
      });
    }
  );

  socket.on(
    SOCKET_EVENTS.ROOM_RESHUFFLE_BOARD,
    (rawPayload: unknown, ack?: (res: DraftBoardAck) => void) => {
      const parsed = RoomPlayerActionSchema.safeParse(rawPayload);
      if (!parsed.success) {
        ack?.({ ok: false, error: { code: 'INVALID_PAYLOAD', message: 'Invalid reshuffle payload.' } });
        return;
      }

      const result = roomService.reshuffleDraftBoard(parsed.data);
      if (!result.ok) {
        ack?.({ ok: false, error: result.error });
        return;
      }

      ack?.({ ok: true, draftBoard: result.draftBoard });
      socket.emit(SOCKET_EVENTS.ROOM_DRAFT_BOARD, result.draftBoard);
      io.to(result.room.roomId).emit(SOCKET_EVENTS.ROOM_UPDATED, result.room);
    }
  );

  socket.on(
    SOCKET_EVENTS.ROOM_SWAP_CELLS,
    (rawPayload: unknown, ack?: (res: DraftBoardAck) => void) => {
      const parsed = RoomSwapCellsPayloadSchema.safeParse(rawPayload);
      if (!parsed.success) {
        ack?.({ ok: false, error: { code: 'INVALID_PAYLOAD', message: 'Invalid swap payload.' } });
        return;
      }

      const result = roomService.swapDraftBoardCells(parsed.data);
      if (!result.ok) {
        ack?.({ ok: false, error: result.error });
        return;
      }

      ack?.({ ok: true, draftBoard: result.draftBoard });
      socket.emit(SOCKET_EVENTS.ROOM_DRAFT_BOARD, result.draftBoard);
      io.to(result.room.roomId).emit(SOCKET_EVENTS.ROOM_UPDATED, result.room);
    }
  );

  socket.on(
    SOCKET_EVENTS.ROOM_SET_READY,
    (rawPayload: unknown, ack?: (res: SimpleAck) => void) => {
      const parsed = RoomSetReadyPayloadSchema.safeParse(rawPayload);
      if (!parsed.success) {
        ack?.({ ok: false, error: { code: 'INVALID_PAYLOAD', message: 'Invalid ready payload.' } });
        return;
      }

      const result = roomService.setBoardReady(parsed.data);
      if (!result.ok) {
        ack?.({ ok: false, error: result.error });
        return;
      }

      ack?.({ ok: true });
      io.to(result.room.roomId).emit(SOCKET_EVENTS.ROOM_UPDATED, result.room);
    }
  );

  socket.on(
    SOCKET_EVENTS.ROOM_SET_TURN_TIMER,
    (rawPayload: unknown, ack?: (res: SimpleAck) => void) => {
      const parsed = RoomSetTurnTimerPayloadSchema.safeParse(rawPayload);
      if (!parsed.success) {
        ack?.({ ok: false, error: { code: 'INVALID_PAYLOAD', message: 'Invalid turn timer payload.' } });
        return;
      }

      const result = roomService.setTurnDuration(parsed.data);
      if (!result.ok) {
        ack?.({ ok: false, error: result.error });
        return;
      }

      ack?.({ ok: true });
      io.to(result.room.roomId).emit(SOCKET_EVENTS.ROOM_UPDATED, result.room);
    }
  );

  socket.on(
    SOCKET_EVENTS.ROOM_START,
    (rawPayload: unknown, ack?: (res: SimpleAck) => void) => {
      const parsed = RoomPlayerActionSchema.safeParse(rawPayload);
      if (!parsed.success) {
        ack?.({ ok: false, error: { code: 'INVALID_PAYLOAD', message: 'Invalid start game payload.' } });
        return;
      }

      const result = roomService.startGame(parsed.data);
      if (!result.ok) {
        ack?.({ ok: false, error: result.error });
        socket.emit(SOCKET_EVENTS.ERROR_EVENT, result.error);
        return;
      }

      ack?.({ ok: true });
      io.to(result.room.roomId).emit(SOCKET_EVENTS.ROOM_UPDATED, result.room);
      for (const item of result.initialStates) {
        if (item.socketId) {
          io.to(item.socketId).emit(SOCKET_EVENTS.GAME_STARTED, item.state);
        }
      }
    }
  );

  socket.on(
    SOCKET_EVENTS.ROOM_REMATCH,
    (rawPayload: unknown, ack?: (res: SimpleAck) => void) => {
      const parsed = RoomPlayerActionSchema.safeParse(rawPayload);
      if (!parsed.success) {
        ack?.({ ok: false, error: { code: 'INVALID_PAYLOAD', message: 'Invalid rematch payload.' } });
        return;
      }

      const result = roomService.rematch(parsed.data);
      if (!result.ok) {
        ack?.({ ok: false, error: result.error });
        socket.emit(SOCKET_EVENTS.ERROR_EVENT, result.error);
        return;
      }

      ack?.({ ok: true });
      io.to(result.room.roomId).emit(SOCKET_EVENTS.ROOM_UPDATED, result.room);
      for (const item of result.initialStates) {
        if (item.socketId) {
          io.to(item.socketId).emit(SOCKET_EVENTS.GAME_STARTED, item.state);
        }
      }
    }
  );

  socket.on(
    SOCKET_EVENTS.GAME_SELECT_NUMBER,
    async (rawPayload: unknown, ack?: (res: SimpleAck) => void) => {
      const parsed = GameSelectNumberPayloadSchema.safeParse(rawPayload);
      if (!parsed.success) {
        ack?.({ ok: false, error: { code: 'INVALID_PAYLOAD', message: 'Invalid number selection.' } });
        return;
      }

      const outcome = await roomService.selectNumber(parsed.data);
      if (!outcome.ok) {
        ack?.({ ok: false, error: outcome.error });
        socket.emit(SOCKET_EVENTS.ERROR_EVENT, outcome.error);
        return;
      }

      ack?.({ ok: true });
      emitMoveOutcome(io, outcome);
    }
  );

  socket.on(
    SOCKET_EVENTS.GAME_SEND_EMOTE,
    (rawPayload: unknown, ack?: (res: SimpleAck) => void) => {
      const parsed = GameSendEmotePayloadSchema.safeParse(rawPayload);
      if (!parsed.success) {
        ack?.({ ok: false, error: { code: 'INVALID_PAYLOAD', message: 'Invalid emote.' } });
        return;
      }

      const result = roomService.sendEmote(parsed.data);
      if (!result.ok) {
        ack?.({ ok: false, error: result.error });
        return;
      }

      ack?.({ ok: true });
      io.to(result.emote.roomId).emit(SOCKET_EVENTS.GAME_EMOTE, result.emote);
    }
  );

  socket.on(
    SOCKET_EVENTS.ROOM_SEND_CHAT,
    (rawPayload: unknown, ack?: (res: SimpleAck) => void) => {
      const parsed = RoomSendChatPayloadSchema.safeParse(rawPayload);
      if (!parsed.success) {
        ack?.({ ok: false, error: { code: 'INVALID_PAYLOAD', message: 'Invalid quick chat message.' } });
        return;
      }

      const result = roomService.sendQuickChat(parsed.data);
      if (!result.ok) {
        ack?.({ ok: false, error: result.error });
        return;
      }

      ack?.({ ok: true });
      io.to(result.chat.roomId).emit(SOCKET_EVENTS.ROOM_CHAT, result.chat);
    }
  );

  socket.on(
    SOCKET_EVENTS.ROOM_LEAVE,
    async (rawPayload: unknown, ack?: (res: SimpleAck) => void) => {
      const parsed = RoomPlayerActionSchema.safeParse(rawPayload);
      if (!parsed.success) {
        ack?.({ ok: false, error: { code: 'INVALID_PAYLOAD', message: 'Invalid leave payload.' } });
        return;
      }

      const result = await roomService.leaveRoom({
        ...parsed.data,
        socketId: socket.id,
      });
      socket.leave(parsed.data.roomId.toUpperCase());
      ack?.({ ok: true });

      if (result.cancelledQuickPlayOpponent !== undefined) {
        handleCancelledQuickPlay(io, matchmakingService, result.roomId, result.cancelledQuickPlayOpponent);
        return;
      }

      if (result.room) {
        io.to(result.roomId).emit(SOCKET_EVENTS.ROOM_UPDATED, result.room);
      }

      if (result.forfeitFinished?.winnerSocketId) {
        io.to(result.forfeitFinished.winnerSocketId).emit(
          SOCKET_EVENTS.GAME_FINISHED,
          result.forfeitFinished.payload
        );
      }
    }
  );

  socket.on(
    SOCKET_EVENTS.BOT_CREATE,
    (rawPayload: unknown, ack?: (res: RoomCreateAck) => void) => {
      const parsed = BotCreatePayloadSchema.safeParse(rawPayload);
      if (!parsed.success) {
        const error = {
          code: 'INVALID_PAYLOAD',
          message: parsed.error.issues[0]?.message ?? 'Invalid bot game payload.',
        };
        ack?.({ ok: false, error });
        return;
      }

      matchmakingService.removeBySocketId(socket.id);
      const result = roomService.createBotMatch({
        socketId: socket.id,
        playerId: parsed.data.playerId,
        playerName: parsed.data.playerName,
        avatarColor: parsed.data.avatarColor,
        avatarIcon: parsed.data.avatarIcon,
        difficulty: parsed.data.difficulty,
        turnDurationSeconds: parsed.data.turnDurationSeconds,
      });

      socket.join(result.roomId);
      ack?.({
        ok: true,
        roomId: result.roomId,
        room: result.room,
        draftBoard: result.initialState.myBoard,
      });
      socket.emit(SOCKET_EVENTS.ROOM_UPDATED, result.room);
      socket.emit(SOCKET_EVENTS.GAME_STARTED, result.initialState);
    }
  );

  socket.on(
    SOCKET_EVENTS.QUEUE_JOIN,
    async (rawPayload: unknown, ack?: (res: QueueJoinAck) => void) => {
      const parsed = QueueJoinPayloadSchema.safeParse(rawPayload);
      if (!parsed.success) {
        const error = {
          code: 'INVALID_PAYLOAD',
          message: parsed.error.issues[0]?.message ?? 'Invalid matchmaking payload.',
        };
        ack?.({ ok: false, error });
        return;
      }

      const rating = matchService
        ? await matchService
            .getPlayerRating(parsed.data.playerId)
            .catch(() => ({ eloRating: DEFAULT_ELO_RATING }))
        : { eloRating: DEFAULT_ELO_RATING };

      const opponent = matchmakingService.enqueue({
        socketId: socket.id,
        playerId: parsed.data.playerId,
        playerName: parsed.data.playerName,
        avatarColor: parsed.data.avatarColor,
        avatarIcon: parsed.data.avatarIcon,
        eloRating: rating.eloRating,
      });

      if (!opponent) {
        ack?.({ ok: true, status: 'searching' });
        return;
      }

      const opponentSocket = io.sockets.sockets.get(opponent.socketId);
      if (!opponentSocket) {
        // Opponent disconnected silently — re-enqueue this player
        matchmakingService.enqueue({
          socketId: socket.id,
          playerId: parsed.data.playerId,
          playerName: parsed.data.playerName,
          avatarColor: parsed.data.avatarColor,
          avatarIcon: parsed.data.avatarIcon,
        });
        ack?.({ ok: true, status: 'searching' });
        return;
      }

      const matched = roomService.createMatchedRoom(
        {
          socketId: opponent.socketId,
          playerId: opponent.playerId,
          playerName: opponent.playerName,
          avatarColor: opponent.avatarColor,
          avatarIcon: opponent.avatarIcon,
        },
        {
          socketId: socket.id,
          playerId: parsed.data.playerId,
          playerName: parsed.data.playerName,
          avatarColor: parsed.data.avatarColor,
          avatarIcon: parsed.data.avatarIcon,
        }
      );

      opponentSocket.join(matched.roomId);
      socket.join(matched.roomId);

      ack?.({ ok: true, status: 'matched', roomId: matched.roomId });

      const [pA, pB] = matched.room.players;
      io.to(opponent.socketId).emit(SOCKET_EVENTS.QUEUE_MATCHED, {
        roomId: matched.roomId,
        opponentName: pB.name,
        opponentColor: pB.avatarColor,
        opponentIcon: pB.avatarIcon,
        startsAt: matched.startsAt,
        countdownSeconds: matched.countdownSeconds,
      });
      io.to(socket.id).emit(SOCKET_EVENTS.QUEUE_MATCHED, {
        roomId: matched.roomId,
        opponentName: pA.name,
        opponentColor: pA.avatarColor,
        opponentIcon: pA.avatarIcon,
        startsAt: matched.startsAt,
        countdownSeconds: matched.countdownSeconds,
      });

      io.to(matched.roomId).emit(SOCKET_EVENTS.ROOM_UPDATED, matched.room);
    }
  );

  socket.on(
    SOCKET_EVENTS.QUEUE_LEAVE,
    (rawPayload: unknown, ack?: (res: SimpleAck) => void) => {
      const parsed = QueueLeavePayloadSchema.safeParse(rawPayload);
      if (parsed.success) {
        matchmakingService.removeByPlayerId(parsed.data.playerId);
      } else {
        matchmakingService.removeBySocketId(socket.id);
      }
      ack?.({ ok: true });
    }
  );

  socket.on('disconnect', () => {
    const leftPresence = presenceService.unregister(socket.id);
    if (leftPresence?.wentOffline) {
      io.emit(SOCKET_EVENTS.PRESENCE_UPDATED, {
        playerId: leftPresence.playerId,
        online: false,
      });
    }

    matchmakingService.removeBySocketId(socket.id);
    const detached = roomService.detachSocket(socket.id);
    if (detached) {
      if (detached.cancelledQuickPlayOpponent !== undefined) {
        handleCancelledQuickPlay(
          io,
          matchmakingService,
          detached.roomId,
          detached.cancelledQuickPlayOpponent
        );
        return;
      }
      io.to(detached.roomId).emit(SOCKET_EVENTS.ROOM_UPDATED, detached.room);
      io.to(detached.roomId).emit(SOCKET_EVENTS.PLAYER_CONNECTION_CHANGED, {
        roomId: detached.roomId,
        playerId: detached.playerId,
        connected: false,
        forfeitDeadlineAt: detached.forfeitDeadlineAt,
      });
    }
  });
}
