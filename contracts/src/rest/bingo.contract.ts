import { initContract } from '@ts-rest/core';
import { z } from 'zod';
import {
  BoardThemeIdSchema,
  FriendRequestRecordSchema,
  LeaderboardEntrySchema,
  LeaderboardSortSchema,
  MatchRecordSchema,
  PlayerCardSchema,
  PlayerFullProfileSchema,
  PlayerStatsSchema,
  PlayerThemeProfileSchema,
  RankedLeaderboardEntrySchema,
  RankedLeaderboardSortSchema,
  SocialGraphSchema,
} from '../schemas';

const c = initContract();

const StorageModeSchema = z.enum(['supabase', 'memory']);

export const HealthResponseSchema = z.object({
  status: z.literal('ok'),
  storage: StorageModeSchema,
  uptimeSeconds: z.number().int().min(0),
  activeRooms: z.number().int().min(0),
});

export const ErrorResponseSchema = z.object({
  error: z.string(),
  code: z.string().optional(),
});

export const bingoContract = c.router({
  health: {
    method: 'GET',
    path: '/api/health',
    responses: {
      200: HealthResponseSchema,
    },
    summary: 'Server health check and storage mode',
  },
  getHistory: {
    method: 'GET',
    path: '/api/history',
    query: z.object({
      playerId: z.string().trim().min(1).optional(),
      limit: z.coerce.number().int().min(1).max(100).default(50),
    }),
    responses: {
      200: z.object({
        matches: z.array(MatchRecordSchema),
        storage: StorageModeSchema,
      }),
      500: ErrorResponseSchema,
    },
    summary: 'List completed games newest-first',
  },
  getMatchById: {
    method: 'GET',
    path: '/api/history/:id',
    pathParams: z.object({
      id: z.string().trim().min(1),
    }),
    responses: {
      200: z.object({
        match: MatchRecordSchema,
      }),
      404: ErrorResponseSchema,
      500: ErrorResponseSchema,
    },
    summary: 'Get details for a specific completed match',
  },
  getPlayerStats: {
    method: 'GET',
    path: '/api/stats/:playerId',
    pathParams: z.object({
      playerId: z.string().trim().min(1),
    }),
    responses: {
      200: z.object({
        stats: PlayerStatsSchema,
      }),
      500: ErrorResponseSchema,
    },
    summary: 'Get aggregate match statistics and unlocked badges for a player',
  },
  getLeaderboard: {
    method: 'GET',
    path: '/api/leaderboard',
    query: z.object({
      sortBy: LeaderboardSortSchema.default('wins'),
      limit: z.coerce.number().int().min(1).max(50).default(20),
      includeBots: z
        .enum(['true', 'false'])
        .optional()
        .transform((val) => val === 'true'),
    }),
    responses: {
      200: z.object({
        entries: z.array(LeaderboardEntrySchema),
        sortBy: LeaderboardSortSchema,
        storage: StorageModeSchema,
      }),
      500: ErrorResponseSchema,
    },
    summary: 'Get global player leaderboard sorted by wins, streak, or fastest win',
  },
  getRankedLeaderboard: {
    method: 'GET',
    path: '/api/leaderboard/ranked',
    query: z.object({
      sortBy: RankedLeaderboardSortSchema.default('elo'),
      limit: z.coerce.number().int().min(1).max(50).default(25),
      includeBots: z
        .enum(['true', 'false'])
        .optional()
        .transform((val) => val === 'true'),
    }),
    responses: {
      200: z.object({
        entries: z.array(RankedLeaderboardEntrySchema),
        sortBy: RankedLeaderboardSortSchema,
        storage: StorageModeSchema,
      }),
      500: ErrorResponseSchema,
    },
    summary: 'Get global ranked leaderboard with Elo rating, rank tier, and online status',
  },
  searchPlayerByTag: {
    method: 'GET',
    path: '/api/players/search',
    query: z.object({
      tag: z.string().trim().min(1).max(20),
      viewerId: z.string().trim().min(1).optional(),
    }),
    responses: {
      200: z.object({
        player: PlayerCardSchema.nullable(),
        storage: StorageModeSchema,
      }),
      400: ErrorResponseSchema,
      500: ErrorResponseSchema,
    },
    summary: 'Search for a player by their unique hashtag ID',
  },
  getPlayerCard: {
    method: 'GET',
    path: '/api/players/:playerId/card',
    pathParams: z.object({
      playerId: z.string().trim().min(1),
    }),
    query: z.object({
      viewerId: z.string().trim().min(1).optional(),
    }),
    responses: {
      200: z.object({
        card: PlayerCardSchema,
        storage: StorageModeSchema,
      }),
      404: ErrorResponseSchema,
      500: ErrorResponseSchema,
    },
    summary: 'Get a viewable player card with stats, badges, unlocked boards, and friendship state',
  },
  getPlayerProfile: {
    method: 'GET',
    path: '/api/players/:playerId/profile',
    pathParams: z.object({
      playerId: z.string().trim().min(1),
    }),
    responses: {
      200: PlayerFullProfileSchema.extend({
        storage: StorageModeSchema,
      }),
      500: ErrorResponseSchema,
    },
    summary: 'Get full player profile including stats, Elo rank tier, and board themes',
  },
  getPlayerThemes: {
    method: 'GET',
    path: '/api/players/:playerId/themes',
    pathParams: z.object({
      playerId: z.string().trim().min(1),
    }),
    responses: {
      200: PlayerThemeProfileSchema.extend({
        storage: StorageModeSchema,
      }),
      500: ErrorResponseSchema,
    },
    summary: 'Get selected and unlocked board themes for a player',
  },
  selectPlayerTheme: {
    method: 'PUT',
    path: '/api/players/:playerId/themes',
    pathParams: z.object({
      playerId: z.string().trim().min(1),
    }),
    body: z.object({
      selectedBoardTheme: BoardThemeIdSchema,
    }),
    responses: {
      200: PlayerThemeProfileSchema.extend({
        storage: StorageModeSchema,
      }),
      403: ErrorResponseSchema,
      500: ErrorResponseSchema,
    },
    summary: 'Select an unlocked board theme for a player',
  },
  getPlayerSocial: {
    method: 'GET',
    path: '/api/players/:playerId/social',
    pathParams: z.object({
      playerId: z.string().trim().min(1),
    }),
    responses: {
      200: SocialGraphSchema.extend({
        storage: StorageModeSchema,
      }),
      500: ErrorResponseSchema,
    },
    summary: 'Get saved friends and recent opponents with online presence',
  },
  sendFriendRequest: {
    method: 'POST',
    path: '/api/players/:playerId/friend-requests',
    pathParams: z.object({
      playerId: z.string().trim().min(1),
    }),
    body: z.object({
      targetPlayerId: z.string().trim().min(1).max(80).optional(),
      targetTag: z.string().trim().min(1).max(20).optional(),
    }),
    responses: {
      200: SocialGraphSchema.extend({
        ok: z.literal(true),
        request: FriendRequestRecordSchema,
        autoAccepted: z.boolean().default(false),
      }),
      400: ErrorResponseSchema,
      404: ErrorResponseSchema,
      409: ErrorResponseSchema,
      500: ErrorResponseSchema,
    },
    summary: 'Send a friend request by player ID or hashtag ID',
  },
  respondFriendRequest: {
    method: 'POST',
    path: '/api/players/:playerId/friend-requests/:requestId/respond',
    pathParams: z.object({
      playerId: z.string().trim().min(1),
      requestId: z.string().trim().min(1),
    }),
    body: z.object({
      action: z.enum(['accept', 'decline']),
    }),
    responses: {
      200: SocialGraphSchema.extend({
        ok: z.literal(true),
      }),
      404: ErrorResponseSchema,
      500: ErrorResponseSchema,
    },
    summary: 'Accept or decline an incoming friend request',
  },
  cancelFriendRequest: {
    method: 'DELETE',
    path: '/api/players/:playerId/friend-requests/:requestId',
    pathParams: z.object({
      playerId: z.string().trim().min(1),
      requestId: z.string().trim().min(1),
    }),
    responses: {
      200: SocialGraphSchema.extend({
        ok: z.literal(true),
      }),
      404: ErrorResponseSchema,
      500: ErrorResponseSchema,
    },
    summary: 'Cancel an outgoing pending friend request',
  },
  addFriend: {
    method: 'POST',
    path: '/api/players/:playerId/friends',
    pathParams: z.object({
      playerId: z.string().trim().min(1),
    }),
    body: z.object({
      friendId: z.string().trim().min(4).max(80),
    }),
    responses: {
      200: SocialGraphSchema.extend({
        ok: z.literal(true),
      }),
      400: ErrorResponseSchema,
      500: ErrorResponseSchema,
    },
    summary: 'Add a friend connection for a signed-in player',
  },
  removeFriend: {
    method: 'DELETE',
    path: '/api/players/:playerId/friends/:friendId',
    pathParams: z.object({
      playerId: z.string().trim().min(1),
      friendId: z.string().trim().min(1),
    }),
    responses: {
      200: SocialGraphSchema.extend({
        ok: z.literal(true),
      }),
      500: ErrorResponseSchema,
    },
    summary: 'Remove a friend connection for a signed-in player',
  },
  savePushToken: {
    method: 'PUT',
    path: '/api/players/:playerId/push-token',
    pathParams: z.object({
      playerId: z.string().trim().min(1),
    }),
    body: z.object({
      pushToken: z.string().trim().nullable(),
      displayName: z.string().trim().max(40).optional(),
    }),
    responses: {
      200: z.object({
        ok: z.literal(true),
      }),
      400: ErrorResponseSchema,
      500: ErrorResponseSchema,
    },
    summary: 'Register or clear a player Expo push token',
  },
});

export type BingoContract = typeof bingoContract;
