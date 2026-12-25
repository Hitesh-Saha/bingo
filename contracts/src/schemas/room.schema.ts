import { z } from 'zod';
import { DEFAULT_TURN_DURATION_SECONDS } from '../constants/game.constants';
import {
  AvatarIconIdSchema,
  BingoNumberSchema,
  PlayerIdSchema,
  PlayerNameSchema,
  RoomIdSchema,
  TurnDurationSecondsSchema,
} from './common.schema';

export const RoomStatusSchema = z.enum(['waiting', 'ready', 'playing', 'finished']);
export type RoomStatus = z.infer<typeof RoomStatusSchema>;

export const MatchResultTypeSchema = z.enum(['win', 'forfeit']);
export type MatchResultType = z.infer<typeof MatchResultTypeSchema>;

export const PlayerPublicSchema = z.object({
  id: PlayerIdSchema,
  name: PlayerNameSchema,
  avatarColor: z.string(),
  avatarIcon: AvatarIconIdSchema.optional(),
  connected: z.boolean(),
  isHost: z.boolean(),
  isBot: z.boolean().default(false),
  boardReady: z.boolean().default(false),
});
export type PlayerPublic = z.infer<typeof PlayerPublicSchema>;

export const RoomStateSchema = z.object({
  roomId: RoomIdSchema,
  status: RoomStatusSchema,
  hostId: PlayerIdSchema,
  players: z.array(PlayerPublicSchema).max(2),
  turnDurationSeconds: TurnDurationSecondsSchema.default(DEFAULT_TURN_DURATION_SECONDS),
  currentTurnPlayerId: PlayerIdSchema.nullable(),
  calledNumbers: z.array(BingoNumberSchema),
  lastNumber: BingoNumberSchema.nullable(),
  lastCalledByPlayerId: PlayerIdSchema.nullable(),
  startedAt: z.string().nullable(),
  endedAt: z.string().nullable(),
});
export type RoomState = z.infer<typeof RoomStateSchema>;
