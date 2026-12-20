import { initServer } from '@ts-rest/express';
import { bingoContract } from '@bingo/contracts';
import { MatchService } from '../services/match.service';
import { RoomService } from '../services/room.service';
import { logger } from '../utils/logger';

const s = initServer();

export function createBingoController(matchService: MatchService, roomService: RoomService) {
  return s.router(bingoContract, {
    health: async () => ({
      status: 200,
      body: {
        status: 'ok' as const,
        storage: matchService.storageMode,
        uptimeSeconds: Math.floor(process.uptime()),
        activeRooms: roomService.activeRoomCount,
      },
    }),

    getHistory: async ({ query }) => {
      try {
        const matches = await matchService.getHistory({
          playerId: query.playerId,
          limit: query.limit,
        });
        return {
          status: 200,
          body: {
            matches,
            storage: matchService.storageMode,
          },
        };
      } catch (err) {
        logger.error('controller', 'getHistory failed', err);
        return {
          status: 500,
          body: {
            error: err instanceof Error ? err.message : 'Failed to load match history',
          },
        };
      }
    },

    getMatchById: async ({ params }) => {
      try {
        const match = await matchService.getMatchById(params.id);
        if (!match) {
          return {
            status: 404,
            body: { error: 'Match not found', code: 'NOT_FOUND' },
          };
        }
        return {
          status: 200,
          body: { match },
        };
      } catch (err) {
        logger.error('controller', 'getMatchById failed', err);
        return {
          status: 500,
          body: {
            error: err instanceof Error ? err.message : 'Failed to fetch match',
          },
        };
      }
    },

    getPlayerStats: async ({ params }) => {
      try {
        const stats = await matchService.getPlayerStats(params.playerId);
        return {
          status: 200,
          body: { stats },
        };
      } catch (err) {
        logger.error('controller', 'getPlayerStats failed', err);
        return {
          status: 500,
          body: {
            error: err instanceof Error ? err.message : 'Failed to compute player stats',
          },
        };
      }
    },

    getLeaderboard: async ({ query }) => {
      try {
        const entries = await matchService.getLeaderboard({
          sortBy: query.sortBy,
          limit: query.limit,
          includeBots: Boolean(query.includeBots),
        });
        return {
          status: 200,
          body: {
            entries,
            sortBy: query.sortBy,
            storage: matchService.storageMode,
          },
        };
      } catch (err) {
        logger.error('controller', 'getLeaderboard failed', err);
        return {
          status: 500,
          body: {
            error: err instanceof Error ? err.message : 'Failed to load leaderboard',
          },
        };
      }
    },
  });
}
