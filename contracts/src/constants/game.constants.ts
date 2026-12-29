export const BINGO_LETTERS = ['B', 'I', 'N', 'G', 'O'] as const;
export type BingoLetter = (typeof BINGO_LETTERS)[number];

export const GRID_SIZE = 5;
export const MIN_NUMBER = 1;
export const MAX_NUMBER = 25;
export const ROOM_ID_LENGTH = 6;

export const TURN_DURATION_OPTIONS = [15, 20, 30] as const;
export const DEFAULT_TURN_DURATION_SECONDS = 20;
export const QUICK_PLAY_COUNTDOWN_SECONDS = 5;
export const DISCONNECT_FORFEIT_SECONDS = 35;
export type TurnDurationSeconds = (typeof TURN_DURATION_OPTIONS)[number];

export const ACHIEVEMENT_DEFINITIONS = [
  {
    id: 'first_win',
    title: 'First Win',
    desc: 'Win your very first BINGO match',
    icon: 'trophy',
    color: '#FFD43B',
  },
  {
    id: 'speed_demon',
    title: 'Speed Demon',
    desc: 'Win a match in under 60 seconds',
    icon: 'flash',
    color: '#FF922B',
  },
  {
    id: 'double_strike',
    title: 'Double Strike',
    desc: 'Complete 2+ lines in a single move',
    icon: 'layers',
    color: '#A855F7',
  },
  {
    id: 'clutch_winner',
    title: 'Clutch Winner',
    desc: 'Win a simultaneous BINGO tie-break',
    icon: 'flame',
    color: '#FF5A5F',
  },
  {
    id: 'streak_3',
    title: 'On Fire',
    desc: 'Reach a 3-game win streak',
    icon: 'trending-up',
    color: '#10B981',
  },
  {
    id: 'streak_5',
    title: 'Unstoppable',
    desc: 'Reach a 5-game win streak',
    icon: 'rocket',
    color: '#06B6D4',
  },
  {
    id: 'veteran_10',
    title: 'Veteran',
    desc: 'Play 10 completed matches',
    icon: 'medal',
    color: '#3B82F6',
  },
  {
    id: 'bot_slayer',
    title: 'Bot Slayer',
    desc: 'Defeat Master Bot on Hard',
    icon: 'hardware-chip',
    color: '#EC4899',
  },
] as const;
export type AchievementDefinition = (typeof ACHIEVEMENT_DEFINITIONS)[number];
export type AchievementId = AchievementDefinition['id'];

export const BOT_DIFFICULTIES = ['easy', 'medium', 'hard'] as const;
export type BotDifficulty = (typeof BOT_DIFFICULTIES)[number];

export const BOT_PROFILES: Record<
  BotDifficulty,
  { id: string; name: string; color: string; label: string; desc: string }
> = {
  easy: {
    id: 'bot_easy',
    name: 'Rookie Bot',
    color: '#10B981',
    label: 'Easy',
    desc: 'Picks random numbers',
  },
  medium: {
    id: 'bot_medium',
    name: 'Tactical Bot',
    color: '#F59E0B',
    label: 'Medium',
    desc: 'Targets nearly-complete lines',
  },
  hard: {
    id: 'bot_hard',
    name: 'Master Bot',
    color: '#FF5A5F',
    label: 'Hard',
    desc: 'Hunts row/col/diagonal intersections',
  },
};

export const EMOTE_OPTIONS = [
  { id: 'fire', emoji: '🔥', label: 'Hot!' },
  { id: 'shock', emoji: '😱', label: 'Whoa!' },
  { id: 'laugh', emoji: '😂', label: 'Haha!' },
  { id: 'gg', emoji: '👏', label: 'GG!' },
  { id: 'one_away', emoji: '👀', label: 'One away!' },
  { id: 'hurry', emoji: '⏳', label: 'Hurry!' },
] as const;
export type EmoteOption = (typeof EMOTE_OPTIONS)[number];
export type EmoteId = EmoteOption['id'];

export const QUICK_CHAT_OPTIONS = [
  { id: 'ready', text: 'Ready?' },
  { id: 'best_of_3', text: 'Best of 3?' },
  { id: 'no_mercy', text: 'No mercy!' },
  { id: 'slow_down', text: 'Slow down!' },
  { id: 'good_luck', text: 'Good luck!' },
  { id: 'nice_board', text: 'Nice board!' },
  { id: 'bring_it', text: 'Bring it!' },
  { id: 'nice_pick', text: 'Nice pick!' },
  { id: 'close_one', text: 'So close!' },
  { id: 'gg_wp', text: 'GG, well played!' },
] as const;
export type QuickChatOption = (typeof QUICK_CHAT_OPTIONS)[number];
export type QuickChatId = QuickChatOption['id'];

export const AVATAR_ICONS = [
  { id: 'initials', label: 'Initials' },
  { id: 'crown', label: 'Crown' },
  { id: 'flash', label: 'Bolt' },
  { id: 'dice', label: 'Dice' },
  { id: 'rocket', label: 'Rocket' },
  { id: 'flame', label: 'Flame' },
  { id: 'star', label: 'Star' },
  { id: 'diamond', label: 'Gem' },
  { id: 'planet', label: 'Planet' },
  { id: 'gamepad', label: 'Arcade' },
  { id: 'skull', label: 'Skull' },
  { id: 'shield', label: 'Shield' },
  { id: 'sparkles', label: 'Magic' },
] as const;
export type AvatarIconOption = (typeof AVATAR_ICONS)[number];
export type AvatarIconId = AvatarIconOption['id'];

export const AVATAR_COLORS = [
  '#FF5A5F', // Coral Red
  '#3B82F6', // Electric Blue
  '#F59E0B', // Sunny Amber
  '#10B981', // Emerald Green
  '#A855F7', // Royal Purple
  '#EC4899', // Hot Pink
  '#06B6D4', // Cyber Cyan
  '#F97316', // Arcade Orange
] as const;

export const BOARD_THEME_IDS = [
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
] as const;
export type BoardThemeId = (typeof BOARD_THEME_IDS)[number];

export const FREE_BOARD_THEME_IDS: readonly BoardThemeId[] = [
  'classic_arcade',
  'neon_arcade',
] as const;

export const DEFAULT_BOARD_THEME_ID: BoardThemeId = 'classic_arcade';

export const THEME_REQUIRED_ACHIEVEMENT: Record<BoardThemeId, AchievementId | null> = {
  classic_arcade: null,
  neon_arcade: null,
  paper_dabber: 'first_win',
  ocean_glass: 'speed_demon',
  amethyst_prism: 'double_strike',
  inferno_clutch: 'clutch_winner',
  retro_casino: 'streak_3',
  cyber_gold: 'streak_5',
  marble_royal: 'veteran_10',
  bot_matrix: 'bot_slayer',
};

export const RANK_TIERS = ['bronze', 'silver', 'gold', 'diamond', 'legend'] as const;
export type RankTier = (typeof RANK_TIERS)[number];

export const DEFAULT_ELO_RATING = 0;
export const MIN_ELO_RATING = 0;
export const MIN_WIN_ELO_GAIN = 50;

export interface RankTierRange {
  tier: RankTier;
  label: string;
  minElo: number;
  maxElo: number | null;
  color: string;
}

export const RANK_TIER_RANGES: readonly RankTierRange[] = [
  { tier: 'bronze', label: 'Bronze', minElo: 0, maxElo: 999, color: '#CD7F32' },
  { tier: 'silver', label: 'Silver', minElo: 1000, maxElo: 1999, color: '#CBD5E1' },
  { tier: 'gold', label: 'Gold', minElo: 2000, maxElo: 3499, color: '#FFD43B' },
  { tier: 'diamond', label: 'Diamond', minElo: 3500, maxElo: 5499, color: '#38BDF8' },
  { tier: 'legend', label: 'Legend', minElo: 5500, maxElo: null, color: '#F472B6' },
] as const;

export const PLAYER_TAG_LENGTH = 6;
export const PLAYER_TAG_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export const FRIEND_REQUEST_STATUSES = ['pending', 'accepted', 'declined'] as const;
export type FriendRequestStatus = (typeof FRIEND_REQUEST_STATUSES)[number];

export const FRIENDSHIP_RELATIONS = [
  'self',
  'friend',
  'outgoing_pending',
  'incoming_pending',
  'none',
] as const;
export type FriendshipRelation = (typeof FRIENDSHIP_RELATIONS)[number];
