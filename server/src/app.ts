import cors from 'cors';
import express, { Express } from 'express';
import { env } from './config/env';
import { errorHandler, notFoundHandler } from './middleware/error-handler';
import { registerBingoRoutes } from './routes/bingo.routes';
import { MatchService } from './services/match.service';
import { RoomService } from './services/room.service';

export function createApp(matchService: MatchService, roomService: RoomService): Express {
  const app = express();

  app.use(cors({ origin: env.allowedOrigins }));
  app.use(express.json());

  registerBingoRoutes(app, matchService, roomService);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
