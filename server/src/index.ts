import http from 'node:http';
import { Server } from 'socket.io';
import { SOCKET_EVENTS } from '@bingo/contracts';
import { createApp } from './app';
import { SERVER_CONSTANTS, env } from './config/env';
import { createMatchRepository } from './repositories';
import { MatchService } from './services/match.service';
import { PresenceService } from './services/presence.service';
import { RoomService } from './services/room.service';
import { createSocketServer } from './sockets';
import { logger } from './utils/logger';

const matchRepository = createMatchRepository();
const matchService = new MatchService(matchRepository);
const roomService = new RoomService(matchService);
const presenceService = new PresenceService();

let ioRef: Server | null = null;
const socialNotifier = {
  onFriendRequestReceived: (toPlayerId: string, payload: unknown) => {
    if (!ioRef) return;
    for (const sid of presenceService.getSocketIds(toPlayerId)) {
      ioRef.to(sid).emit(SOCKET_EVENTS.FRIEND_REQUEST_RECEIVED, payload);
    }
  },
  onFriendRequestUpdated: (toPlayerId: string, payload: unknown) => {
    if (!ioRef) return;
    for (const sid of presenceService.getSocketIds(toPlayerId)) {
      ioRef.to(sid).emit(SOCKET_EVENTS.FRIEND_REQUEST_UPDATED, payload);
    }
  },
};

const app = createApp(matchService, roomService, presenceService, socialNotifier);
const httpServer = http.createServer(app);
ioRef = createSocketServer(httpServer, roomService, { presenceService, matchService });

const cleanupInterval = setInterval(() => {
  roomService.cleanupStaleRooms();
}, SERVER_CONSTANTS.ROOM_CLEANUP_INTERVAL_MS);
cleanupInterval.unref();

httpServer.listen(env.PORT, '0.0.0.0', () => {
  logger.info(
    'server',
    `BINGO server listening on http://0.0.0.0:${env.PORT} (storage: ${matchService.storageMode})`
  );
});

const shutdown = async () => {
  logger.info('server', 'Shutting down gracefully...');
  clearInterval(cleanupInterval);
  roomService.disposeAllTimers();
  await matchService.close();
  httpServer.close(() => process.exit(0));
};

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
