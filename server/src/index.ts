import http from 'node:http';
import { createApp } from './app';
import { SERVER_CONSTANTS, env } from './config/env';
import { createMatchRepository } from './repositories';
import { MatchService } from './services/match.service';
import { RoomService } from './services/room.service';
import { createSocketServer } from './sockets';
import { logger } from './utils/logger';

const matchRepository = createMatchRepository();
const matchService = new MatchService(matchRepository);
const roomService = new RoomService(matchService);

const app = createApp(matchService, roomService);
const httpServer = http.createServer(app);
createSocketServer(httpServer, roomService);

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
