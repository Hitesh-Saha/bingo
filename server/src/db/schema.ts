import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

/**
 * Player profiles & aggregated stats (works for both Supabase Auth UUIDs,
 * device-local guests, and AI bot opponents).
 */
export const players = pgTable(
  'players',
  {
    id: text('id').primaryKey(),
    playerTag: text('player_tag'),
    displayName: text('display_name').notNull(),
    avatarColor: text('avatar_color').notNull().default('#3B82F6'),
    selectedBoardTheme: text('selected_board_theme').notNull().default('classic_arcade'),
    unlockedBoardThemes: jsonb('unlocked_board_themes')
      .$type<string[]>()
      .notNull()
      .default(['classic_arcade', 'neon_arcade']),
    eloRating: integer('elo_rating').notNull().default(0),
    peakEloRating: integer('peak_elo_rating').notNull().default(0),
    pushToken: text('push_token'),
    isGuest: boolean('is_guest').notNull().default(true),
    isBot: boolean('is_bot').notNull().default(false),
    gamesPlayed: integer('games_played').notNull().default(0),
    wins: integer('wins').notNull().default(0),
    losses: integer('losses').notNull().default(0),
    currentStreak: integer('current_streak').notNull().default(0),
    bestStreak: integer('best_streak').notNull().default(0),
    fastestWinSeconds: integer('fastest_win_seconds'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('uq_players_player_tag').on(table.playerTag),
    index('idx_players_wins').on(table.wins),
    index('idx_players_best_streak').on(table.bestStreak),
    index('idx_players_elo_rating').on(table.eloRating),
  ]
);

/**
 * Friend requests between signed-in players. Accepting inserts bidirectional rows into player_friends.
 */
export const friendRequests = pgTable(
  'friend_requests',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    senderId: text('sender_id')
      .notNull()
      .references(() => players.id, { onDelete: 'cascade' }),
    receiverId: text('receiver_id')
      .notNull()
      .references(() => players.id, { onDelete: 'cascade' }),
    status: text('status', { enum: ['pending', 'accepted', 'declined'] })
      .notNull()
      .default('pending'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('uq_friend_requests_pair').on(table.senderId, table.receiverId),
    index('idx_friend_requests_sender_id').on(table.senderId),
    index('idx_friend_requests_receiver_id').on(table.receiverId),
  ]
);

/**
 * Saved friend connections for signed-in players (enables online presence & direct invites).
 */
export const playerFriends = pgTable(
  'player_friends',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    playerId: text('player_id')
      .notNull()
      .references(() => players.id, { onDelete: 'cascade' }),
    friendId: text('friend_id')
      .notNull()
      .references(() => players.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('uq_player_friends_pair').on(table.playerId, table.friendId),
    index('idx_player_friends_player_id').on(table.playerId),
  ]
);

/**
 * Completed matches across all modes (friend rooms, Solo vs AI Bot, Quick Play).
 * Stores called numbers and both final 5x5 boards to enable move-by-move replay.
 */
export const matches = pgTable(
  'matches',
  {
    id: uuid('id').primaryKey(),
    roomCode: text('room_code').notNull(),
    gameMode: text('game_mode', { enum: ['pvp', 'bot', 'quickplay'] })
      .notNull()
      .default('pvp'),
    botDifficulty: text('bot_difficulty', { enum: ['easy', 'medium', 'hard'] }),
    turnDurationSeconds: integer('turn_duration_seconds').notNull().default(20),

    player1Id: text('player1_id')
      .notNull()
      .references(() => players.id, { onDelete: 'restrict' }),
    player1Name: text('player1_name').notNull(),
    player1AvatarColor: text('player1_avatar_color').notNull().default('#3B82F6'),
    player1IsBot: boolean('player1_is_bot').notNull().default(false),
    player1BingoCount: integer('player1_bingo_count').notNull().default(0),

    player2Id: text('player2_id')
      .notNull()
      .references(() => players.id, { onDelete: 'restrict' }),
    player2Name: text('player2_name').notNull(),
    player2AvatarColor: text('player2_avatar_color').notNull().default('#FF5A5F'),
    player2IsBot: boolean('player2_is_bot').notNull().default(false),
    player2BingoCount: integer('player2_bingo_count').notNull().default(0),

    winnerId: text('winner_id').notNull(),
    winnerName: text('winner_name').notNull(),
    resultType: text('result_type', { enum: ['win', 'forfeit'] }).notNull(),
    simultaneousBingo: boolean('simultaneous_bingo').notNull().default(false),
    totalMoves: integer('total_moves').notNull(),

    calledNumbers: jsonb('called_numbers').$type<number[]>().notNull().default([]),
    player1Board: jsonb('player1_board').$type<number[][] | null>(),
    player2Board: jsonb('player2_board').$type<number[][] | null>(),

    startedAt: timestamp('started_at', { withTimezone: true }).notNull(),
    endedAt: timestamp('ended_at', { withTimezone: true }).notNull(),
    durationSeconds: integer('duration_seconds').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_matches_ended_at').on(table.endedAt),
    index('idx_matches_game_mode').on(table.gameMode),
    index('idx_matches_player1_id').on(table.player1Id),
    index('idx_matches_player2_id').on(table.player2Id),
    index('idx_matches_winner_id').on(table.winnerId),
  ]
);

export type PlayerDbRow = typeof players.$inferSelect;
export type NewPlayerDbRow = typeof players.$inferInsert;
export type PlayerFriendDbRow = typeof playerFriends.$inferSelect;
export type FriendRequestDbRow = typeof friendRequests.$inferSelect;
export type MatchDbRow = typeof matches.$inferSelect;
export type NewMatchDbRow = typeof matches.$inferInsert;
