import { initContract } from '@ts-rest/core';
import { z } from 'zod';
import {
  LeaderboardEntrySchema,
  LeaderboardSortSchema,
  MatchRecordSchema,
  PlayerStatsSchema,
} from '../schemas';

const c = initContract();

export const HealthResponseSchema = z.object({
  status: z.literal('ok'),
  storage: z.enum(['supabase', 'memory']),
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
        storage: z.enum(['supabase', 'memory']),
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
        storage: z.enum(['supabase', 'memory']),
      }),
      500: ErrorResponseSchema,
    },
    summary: 'Get global player leaderboard sorted by wins, streak, or fastest win',
  },
});

export type BingoContract = typeof bingoContract;
