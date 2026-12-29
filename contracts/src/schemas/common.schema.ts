import { z } from 'zod';
import { GRID_SIZE, MAX_NUMBER, MIN_NUMBER } from '../constants/game.constants';

export const TurnDurationSecondsSchema = z
  .number()
  .int()
  .refine((v) => v === 15 || v === 20 || v === 30, 'Turn timer must be 15, 20, or 30 seconds');

export const EmoteIdSchema = z.enum(['fire', 'shock', 'laugh', 'gg', 'one_away', 'hurry']);

export const QuickChatIdSchema = z.enum([
  'ready',
  'best_of_3',
  'no_mercy',
  'slow_down',
  'good_luck',
  'nice_board',
  'bring_it',
  'nice_pick',
  'close_one',
  'gg_wp',
]);

export const AvatarIconIdSchema = z.enum([
  'initials',
  'crown',
  'flash',
  'dice',
  'rocket',
  'flame',
  'star',
  'diamond',
  'planet',
  'gamepad',
  'skull',
  'shield',
  'sparkles',
]);

export const BotDifficultySchema = z.enum(['easy', 'medium', 'hard']);
export const GameModeSchema = z.enum(['pvp', 'bot', 'quickplay']);
export type GameMode = z.infer<typeof GameModeSchema>;

export const LeaderboardSortSchema = z.enum(['wins', 'streak', 'fastest']);
export type LeaderboardSort = z.infer<typeof LeaderboardSortSchema>;

export const RankedLeaderboardSortSchema = z.enum(['elo', 'wins', 'streak', 'fastest']);
export type RankedLeaderboardSort = z.infer<typeof RankedLeaderboardSortSchema>;

export const RankTierSchema = z.enum(['bronze', 'silver', 'gold', 'diamond', 'legend']);

export const FriendRequestStatusSchema = z.enum(['pending', 'accepted', 'declined']);

export const FriendshipRelationSchema = z.enum([
  'self',
  'friend',
  'outgoing_pending',
  'incoming_pending',
  'none',
]);

export const PlayerTagSchema = z
  .string()
  .trim()
  .transform((val) => val.replace(/^#+/, '').replace(/\s+/g, '').toUpperCase())
  .refine((val) => /^[A-Z0-9]{4,10}$/.test(val), 'Player ID tag must be 4-10 letters or numbers');

export const BoardThemeIdSchema = z.enum([
  'classic_arcade',
  'neon_arcade',
  'paper_dabber',
  'ocean_glass',
  'amethyst_prism',
  'inferno_clutch',
  'retro_casino',
  'cyber_gold',
  'marble_royal',
  'bot_matrix',
]);

export const AchievementIdSchema = z.enum([
  'first_win',
  'speed_demon',
  'double_strike',
  'clutch_winner',
  'streak_3',
  'streak_5',
  'veteran_10',
  'bot_slayer',
]);

export const CellCoordSchema = z.object({
  row: z.number().int().min(0).max(GRID_SIZE - 1),
  col: z.number().int().min(0).max(GRID_SIZE - 1),
});
export type CellCoord = z.infer<typeof CellCoordSchema>;

export const LineIdSchema = z.enum([
  'row-0',
  'row-1',
  'row-2',
  'row-3',
  'row-4',
  'col-0',
  'col-1',
  'col-2',
  'col-3',
  'col-4',
  'diag-main',
  'diag-anti',
]);
export type LineId = z.infer<typeof LineIdSchema>;

export const ALL_LINE_IDS: readonly LineId[] = LineIdSchema.options;

export const RoomIdSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z2-9]{6}$/, 'Room ID must be a 6-character code');

export const PlayerIdSchema = z.string().trim().min(4).max(80);
export const PlayerNameSchema = z
  .string()
  .trim()
  .min(1, 'Name is required')
  .max(20, 'Name must be 20 characters or fewer');

export const BingoNumberSchema = z.number().int().min(MIN_NUMBER).max(MAX_NUMBER);

export const BoardSchema = z
  .array(z.array(BingoNumberSchema).length(GRID_SIZE))
  .length(GRID_SIZE);
export type Board = z.infer<typeof BoardSchema>;
