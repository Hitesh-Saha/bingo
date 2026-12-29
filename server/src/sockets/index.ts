import http from 'node:http';
import { Server } from 'socket.io';
import { SOCKET_EVENTS } from '@bingo/contracts';
import { env } from '../config/env';
import { MatchService } from '../services/match.service';
import { MatchmakingService } from '../services/matchmaking.service';
import { PresenceService } from '../services/presence.service';
import { RoomService } from '../services/room.service';
import { emitMoveOutcome, registerRoomSocketHandlers } from './room.socket';

export function createSocketServer(
  httpServer: http.Server,
  roomService: RoomService,
  options?: {
    presenceService?: PresenceService;
    matchService?: MatchService;
  }
): Server {
  const io = new Server(httpServer, {
    cors: {
      origin: env.allowedOrigins,
      methods: ['GET', 'POST'],
    },
  });

  const matchmakingService = new MatchmakingService();
  const presenceService = options?.presenceService ?? new PresenceService();

  // Wire shot-clock timeout auto-picks and bot moves back through Socket.IO
  roomService.setAutoMoveHandler((outcome) => {
    emitMoveOutcome(io, outcome);
  });

  // Wire delayed Quick Play match starts back through Socket.IO
  roomService.setMatchStartHandler((outcome) => {
    io.to(outcome.roomId).emit(SOCKET_EVENTS.ROOM_UPDATED, outcome.room);
    for (const item of outcome.initialStates) {
      if (item.socketId) {
        io.to(item.socketId).emit(SOCKET_EVENTS.GAME_STARTED, item.state);
      }
    }
  });

  io.on('connection', (socket) => {
    registerRoomSocketHandlers(
      io,
      socket,
      roomService,
      matchmakingService,
      presenceService,
      options?.matchService
    );
  });

  return io;
}
