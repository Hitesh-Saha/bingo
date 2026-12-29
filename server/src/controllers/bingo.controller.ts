import { initServer } from '@ts-rest/express';
import {
  FriendRequestReceivedPayload,
  FriendRequestUpdatedPayload,
  bingoContract,
  isValidPlayerTag,
} from '@bingo/contracts';
import { MatchService } from '../services/match.service';
import { PresenceService } from '../services/presence.service';
import { isValidExpoPushToken } from '../services/push.service';
import { RoomService } from '../services/room.service';
import { logger } from '../utils/logger';

const s = initServer();

export interface SocialSocketNotifier {
  onFriendRequestReceived?: (toPlayerId: string, payload: FriendRequestReceivedPayload) => void;
  onFriendRequestUpdated?: (toPlayerId: string, payload: FriendRequestUpdatedPayload) => void;
}

export function createBingoController(
  matchService: MatchService,
  roomService: RoomService,
  presenceService: PresenceService = new PresenceService(),
  socialNotifier?: SocialSocketNotifier
) {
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

    getRankedLeaderboard: async ({ query }) => {
      try {
        const entries = await matchService.getRankedLeaderboard({
          sortBy: query.sortBy,
          limit: query.limit,
          includeBots: Boolean(query.includeBots),
        });
        const onlineIds = new Set(presenceService.getOnlinePlayerIds());
        return {
          status: 200,
          body: {
            entries: entries.map((e) => ({ ...e, isOnline: onlineIds.has(e.playerId) })),
            sortBy: query.sortBy,
            storage: matchService.storageMode,
          },
        };
      } catch (err) {
        logger.error('controller', 'getRankedLeaderboard failed', err);
        return {
          status: 500,
          body: {
            error: err instanceof Error ? err.message : 'Failed to load ranked leaderboard',
          },
        };
      }
    },

    searchPlayerByTag: async ({ query }) => {
      if (!isValidPlayerTag(query.tag)) {
        return {
          status: 400,
          body: {
            error: 'Enter a valid hashtag ID (4-10 letters or numbers).',
            code: 'INVALID_TAG',
          },
        };
      }
      try {
        const onlineIds = new Set(presenceService.getOnlinePlayerIds());
        const player = await matchService.searchPlayerByTag(
          query.tag,
          query.viewerId,
          onlineIds
        );
        return {
          status: 200,
          body: {
            player,
            storage: matchService.storageMode,
          },
        };
      } catch (err) {
        logger.error('controller', 'searchPlayerByTag failed', err);
        return {
          status: 500,
          body: {
            error: err instanceof Error ? err.message : 'Failed to search player',
          },
        };
      }
    },

    getPlayerCard: async ({ params, query }) => {
      try {
        const onlineIds = new Set(presenceService.getOnlinePlayerIds());
        const card = await matchService.getPlayerCard(
          params.playerId,
          query.viewerId,
          onlineIds
        );
        if (!card) {
          return {
            status: 404,
            body: { error: 'Player not found', code: 'NOT_FOUND' },
          };
        }
        return {
          status: 200,
          body: {
            card,
            storage: matchService.storageMode,
          },
        };
      } catch (err) {
        logger.error('controller', 'getPlayerCard failed', err);
        return {
          status: 500,
          body: {
            error: err instanceof Error ? err.message : 'Failed to load player card',
          },
        };
      }
    },

    getPlayerProfile: async ({ params }) => {
      try {
        const profile = await matchService.getPlayerFullProfile(params.playerId);
        return {
          status: 200,
          body: {
            ...profile,
            storage: matchService.storageMode,
          },
        };
      } catch (err) {
        logger.error('controller', 'getPlayerProfile failed', err);
        return {
          status: 500,
          body: {
            error: err instanceof Error ? err.message : 'Failed to load player profile',
          },
        };
      }
    },

    getPlayerThemes: async ({ params }) => {
      try {
        const profile = await matchService.getPlayerThemeProfile(params.playerId);
        return {
          status: 200,
          body: {
            ...profile,
            storage: matchService.storageMode,
          },
        };
      } catch (err) {
        logger.error('controller', 'getPlayerThemes failed', err);
        return {
          status: 500,
          body: {
            error: err instanceof Error ? err.message : 'Failed to load board themes',
          },
        };
      }
    },

    selectPlayerTheme: async ({ params, body }) => {
      try {
        const result = await matchService.selectPlayerBoardTheme(
          params.playerId,
          body.selectedBoardTheme
        );
        if (!result.ok) {
          return {
            status: 403,
            body: { error: result.error, code: result.code },
          };
        }
        return {
          status: 200,
          body: {
            ...result.profile,
            storage: matchService.storageMode,
          },
        };
      } catch (err) {
        logger.error('controller', 'selectPlayerTheme failed', err);
        return {
          status: 500,
          body: {
            error: err instanceof Error ? err.message : 'Failed to save board theme',
          },
        };
      }
    },

    getPlayerSocial: async ({ params }) => {
      try {
        const onlineIds = new Set(presenceService.getOnlinePlayerIds());
        const social = await matchService.getSocialGraph(params.playerId, onlineIds);
        return {
          status: 200,
          body: {
            ...social,
            storage: matchService.storageMode,
          },
        };
      } catch (err) {
        logger.error('controller', 'getPlayerSocial failed', err);
        return {
          status: 500,
          body: {
            error: err instanceof Error ? err.message : 'Failed to load friends list',
          },
        };
      }
    },

    sendFriendRequest: async ({ params, body }) => {
      try {
        const onlineIds = new Set(presenceService.getOnlinePlayerIds());
        const result = await matchService.sendFriendRequest(
          params.playerId,
          { targetPlayerId: body.targetPlayerId, targetTag: body.targetTag },
          onlineIds
        );
        if (!result.ok) {
          if (result.status === 404) {
            return { status: 404, body: { error: result.error, code: result.code } };
          }
          if (result.status === 409) {
            return { status: 409, body: { error: result.error, code: result.code } };
          }
          return { status: 400, body: { error: result.error, code: result.code } };
        }

        if (result.autoAccepted) {
          socialNotifier?.onFriendRequestUpdated?.(result.targetPlayerId, {
            requestId: result.request.id,
            status: 'accepted',
            peerPlayerId: params.playerId,
            peerPlayerName: result.senderName,
          });
        } else {
          socialNotifier?.onFriendRequestReceived?.(result.targetPlayerId, {
            requestId: result.request.id,
            fromPlayerId: params.playerId,
            fromPlayerName: result.senderName,
            fromPlayerTag: result.senderTag,
            fromAvatarColor: result.senderColor,
            sentAt: result.request.createdAt,
          });
        }

        return {
          status: 200,
          body: {
            ok: true as const,
            request: result.request,
            autoAccepted: result.autoAccepted,
            ...result.social,
          },
        };
      } catch (err) {
        logger.error('controller', 'sendFriendRequest failed', err);
        return {
          status: 500,
          body: {
            error: err instanceof Error ? err.message : 'Failed to send friend request',
          },
        };
      }
    },

    respondFriendRequest: async ({ params, body }) => {
      try {
        const onlineIds = new Set(presenceService.getOnlinePlayerIds());
        const result = await matchService.respondFriendRequest(
          params.playerId,
          params.requestId,
          body.action,
          onlineIds
        );
        if (!result.ok) {
          return { status: 404, body: { error: result.error, code: result.code } };
        }

        socialNotifier?.onFriendRequestUpdated?.(result.senderId, {
          requestId: params.requestId,
          status: body.action === 'accept' ? 'accepted' : 'declined',
          peerPlayerId: params.playerId,
          peerPlayerName: result.responderName,
        });

        return {
          status: 200,
          body: { ok: true as const, ...result.social },
        };
      } catch (err) {
        logger.error('controller', 'respondFriendRequest failed', err);
        return {
          status: 500,
          body: {
            error: err instanceof Error ? err.message : 'Failed to respond to friend request',
          },
        };
      }
    },

    cancelFriendRequest: async ({ params }) => {
      try {
        const onlineIds = new Set(presenceService.getOnlinePlayerIds());
        const result = await matchService.cancelFriendRequest(
          params.playerId,
          params.requestId,
          onlineIds
        );
        if (!result.ok) {
          return { status: 404, body: { error: result.error, code: result.code } };
        }

        socialNotifier?.onFriendRequestUpdated?.(result.receiverId, {
          requestId: params.requestId,
          status: 'cancelled',
          peerPlayerId: params.playerId,
          peerPlayerName: 'Player',
        });

        return {
          status: 200,
          body: { ok: true as const, ...result.social },
        };
      } catch (err) {
        logger.error('controller', 'cancelFriendRequest failed', err);
        return {
          status: 500,
          body: {
            error: err instanceof Error ? err.message : 'Failed to cancel friend request',
          },
        };
      }
    },

    addFriend: async ({ params, body }) => {
      if (params.playerId === body.friendId) {
        return {
          status: 400,
          body: { error: 'Cannot add yourself as a friend', code: 'SELF_FRIEND' },
        };
      }

      try {
        await matchService.addFriend(params.playerId, body.friendId);
        const onlineIds = new Set(presenceService.getOnlinePlayerIds());
        const social = await matchService.getSocialGraph(params.playerId, onlineIds);
        return {
          status: 200,
          body: { ok: true as const, ...social },
        };
      } catch (err) {
        logger.error('controller', 'addFriend failed', err);
        return {
          status: 500,
          body: {
            error: err instanceof Error ? err.message : 'Failed to add friend',
          },
        };
      }
    },

    removeFriend: async ({ params }) => {
      try {
        await matchService.removeFriend(params.playerId, params.friendId);
        const onlineIds = new Set(presenceService.getOnlinePlayerIds());
        const social = await matchService.getSocialGraph(params.playerId, onlineIds);
        return {
          status: 200,
          body: { ok: true as const, ...social },
        };
      } catch (err) {
        logger.error('controller', 'removeFriend failed', err);
        return {
          status: 500,
          body: {
            error: err instanceof Error ? err.message : 'Failed to remove friend',
          },
        };
      }
    },

    savePushToken: async ({ params, body }) => {
      if (body.pushToken !== null && !isValidExpoPushToken(body.pushToken)) {
        return {
          status: 400,
          body: { error: 'Invalid Expo push token format', code: 'INVALID_TOKEN' },
        };
      }

      try {
        await matchService.savePushToken(
          params.playerId,
          body.pushToken,
          body.displayName
        );
        return {
          status: 200,
          body: { ok: true as const },
        };
      } catch (err) {
        logger.error('controller', 'savePushToken failed', err);
        return {
          status: 500,
          body: {
            error: err instanceof Error ? err.message : 'Failed to save push token',
          },
        };
      }
    },
  });
}
