import { Express } from 'express';
import { createExpressEndpoints } from '@ts-rest/express';
import { bingoContract } from '@bingo/contracts';
import { SocialSocketNotifier, createBingoController } from '../controllers/bingo.controller';
import { MatchService } from '../services/match.service';
import { PresenceService } from '../services/presence.service';
import { RoomService } from '../services/room.service';

export function registerBingoRoutes(
  app: Express,
  matchService: MatchService,
  roomService: RoomService,
  presenceService: PresenceService = new PresenceService(),
  socialNotifier?: SocialSocketNotifier
): void {
  const controller = createBingoController(
    matchService,
    roomService,
    presenceService,
    socialNotifier
  );
  createExpressEndpoints(bingoContract, controller, app, {
    logInitialization: false,
    responseValidation: true,
  });
}
