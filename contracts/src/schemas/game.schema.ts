import { z } from 'zod';
import { DEFAULT_TURN_DURATION_SECONDS } from '../constants/game.constants';
import {
  AchievementIdSchema,
  AvatarIconIdSchema,
  BingoNumberSchema,
  BoardSchema,
  BotDifficultySchema,
  GameModeSchema,
  LineIdSchema,
  PlayerIdSchema,
  PlayerNameSchema,
  RoomIdSchema,
  TurnDurationSecondsSchema,
} from './common.schema';
import { MatchResultTypeSchema, PlayerPublicSchema, RoomStatusSchema } from './room.schema';

/**
 * Personalized active game state sent to a single player.
 * Intentionally omits the opponent's board, completed lines, and BINGO count
 * so opponent progress stays completely hidden during gameplay.
 */
export const GamePersonalStateSchema = z.object({
  roomId: RoomIdSchema,
  status: RoomStatusSchema,
  players: z.array(PlayerPublicSchema).length(2),
  turnDurationSeconds: TurnDurationSecondsSchema.default(DEFAULT_TURN_DURATION_SECONDS),
  turnDeadlineAt: z.string(),
  autoPicked: z.boolean().default(false),
  currentTurnPlayerId: PlayerIdSchema,
  firstTurnPlayerId: PlayerIdSchema,
  calledNumbers: z.array(BingoNumberSchema),
  lastNumber: BingoNumberSchema.nullable(),
  lastCalledByPlayerId: PlayerIdSchema.nullable(),
  startedAt: z.string(),
  myBoard: BoardSchema,
  myCompletedLines: z.array(LineIdSchema),
  myBingoCount: z.number().int().min(0).max(5),
  myNewlyCompletedLines: z.array(LineIdSchema),
  totalMoves: z.number().int().min(0).max(25),
});
export type GamePersonalState = z.infer<typeof GamePersonalStateSchema>;

export const RevealedPlayerBoardSchema = z.object({
  playerId: PlayerIdSchema,
  playerName: PlayerNameSchema,
  avatarColor: z.string(),
  avatarIcon: AvatarIconIdSchema.optional(),
  board: BoardSchema,
  completedLines: z.array(LineIdSchema),
  bingoCount: z.number().int().min(0).max(5),
});
export type RevealedPlayerBoard = z.infer<typeof RevealedPlayerBoardSchema>;

export const GameFinishedPayloadSchema = z.object({
  matchId: z.string(),
  roomId: RoomIdSchema,
  winnerId: PlayerIdSchema,
  winnerName: PlayerNameSchema,
  resultType: MatchResultTypeSchema,
  simultaneousBingo: z.boolean(),
  totalMoves: z.number().int().min(0).max(25),
  calledNumbers: z.array(BingoNumberSchema),
  lastNumber: BingoNumberSchema.nullable(),
  startedAt: z.string(),
  endedAt: z.string(),
  durationSeconds: z.number().int().min(0),
  players: z.array(PlayerPublicSchema).length(2),
  revealedBoards: z.array(RevealedPlayerBoardSchema).length(2),
});
export type GameFinishedPayload = z.infer<typeof GameFinishedPayloadSchema>;

export const MatchRecordSchema = z.object({
  id: z.string(),
  roomCode: z.string(),
  gameMode: GameModeSchema.default('pvp'),
  botDifficulty: BotDifficultySchema.nullable().default(null),
  turnDurationSeconds: TurnDurationSecondsSchema.default(DEFAULT_TURN_DURATION_SECONDS),
  player1Id: z.string(),
  player1Name: z.string(),
  player1AvatarColor: z.string(),
  player1IsBot: z.boolean().default(false),
  player1BingoCount: z.number().int().min(0).max(5).default(0),
  player2Id: z.string(),
  player2Name: z.string(),
  player2AvatarColor: z.string(),
  player2IsBot: z.boolean().default(false),
  player2BingoCount: z.number().int().min(0).max(5).default(0),
  winnerId: z.string(),
  winnerName: z.string(),
  resultType: MatchResultTypeSchema,
  simultaneousBingo: z.boolean(),
  totalMoves: z.number().int().min(0),
  calledNumbers: z.array(BingoNumberSchema).default([]),
  player1Board: BoardSchema.nullable().default(null),
  player2Board: BoardSchema.nullable().default(null),
  startedAt: z.string(),
  endedAt: z.string(),
  durationSeconds: z.number().int().min(0),
});
export type MatchRecord = z.infer<typeof MatchRecordSchema>;

export const PlayerStatsSchema = z.object({
  playerId: z.string(),
  gamesPlayed: z.number().int().min(0),
  wins: z.number().int().min(0),
  losses: z.number().int().min(0),
  winRate: z.number().min(0).max(100),
  currentStreak: z.number().int().min(0).default(0),
  bestStreak: z.number().int().min(0).default(0),
  fastestWinSeconds: z.number().int().min(0).nullable(),
  averageDurationSeconds: z.number().int().min(0).nullable(),
  achievements: z.array(AchievementIdSchema).default([]),
});
export type PlayerStats = z.infer<typeof PlayerStatsSchema>;

export const LeaderboardEntrySchema = z.object({
  playerId: z.string(),
  displayName: z.string(),
  avatarColor: z.string(),
  isGuest: z.boolean(),
  isBot: z.boolean(),
  gamesPlayed: z.number().int().min(0),
  wins: z.number().int().min(0),
  losses: z.number().int().min(0),
  winRate: z.number().min(0).max(100),
  currentStreak: z.number().int().min(0),
  bestStreak: z.number().int().min(0),
  fastestWinSeconds: z.number().int().min(0).nullable(),
});
export type LeaderboardEntry = z.infer<typeof LeaderboardEntrySchema>;
