import { Express } from 'express';
import { createExpressEndpoints } from '@ts-rest/express';
import { bingoContract } from '@bingo/contracts';
import { createBingoController } from '../controllers/bingo.controller';
import { MatchService } from '../services/match.service';
import { RoomService } from '../services/room.service';

export function registerBingoRoutes(
  app: Express,
  matchService: MatchService,
  roomService: RoomService
): void {
  const controller = createBingoController(matchService, roomService);
  createExpressEndpoints(bingoContract, controller, app, {
    logInitialization: false,
    responseValidation: true,
  });
}
