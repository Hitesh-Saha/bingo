import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  ACHIEVEMENT_DEFINITIONS,
  AVATAR_COLORS,
  AVATAR_ICONS,
  AvatarIconIdSchema,
  BINGO_LETTERS,
  BOARD_THEME_IDS,
  BOT_DIFFICULTIES,
  BOT_PROFILES,
  BingoNumberSchema,
  BoardSchema,
  BoardThemeIdSchema,
  BotCreatePayloadSchema,
  CellCoordSchema,
  DEFAULT_BOARD_THEME_ID,
  DEFAULT_ELO_RATING,
  DEFAULT_TURN_DURATION_SECONDS,
  DISCONNECT_FORFEIT_SECONDS,
  EMOTE_OPTIONS,
  EmoteIdSchema,
  FREE_BOARD_THEME_IDS,
  GRID_SIZE,
  GameModeSchema,
  GamePersonalStateSchema,
  GameSelectNumberPayloadSchema,
  GameSendEmotePayloadSchema,
  InviteDeclinePayloadSchema,
  InviteDeclinedPayloadSchema,
  InviteReceivedPayloadSchema,
  InviteSendPayloadSchema,
  LeaderboardEntrySchema,
  LeaderboardSortSchema,
  LineIdSchema,
  MAX_NUMBER,
  MIN_ELO_RATING,
  MIN_NUMBER,
  MatchRecordSchema,
  PlayerConnectionChangedSchema,
  PlayerFullProfileSchema,
  PlayerIdSchema,
  PlayerNameSchema,
  PlayerPublicSchema,
  PlayerThemeProfileSchema,
  PresenceRegisterPayloadSchema,
  PresenceUpdatedPayloadSchema,
  QUICK_CHAT_OPTIONS,
  QUICK_PLAY_COUNTDOWN_SECONDS,
  QueueJoinAckSchema,
  QueueJoinPayloadSchema,
  QueueMatchCancelledPayloadSchema,
  QueueMatchedPayloadSchema,
  QuickChatIdSchema,
  RANK_TIERS,
  RANK_TIER_RANGES,
  ROOM_ID_LENGTH,
  RankTierSchema,
  RankedLeaderboardEntrySchema,
  RankedLeaderboardSortSchema,
  RoomChatBroadcastSchema,
  RoomCreateAckSchema,
  RoomCreatePayloadSchema,
  RoomIdSchema,
  RoomJoinAckSchema,
  RoomJoinPayloadSchema,
  RoomSendChatPayloadSchema,
  RoomSetReadyPayloadSchema,
  RoomSetTurnTimerPayloadSchema,
  RoomStateSchema,
  RoomSwapCellsPayloadSchema,
  SOCKET_EVENTS,
  SocialGraphSchema,
  TURN_DURATION_OPTIONS,
  TurnDurationSecondsSchema,
  bingoContract,
  computeUnlockedThemesFromAchievements,
  formatDuration,
  getLineCells,
  getNextRankRangeProgress,
  getRankTier,
  isThemeUnlockedForPlayer,
  mergeUnlockedThemes,
  sanitizeBoardThemeId,
} from '../dist/index.js';

const VALID_BOARD = [
  [1, 2, 3, 4, 5],
  [6, 7, 8, 9, 10],
  [11, 12, 13, 14, 15],
  [16, 17, 18, 19, 20],
  [21, 22, 23, 24, 25],
];

describe('@bingo/contracts constants', () => {
  it('defines consistent core game dimensions, themes, ranks, and timers', () => {
    assert.deepEqual(BINGO_LETTERS, ['B', 'I', 'N', 'G', 'O']);
    assert.equal(GRID_SIZE, 5);
    assert.equal(MIN_NUMBER, 1);
    assert.equal(MAX_NUMBER, 25);
    assert.equal(ROOM_ID_LENGTH, 6);
    assert.deepEqual(TURN_DURATION_OPTIONS, [15, 20, 30]);
    assert.equal(DEFAULT_TURN_DURATION_SECONDS, 20);
    assert.equal(QUICK_PLAY_COUNTDOWN_SECONDS, 5);
    assert.equal(DISCONNECT_FORFEIT_SECONDS, 35);
    assert.equal(BOARD_THEME_IDS.length, 10);
    assert.deepEqual(FREE_BOARD_THEME_IDS, ['classic_arcade', 'neon_arcade']);
    assert.equal(DEFAULT_BOARD_THEME_ID, 'classic_arcade');
    assert.deepEqual(RANK_TIERS, ['bronze', 'silver', 'gold', 'diamond', 'legend']);
    assert.equal(RANK_TIER_RANGES.length, 5);
    assert.equal(DEFAULT_ELO_RATING, 0);
    assert.equal(MIN_ELO_RATING, 0);
  });

  it('has unique IDs across achievements, emotes, quick chats, and avatar icons', () => {
    const uniqueCheck = (items, key = 'id') => {
      const ids = items.map((item) => item[key]);
      assert.equal(new Set(ids).size, ids.length);
    };

    uniqueCheck(ACHIEVEMENT_DEFINITIONS);
    uniqueCheck(EMOTE_OPTIONS);
    uniqueCheck(QUICK_CHAT_OPTIONS);
    uniqueCheck(AVATAR_ICONS);
    assert.equal(new Set(AVATAR_COLORS).size, AVATAR_COLORS.length);

    const chatTexts = QUICK_CHAT_OPTIONS.map((c) => c.text);
    for (const phrase of ['Ready?', 'Best of 3?', 'No mercy!', 'Slow down!']) {
      assert.ok(chatTexts.includes(phrase), `Missing quick chat phrase: ${phrase}`);
    }

    const iconIds = AVATAR_ICONS.map((i) => i.id);
    assert.ok(iconIds.includes('initials'));
    assert.ok(iconIds.includes('crown'));
    assert.ok(iconIds.includes('rocket'));
    assert.ok(iconIds.includes('dice'));
  });

  it('defines profiles for every bot difficulty and unique socket events', () => {
    for (const diff of BOT_DIFFICULTIES) {
      assert.ok(BOT_PROFILES[diff]);
      assert.ok(BOT_PROFILES[diff].id.startsWith('bot_'));
    }

    const eventNames = Object.values(SOCKET_EVENTS);
    assert.equal(new Set(eventNames).size, eventNames.length);
    assert.equal(SOCKET_EVENTS.ROOM_SEND_CHAT, 'room:sendChat');
    assert.equal(SOCKET_EVENTS.ROOM_CHAT, 'room:chat');
    assert.equal(SOCKET_EVENTS.QUEUE_MATCH_CANCELLED, 'queue:matchCancelled');
    assert.equal(SOCKET_EVENTS.PRESENCE_REGISTER, 'presence:register');
    assert.equal(SOCKET_EVENTS.PRESENCE_UPDATED, 'presence:updated');
    assert.equal(SOCKET_EVENTS.INVITE_SEND, 'invite:send');
    assert.equal(SOCKET_EVENTS.INVITE_RECEIVED, 'invite:received');
    assert.equal(SOCKET_EVENTS.INVITE_DECLINE, 'invite:decline');
    assert.equal(SOCKET_EVENTS.INVITE_DECLINED, 'invite:declined');
  });
});

describe('@bingo/contracts utilities', () => {
  it('getLineCells returns 5 accurate coordinates for rows, columns, and diagonals', () => {
    assert.deepEqual(getLineCells('row-2'), [
      { row: 2, col: 0 },
      { row: 2, col: 1 },
      { row: 2, col: 2 },
      { row: 2, col: 3 },
      { row: 2, col: 4 },
    ]);
    assert.deepEqual(getLineCells('col-4'), [
      { row: 0, col: 4 },
      { row: 1, col: 4 },
      { row: 2, col: 4 },
      { row: 3, col: 4 },
      { row: 4, col: 4 },
    ]);
    assert.deepEqual(getLineCells('diag-main'), [
      { row: 0, col: 0 },
      { row: 1, col: 1 },
      { row: 2, col: 2 },
      { row: 3, col: 3 },
      { row: 4, col: 4 },
    ]);
    assert.deepEqual(getLineCells('diag-anti'), [
      { row: 0, col: 4 },
      { row: 1, col: 3 },
      { row: 2, col: 2 },
      { row: 3, col: 1 },
      { row: 4, col: 0 },
    ]);
  });

  it('formatDuration formats seconds into zero-padded mm:ss safely', () => {
    assert.equal(formatDuration(0), '00:00');
    assert.equal(formatDuration(-15), '00:00');
    assert.equal(formatDuration(9.9), '00:09');
    assert.equal(formatDuration(65), '01:05');
    assert.equal(formatDuration(605), '10:05');
  });

  it('provides board theme and Elo rank helper utilities', () => {
    assert.equal(sanitizeBoardThemeId('bot_matrix'), 'bot_matrix');
    assert.equal(sanitizeBoardThemeId('nope'), 'classic_arcade');

    const unlocked = computeUnlockedThemesFromAchievements(['first_win', 'streak_3']);
    assert.ok(unlocked.includes('paper_dabber'));
    assert.ok(unlocked.includes('retro_casino'));
    assert.equal(unlocked.includes('cyber_gold'), false);

    assert.equal(isThemeUnlockedForPlayer('classic_arcade', []), true);
    assert.equal(isThemeUnlockedForPlayer('neon_arcade', []), true);
    assert.equal(isThemeUnlockedForPlayer('cyber_gold', unlocked), false);

    const merged = mergeUnlockedThemes(['bad', 'cyber_gold'], ['paper_dabber']);
    assert.ok(merged.includes('cyber_gold') && merged.includes('paper_dabber'));

    assert.equal(getRankTier(0), 'bronze');
    assert.equal(getRankTier(999), 'bronze');
    assert.equal(getRankTier(1000), 'silver');
    assert.equal(getRankTier(1999), 'silver');
    assert.equal(getRankTier(2000), 'gold');
    assert.equal(getRankTier(3500), 'diamond');
    assert.equal(getRankTier(5500), 'legend');

    const prog = getNextRankRangeProgress(1500);
    assert.equal(prog.current.tier, 'silver');
    assert.equal(prog.next.tier, 'gold');
    assert.equal(prog.pointsNeeded, 500);
    assert.equal(prog.progress, 0.5);
  });
});

describe('@bingo/contracts schemas', () => {
  it('validates and normalizes RoomIdSchema', () => {
    assert.equal(RoomIdSchema.parse('  ab23cd  '), 'AB23CD');
    assert.equal(RoomIdSchema.safeParse('AB01CD').success, false);
    assert.equal(RoomIdSchema.safeParse('ABCDE').success, false);
    assert.equal(RoomIdSchema.safeParse('ABCDEFG').success, false);
  });

  it('validates common primitive schemas and enums', () => {
    assert.equal(TurnDurationSecondsSchema.safeParse(15).success, true);
    assert.equal(TurnDurationSecondsSchema.safeParse(25).success, false);
    assert.equal(BingoNumberSchema.safeParse(1).success, true);
    assert.equal(BingoNumberSchema.safeParse(25).success, true);
    assert.equal(BingoNumberSchema.safeParse(0).success, false);
    assert.equal(BingoNumberSchema.safeParse(26).success, false);
    assert.equal(PlayerIdSchema.safeParse('abc').success, false);
    assert.equal(PlayerIdSchema.safeParse('guest_123').success, true);
    assert.equal(PlayerNameSchema.safeParse('   ').success, false);
    assert.equal(PlayerNameSchema.safeParse('A'.repeat(21)).success, false);
    assert.equal(PlayerNameSchema.safeParse('  Alice  ').data, 'Alice');
    assert.equal(EmoteIdSchema.safeParse('fire').success, true);
    assert.equal(EmoteIdSchema.safeParse('unknown').success, false);
    assert.equal(QuickChatIdSchema.safeParse('no_mercy').success, true);
    assert.equal(QuickChatIdSchema.safeParse('bad_chat').success, false);
    assert.equal(AvatarIconIdSchema.safeParse('crown').success, true);
    assert.equal(AvatarIconIdSchema.safeParse('ninja').success, false);
    assert.equal(GameModeSchema.safeParse('quickplay').success, true);
    assert.equal(LeaderboardSortSchema.safeParse('fastest').success, true);
    assert.equal(RankedLeaderboardSortSchema.safeParse('elo').success, true);
    assert.equal(RankTierSchema.safeParse('diamond').success, true);
    assert.equal(BoardThemeIdSchema.safeParse('retro_casino').success, true);
    assert.equal(LineIdSchema.safeParse('diag-anti').success, true);
    assert.equal(CellCoordSchema.safeParse({ row: 0, col: 4 }).success, true);
    assert.equal(CellCoordSchema.safeParse({ row: 5, col: 0 }).success, false);
    assert.equal(BoardSchema.safeParse(VALID_BOARD).success, true);
    assert.equal(BoardSchema.safeParse(VALID_BOARD.slice(0, 4)).success, false);
  });

  it('validates room, game, match, profile, social, leaderboard, and socket schemas', () => {
    const p1 = {
      id: 'player_1',
      name: 'Alice',
      avatarColor: '#FF5A5F',
      avatarIcon: 'crown',
      connected: true,
      isHost: true,
    };
    const p2 = {
      id: 'player_2',
      name: 'Bob',
      avatarColor: '#3B82F6',
      connected: true,
      isHost: false,
    };
    assert.equal(PlayerPublicSchema.parse(p1).isBot, false);
    assert.equal(PlayerPublicSchema.parse(p1).boardReady, false);

    assert.equal(
      RoomStateSchema.safeParse({
        roomId: 'AB23CD',
        status: 'ready',
        hostId: p1.id,
        players: [p1, p2],
        currentTurnPlayerId: null,
        calledNumbers: [],
        lastNumber: null,
        lastCalledByPlayerId: null,
        startedAt: null,
        endedAt: null,
      }).success,
      true
    );

    assert.equal(
      GamePersonalStateSchema.safeParse({
        roomId: 'AB23CD',
        status: 'playing',
        players: [p1, p2],
        turnDeadlineAt: new Date().toISOString(),
        currentTurnPlayerId: p1.id,
        firstTurnPlayerId: p1.id,
        calledNumbers: [5],
        lastNumber: 5,
        lastCalledByPlayerId: p1.id,
        startedAt: new Date().toISOString(),
        myBoard: VALID_BOARD,
        myCompletedLines: [],
        myBingoCount: 0,
        myNewlyCompletedLines: [],
        totalMoves: 1,
      }).success,
      true
    );

    assert.equal(
      MatchRecordSchema.safeParse({
        id: 'm1',
        roomCode: 'AB23CD',
        player1Id: p1.id,
        player1Name: p1.name,
        player1AvatarColor: p1.avatarColor,
        player2Id: p2.id,
        player2Name: p2.name,
        player2AvatarColor: p2.avatarColor,
        winnerId: p1.id,
        winnerName: p1.name,
        resultType: 'win',
        simultaneousBingo: false,
        totalMoves: 15,
        startedAt: new Date().toISOString(),
        endedAt: new Date().toISOString(),
        durationSeconds: 42,
      }).success,
      true
    );

    const baseEntry = {
      playerId: p1.id,
      displayName: p1.name,
      avatarColor: p1.avatarColor,
      isGuest: false,
      isBot: false,
      gamesPlayed: 5,
      wins: 4,
      losses: 1,
      winRate: 80,
      currentStreak: 2,
      bestStreak: 3,
      fastestWinSeconds: 38,
    };
    assert.equal(LeaderboardEntrySchema.safeParse(baseEntry).success, true);
    assert.equal(
      RankedLeaderboardEntrySchema.safeParse({
        ...baseEntry,
        eloRating: 1320,
        peakEloRating: 1350,
        rankTier: 'gold',
        isOnline: true,
      }).success,
      true
    );

    assert.equal(
      PlayerThemeProfileSchema.safeParse({
        playerId: p1.id,
        selectedBoardTheme: 'neon_arcade',
        unlockedBoardThemes: ['classic_arcade', 'neon_arcade'],
        achievements: ['first_win'],
      }).success,
      true
    );

    assert.equal(
      PlayerFullProfileSchema.safeParse({
        playerId: p1.id,
        stats: {
          playerId: p1.id,
          gamesPlayed: 5,
          wins: 4,
          losses: 1,
          winRate: 80,
          fastestWinSeconds: 38,
          averageDurationSeconds: 45,
        },
        eloRating: 1320,
        peakEloRating: 1350,
        rankTier: 'gold',
        selectedBoardTheme: 'paper_dabber',
        unlockedBoardThemes: ['classic_arcade', 'neon_arcade', 'paper_dabber'],
      }).success,
      true
    );

    assert.equal(
      SocialGraphSchema.safeParse({
        friends: [
          {
            playerId: p2.id,
            displayName: p2.name,
            avatarColor: p2.avatarColor,
            eloRating: 1000,
            rankTier: 'bronze',
            wins: 1,
            gamesPlayed: 2,
            isFriend: true,
            isOnline: true,
          },
        ],
        recentOpponents: [],
      }).success,
      true
    );

    assert.equal(RoomCreatePayloadSchema.safeParse({ playerId: 'player_1', playerName: 'Alice', avatarIcon: 'rocket' }).success, true);
    assert.equal(RoomJoinPayloadSchema.safeParse({ roomId: 'ab23cd', playerId: 'player_2', playerName: 'Bob' }).success, true);
    assert.equal(RoomSwapCellsPayloadSchema.safeParse({ roomId: 'AB23CD', playerId: 'player_1', from: { row: 0, col: 0 }, to: { row: 1, col: 1 } }).success, true);
    assert.equal(RoomSetReadyPayloadSchema.safeParse({ roomId: 'AB23CD', playerId: 'player_1', ready: true }).success, true);
    assert.equal(RoomSetTurnTimerPayloadSchema.safeParse({ roomId: 'AB23CD', playerId: 'player_1', turnDurationSeconds: 30 }).success, true);
    assert.equal(RoomSendChatPayloadSchema.safeParse({ roomId: 'AB23CD', playerId: 'player_1', chatId: 'ready' }).success, true);
    assert.equal(GameSelectNumberPayloadSchema.safeParse({ roomId: 'AB23CD', playerId: 'player_1', number: 12 }).success, true);
    assert.equal(GameSendEmotePayloadSchema.safeParse({ roomId: 'AB23CD', playerId: 'player_1', emoteId: 'gg' }).success, true);
    assert.equal(BotCreatePayloadSchema.safeParse({ playerId: 'player_1', playerName: 'Alice', difficulty: 'hard' }).success, true);
    assert.equal(QueueJoinPayloadSchema.safeParse({ playerId: 'player_1', playerName: 'Alice', avatarIcon: 'dice' }).success, true);
    assert.equal(
      QueueMatchedPayloadSchema.safeParse({
        roomId: 'AB23CD',
        opponentName: 'Bob',
        opponentColor: '#3B82F6',
        opponentIcon: 'star',
        startsAt: new Date().toISOString(),
        countdownSeconds: 5,
      }).success,
      true
    );
    assert.equal(
      QueueMatchCancelledPayloadSchema.safeParse({
        roomId: 'AB23CD',
        reason: 'Opponent left',
        requeued: true,
      }).success,
      true
    );
    assert.equal(
      RoomChatBroadcastSchema.safeParse({
        id: 'c1',
        roomId: 'AB23CD',
        senderId: p1.id,
        senderName: p1.name,
        senderColor: p1.avatarColor,
        senderIcon: 'crown',
        chatId: 'ready',
        text: 'Ready?',
        sentAt: new Date().toISOString(),
      }).success,
      true
    );
    assert.equal(
      PlayerConnectionChangedSchema.safeParse({
        roomId: 'AB23CD',
        playerId: p1.id,
        connected: false,
        forfeitDeadlineAt: null,
      }).success,
      true
    );
    assert.equal(PresenceRegisterPayloadSchema.safeParse({ playerId: p1.id }).success, true);
    assert.equal(PresenceUpdatedPayloadSchema.safeParse({ playerId: p1.id, online: true }).success, true);
    assert.equal(
      InviteSendPayloadSchema.safeParse({
        fromPlayerId: p1.id,
        fromPlayerName: p1.name,
        toPlayerId: p2.id,
        kind: 'rematch',
      }).success,
      true
    );
    assert.equal(
      InviteReceivedPayloadSchema.safeParse({
        roomId: 'AB23CD',
        fromPlayerId: p1.id,
        fromPlayerName: p1.name,
        fromAvatarColor: p1.avatarColor,
        kind: 'room',
        sentAt: new Date().toISOString(),
      }).success,
      true
    );
    assert.equal(
      InviteDeclinePayloadSchema.safeParse({
        roomId: 'AB23CD',
        fromPlayerId: p2.id,
        toPlayerId: p1.id,
      }).success,
      true
    );
    assert.equal(
      InviteDeclinedPayloadSchema.safeParse({
        roomId: 'AB23CD',
        declinerName: 'Bob',
      }).success,
      true
    );
    assert.equal(RoomCreateAckSchema.safeParse({ ok: false, error: { code: 'ERR', message: 'fail' } }).success, true);
    assert.equal(RoomJoinAckSchema.safeParse({ ok: false, error: { code: 'ERR', message: 'fail' } }).success, true);
    assert.equal(QueueJoinAckSchema.safeParse({ ok: true, status: 'searching' }).success, true);
  });

  it('validates all ts-rest bingoContract routes and query transforms', () => {
    assert.equal(bingoContract.health.path, '/api/health');
    assert.equal(bingoContract.getHistory.path, '/api/history');
    assert.equal(bingoContract.getMatchById.path, '/api/history/:id');
    assert.equal(bingoContract.getPlayerStats.path, '/api/stats/:playerId');
    assert.equal(bingoContract.getLeaderboard.path, '/api/leaderboard');
    assert.equal(bingoContract.getRankedLeaderboard.path, '/api/leaderboard/ranked');
    assert.equal(bingoContract.getPlayerProfile.path, '/api/players/:playerId/profile');
    assert.equal(bingoContract.getPlayerThemes.path, '/api/players/:playerId/themes');
    assert.equal(bingoContract.selectPlayerTheme.path, '/api/players/:playerId/themes');
    assert.equal(bingoContract.getPlayerSocial.path, '/api/players/:playerId/social');
    assert.equal(bingoContract.addFriend.path, '/api/players/:playerId/friends');
    assert.equal(bingoContract.removeFriend.path, '/api/players/:playerId/friends/:friendId');
    assert.equal(bingoContract.savePushToken.path, '/api/players/:playerId/push-token');

    const historyQuery = bingoContract.getHistory.query.parse({ limit: '25' });
    assert.equal(historyQuery.limit, 25);

    const rankedQuery = bingoContract.getRankedLeaderboard.query.parse({ includeBots: 'true' });
    assert.equal(rankedQuery.sortBy, 'elo');
    assert.equal(rankedQuery.limit, 25);
    assert.equal(rankedQuery.includeBots, true);
  });
});
