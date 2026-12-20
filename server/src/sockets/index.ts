import http from 'node:http';
import { Server } from 'socket.io';
import { env } from '../config/env';
import { MatchmakingService } from '../services/matchmaking.service';
import { RoomService } from '../services/room.service';
import { emitMoveOutcome, registerRoomSocketHandlers } from './room.socket';

export function createSocketServer(httpServer: http.Server, roomService: RoomService): Server {
  const io = new Server(httpServer, {
    cors: {
      origin: env.allowedOrigins,
      methods: ['GET', 'POST'],
    },
  });

  const matchmakingService = new MatchmakingService();

  // Wire shot-clock timeout auto-picks and bot moves back through Socket.IO
  roomService.setAutoMoveHandler((outcome) => {
    emitMoveOutcome(io, outcome);
  });

  io.on('connection', (socket) => {
    registerRoomSocketHandlers(io, socket, roomService, matchmakingService);
  });

  return io;
}
