import { randomUUID } from 'node:crypto';
import { and, asc, desc, eq, inArray, or, sql as sqlExpr } from 'drizzle-orm';
import {
  BoardThemeId,
  DEFAULT_BOARD_THEME_ID,
  DEFAULT_ELO_RATING,
  DEFAULT_TURN_DURATION_SECONDS,
  FREE_BOARD_THEME_IDS,
  FriendRequestStatus,
  LeaderboardEntry,
  LeaderboardSort,
  MatchRecord,
  PLAYER_TAG_ALPHABET,
  PLAYER_TAG_LENGTH,
  RankTier,
  RankedLeaderboardEntry,
  RankedLeaderboardSort,
  SocialPlayerSummary,
  TurnDurationSeconds,
  computeUnlockedThemesFromAchievements,
  generateDeterministicPlayerTag,
  getRankTier,
  mergeUnlockedThemes,
  normalizePlayerTag,
  sanitizeBoardThemeId,
} from '@bingo/contracts';
import { BingoDatabase, createDrizzleClient } from '../db';
import { MatchDbRow, friendRequests, matches, playerFriends, players } from '../db/schema';
import { calculateEloResult } from '../utils/elo';
import { computeLeaderboardFromMatches, computePlayerStats, hasDoubleStrike } from '../utils/stats';

export type StorageMode = 'supabase' | 'memory';
export type { RankedLeaderboardEntry, RankedLeaderboardSort, SocialPlayerSummary };

export interface ListMatchesOptions {
  playerId?: string;
  limit: number;
}

export interface LeaderboardOptions {
  sortBy: LeaderboardSort;
  limit: number;
  includeBots: boolean;
}

export interface RankedLeaderboardOptions {
  sortBy: RankedLeaderboardSort;
  limit: number;
  includeBots: boolean;
}

export interface PlayerThemeState {
  selectedBoardTheme: BoardThemeId;
  unlockedBoardThemes: BoardThemeId[];
}

export interface PlayerRatingState {
  eloRating: number;
  peakEloRating: number;
  rankTier: RankTier;
}

export interface PlayerIdentityRecord {
  playerId: string;
  playerTag: string;
  displayName: string;
  avatarColor: string;
  isGuest: boolean;
  isBot: boolean;
  eloRating: number;
  peakEloRating: number;
  selectedBoardTheme: BoardThemeId;
  unlockedBoardThemes: BoardThemeId[];
}

export interface RawFriendRequestRow {
  id: string;
  senderId: string;
  receiverId: string;
  status: FriendRequestStatus;
  createdAt: string;
  updatedAt: string;
}

export interface PlayerSocialSummaryRaw {
  playerTag: string;
  displayName: string;
  avatarColor: string;
  eloRating: number;
  wins: number;
  gamesPlayed: number;
}

export interface MatchRepository {
  readonly mode: StorageMode;
  saveMatch(match: MatchRecord): Promise<void>;
  listMatches(options: ListMatchesOptions): Promise<MatchRecord[]>;
  getMatchById(id: string): Promise<MatchRecord | null>;
  getLeaderboard(options: LeaderboardOptions): Promise<LeaderboardEntry[]>;
  getRankedLeaderboard(options: RankedLeaderboardOptions): Promise<RankedLeaderboardEntry[]>;
  getPlayerThemes(playerId: string): Promise<PlayerThemeState>;
  savePlayerThemes(
    playerId: string,
    state: {
      selectedBoardTheme: BoardThemeId;
      unlockedBoardThemes: BoardThemeId[];
      displayName?: string;
    }
  ): Promise<PlayerThemeState>;
  getPlayerRating(playerId: string): Promise<PlayerRatingState>;
  getOrAssignPlayerTag(playerId: string): Promise<string>;
  findPlayerByTag(tag: string): Promise<PlayerIdentityRecord | null>;
  getPlayerRecord(playerId: string): Promise<PlayerIdentityRecord | null>;
  getPushToken(playerId: string): Promise<string | null>;
  savePushToken(playerId: string, pushToken: string | null, displayName?: string): Promise<void>;
  getFriendIds(playerId: string): Promise<string[]>;
  addFriend(playerId: string, friendId: string): Promise<void>;
  removeFriend(playerId: string, friendId: string): Promise<void>;
  listFriendRequests(playerId: string): Promise<RawFriendRequestRow[]>;
  createOrUpdateFriendRequest(
    senderId: string,
    receiverId: string
  ): Promise<{ request: RawFriendRequestRow; autoAccepted: boolean; alreadyPending?: boolean }>;
  respondFriendRequest(
    playerId: string,
    requestId: string,
    action: 'accept' | 'decline'
  ): Promise<RawFriendRequestRow | null>;
  cancelFriendRequest(playerId: string, requestId: string): Promise<RawFriendRequestRow | null>;
  getPlayerSocialSummaries(playerIds: string[]): Promise<Map<string, PlayerSocialSummaryRaw>>;
  close?(): Promise<void>;
}

function generateRandomTag(): string {
  let tag = '';
  for (let i = 0; i < PLAYER_TAG_LENGTH; i++) {
    tag += PLAYER_TAG_ALPHABET[Math.floor(Math.random() * PLAYER_TAG_ALPHABET.length)];
  }
  return tag;
}

function normalizeTurnDuration(value: number): TurnDurationSeconds {
  if (value === 15 || value === 20 || value === 30) {
    return value;
  }
  return DEFAULT_TURN_DURATION_SECONDS;
}

function toDomainMatch(row: MatchDbRow): MatchRecord {
  return {
    id: row.id,
    roomCode: row.roomCode,
    gameMode: row.gameMode,
    botDifficulty: row.botDifficulty ?? null,
    turnDurationSeconds: normalizeTurnDuration(row.turnDurationSeconds),
    player1Id: row.player1Id,
    player1Name: row.player1Name,
    player1AvatarColor: row.player1AvatarColor,
    player1IsBot: row.player1IsBot,
    player1BingoCount: row.player1BingoCount,
    player2Id: row.player2Id,
    player2Name: row.player2Name,
    player2AvatarColor: row.player2AvatarColor,
    player2IsBot: row.player2IsBot,
    player2BingoCount: row.player2BingoCount,
    winnerId: row.winnerId,
    winnerName: row.winnerName,
    resultType: row.resultType,
    simultaneousBingo: row.simultaneousBingo,
    totalMoves: row.totalMoves,
    calledNumbers: Array.isArray(row.calledNumbers) ? row.calledNumbers : [],
    player1Board: row.player1Board ?? null,
    player2Board: row.player2Board ?? null,
    startedAt: row.startedAt.toISOString(),
    endedAt: row.endedAt.toISOString(),
    durationSeconds: row.durationSeconds,
  };
}

export class DrizzleMatchRepository implements MatchRepository {
  readonly mode = 'supabase' as const;
  private readonly db: BingoDatabase;
  private readonly closeSql: () => Promise<void>;

  constructor(databaseUrl: string) {
    const { db, sql } = createDrizzleClient(databaseUrl);
    this.db = db;
    this.closeSql = () => sql.end({ timeout: 5 });
  }

  async saveMatch(match: MatchRecord): Promise<void> {
    await this.db.transaction(async (tx) => {
      const participants = [
        {
          id: match.player1Id,
          displayName: match.player1Name,
          avatarColor: match.player1AvatarColor,
          isBot: match.player1IsBot,
          isWinner: match.winnerId === match.player1Id,
        },
        {
          id: match.player2Id,
          displayName: match.player2Name,
          avatarColor: match.player2AvatarColor,
          isBot: match.player2IsBot,
          isWinner: match.winnerId === match.player2Id,
        },
      ];

      // Read current ratings so PvP matches compute accurate Elo updates
      const existingRows = await tx
        .select({
          id: players.id,
          playerTag: players.playerTag,
          gamesPlayed: players.gamesPlayed,
          wins: players.wins,
          currentStreak: players.currentStreak,
          bestStreak: players.bestStreak,
          fastestWinSeconds: players.fastestWinSeconds,
          unlockedBoardThemes: players.unlockedBoardThemes,
          eloRating: players.eloRating,
          peakEloRating: players.peakEloRating,
        })
        .from(players)
        .where(inArray(players.id, [match.player1Id, match.player2Id]));

      const existingMap = new Map(existingRows.map((r) => [r.id, r]));

      const isPvpMatch =
        match.gameMode !== 'bot' && !match.player1IsBot && !match.player2IsBot;
      const winnerParticipant = participants.find((p) => p.isWinner)!;
      const loserParticipant = participants.find((p) => !p.isWinner)!;
      const winnerPrevElo =
        existingMap.get(winnerParticipant.id)?.eloRating ?? DEFAULT_ELO_RATING;
      const loserPrevElo =
        existingMap.get(loserParticipant.id)?.eloRating ?? DEFAULT_ELO_RATING;
      const winnerBingoCount =
        winnerParticipant.id === match.player1Id
          ? match.player1BingoCount
          : match.player2BingoCount;
      const loserBingoCount =
        loserParticipant.id === match.player1Id
          ? match.player1BingoCount
          : match.player2BingoCount;
      const eloOutcome = isPvpMatch
        ? calculateEloResult(winnerPrevElo, loserPrevElo, {
            durationSeconds: match.durationSeconds,
            totalMoves: match.totalMoves,
            winnerBingoCount,
            loserBingoCount,
            simultaneousBingo: match.simultaneousBingo,
            resultType: match.resultType,
          })
        : null;

      for (const p of participants) {
        const isGuest = !p.isBot && p.id.startsWith('guest_');
        const nextFastest = p.isWinner ? match.durationSeconds : null;
        const existingRow = existingMap.get(p.id);

        const nextGamesPlayed = (existingRow?.gamesPlayed ?? 0) + 1;
        const nextWins = (existingRow?.wins ?? 0) + (p.isWinner ? 1 : 0);
        const nextCurrentStreak = p.isWinner ? (existingRow?.currentStreak ?? 0) + 1 : 0;
        const nextBestStreak = Math.max(existingRow?.bestStreak ?? 0, nextCurrentStreak);
        const prevFastest = existingRow?.fastestWinSeconds ?? null;
        const updatedFastest = p.isWinner
          ? prevFastest === null
            ? match.durationSeconds
            : Math.min(prevFastest, match.durationSeconds)
          : prevFastest;

        const nextElo = eloOutcome
          ? p.isWinner
            ? eloOutcome.winnerNextElo
            : eloOutcome.loserNextElo
          : existingRow?.eloRating ?? DEFAULT_ELO_RATING;
        const nextPeakElo = Math.max(existingRow?.peakEloRating ?? DEFAULT_ELO_RATING, nextElo);

        const earnedThemes = new Set<BoardThemeId>(
          mergeUnlockedThemes(existingRow?.unlockedBoardThemes)
        );
        if (nextWins >= 1) earnedThemes.add('paper_dabber');
        if (updatedFastest !== null && updatedFastest < 60) earnedThemes.add('ocean_glass');
        if (nextBestStreak >= 3) earnedThemes.add('retro_casino');
        if (nextBestStreak >= 5) earnedThemes.add('cyber_gold');
        if (nextGamesPlayed >= 10) earnedThemes.add('marble_royal');
        if (p.isWinner && match.simultaneousBingo) earnedThemes.add('inferno_clutch');
        if (p.isWinner && match.gameMode === 'bot' && match.botDifficulty === 'hard') {
          earnedThemes.add('bot_matrix');
        }
        const playerBoard = p.id === match.player1Id ? match.player1Board : match.player2Board;
        if (hasDoubleStrike(playerBoard, match.calledNumbers)) {
          earnedThemes.add('amethyst_prism');
        }
        const mergedThemes = Array.from(earnedThemes);

        await tx
          .insert(players)
          .values({
            id: p.id,
            playerTag: existingRow?.playerTag ?? generateDeterministicPlayerTag(p.id),
            displayName: p.displayName,
            avatarColor: p.avatarColor,
            selectedBoardTheme: DEFAULT_BOARD_THEME_ID,
            unlockedBoardThemes: mergedThemes,
            eloRating: nextElo,
            peakEloRating: nextPeakElo,
            isGuest,
            isBot: p.isBot,
            gamesPlayed: 1,
            wins: p.isWinner ? 1 : 0,
            losses: p.isWinner ? 0 : 1,
            currentStreak: p.isWinner ? 1 : 0,
            bestStreak: p.isWinner ? 1 : 0,
            fastestWinSeconds: nextFastest,
            updatedAt: new Date(match.endedAt),
          })
          .onConflictDoUpdate({
            target: players.id,
            set: {
              playerTag: existingRow?.playerTag ?? generateDeterministicPlayerTag(p.id),
              displayName: p.displayName,
              avatarColor: p.avatarColor,
              unlockedBoardThemes: mergedThemes,
              eloRating: nextElo,
              peakEloRating: nextPeakElo,
              isGuest,
              isBot: p.isBot,
              gamesPlayed: sqlExpr`${players.gamesPlayed} + 1`,
              wins: sqlExpr`${players.wins} + ${p.isWinner ? 1 : 0}`,
              losses: sqlExpr`${players.losses} + ${p.isWinner ? 0 : 1}`,
              currentStreak: p.isWinner
                ? sqlExpr`${players.currentStreak} + 1`
                : 0,
              bestStreak: p.isWinner
                ? sqlExpr`GREATEST(${players.bestStreak}, ${players.currentStreak} + 1)`
                : players.bestStreak,
              fastestWinSeconds: p.isWinner
                ? sqlExpr`CASE WHEN ${players.fastestWinSeconds} IS NULL THEN ${match.durationSeconds} ELSE LEAST(${players.fastestWinSeconds}, ${match.durationSeconds}) END`
                : players.fastestWinSeconds,
              updatedAt: new Date(match.endedAt),
            },
          });
      }

      await tx.insert(matches).values({
        id: match.id,
        roomCode: match.roomCode,
        gameMode: match.gameMode,
        botDifficulty: match.botDifficulty,
        turnDurationSeconds: match.turnDurationSeconds,
        player1Id: match.player1Id,
        player1Name: match.player1Name,
        player1AvatarColor: match.player1AvatarColor,
        player1IsBot: match.player1IsBot,
        player1BingoCount: match.player1BingoCount,
        player2Id: match.player2Id,
        player2Name: match.player2Name,
        player2AvatarColor: match.player2AvatarColor,
        player2IsBot: match.player2IsBot,
        player2BingoCount: match.player2BingoCount,
        winnerId: match.winnerId,
        winnerName: match.winnerName,
        resultType: match.resultType,
        simultaneousBingo: match.simultaneousBingo,
        totalMoves: match.totalMoves,
        calledNumbers: match.calledNumbers,
        player1Board: match.player1Board,
        player2Board: match.player2Board,
        startedAt: new Date(match.startedAt),
        endedAt: new Date(match.endedAt),
        durationSeconds: match.durationSeconds,
      });
    });
  }

  async listMatches(options: ListMatchesOptions): Promise<MatchRecord[]> {
    const baseQuery = this.db.select().from(matches);
    const filtered = options.playerId
      ? baseQuery.where(
          or(
            eq(matches.player1Id, options.playerId),
            eq(matches.player2Id, options.playerId)
          )
        )
      : baseQuery;

    const rows = await filtered.orderBy(desc(matches.endedAt)).limit(options.limit);
    return rows.map(toDomainMatch);
  }

  async getMatchById(id: string): Promise<MatchRecord | null> {
    const [row] = await this.db
      .select()
      .from(matches)
      .where(eq(matches.id, id))
      .limit(1);
    return row ? toDomainMatch(row) : null;
  }

  async getLeaderboard(options: LeaderboardOptions): Promise<LeaderboardEntry[]> {
    const ranked = await this.getRankedLeaderboard(options);
    return ranked.map(({ eloRating: _e, peakEloRating: _p, rankTier: _r, ...rest }) => rest);
  }

  async getRankedLeaderboard(
    options: RankedLeaderboardOptions
  ): Promise<RankedLeaderboardEntry[]> {
    const baseQuery = this.db.select().from(players);
    const filtered = options.includeBots
      ? baseQuery
      : baseQuery.where(eq(players.isBot, false));

    const orderClauses =
      options.sortBy === 'elo'
        ? [desc(players.eloRating), desc(players.wins)]
        : options.sortBy === 'streak'
        ? [desc(players.bestStreak), desc(players.wins)]
        : options.sortBy === 'fastest'
        ? [
            sqlExpr`${players.fastestWinSeconds} ASC NULLS LAST`,
            desc(players.wins),
            asc(players.displayName),
          ]
        : [desc(players.wins), desc(players.eloRating)];

    const rows = await filtered.orderBy(...orderClauses).limit(options.limit);

    return rows.map((row) => ({
      playerId: row.id,
      playerTag: row.playerTag ?? generateDeterministicPlayerTag(row.id),
      displayName: row.displayName,
      avatarColor: row.avatarColor,
      isGuest: row.isGuest,
      isBot: row.isBot,
      gamesPlayed: row.gamesPlayed,
      wins: row.wins,
      losses: row.losses,
      winRate: row.gamesPlayed > 0 ? Math.round((row.wins / row.gamesPlayed) * 100) : 0,
      currentStreak: row.currentStreak,
      bestStreak: row.bestStreak,
      fastestWinSeconds: row.fastestWinSeconds ?? null,
      eloRating: row.eloRating,
      peakEloRating: row.peakEloRating,
      rankTier: getRankTier(row.eloRating),
    }));
  }

  async getPlayerThemes(playerId: string): Promise<PlayerThemeState> {
    const [row] = await this.db
      .select({
        selectedBoardTheme: players.selectedBoardTheme,
        unlockedBoardThemes: players.unlockedBoardThemes,
      })
      .from(players)
      .where(eq(players.id, playerId))
      .limit(1);

    if (!row) {
      return {
        selectedBoardTheme: DEFAULT_BOARD_THEME_ID,
        unlockedBoardThemes: [...FREE_BOARD_THEME_IDS],
      };
    }

    return {
      selectedBoardTheme: sanitizeBoardThemeId(row.selectedBoardTheme),
      unlockedBoardThemes: mergeUnlockedThemes(row.unlockedBoardThemes),
    };
  }

  async savePlayerThemes(
    playerId: string,
    state: {
      selectedBoardTheme: BoardThemeId;
      unlockedBoardThemes: BoardThemeId[];
      displayName?: string;
    }
  ): Promise<PlayerThemeState> {
    const safeSelected = sanitizeBoardThemeId(state.selectedBoardTheme);
    const mergedUnlocked = mergeUnlockedThemes(state.unlockedBoardThemes);
    const isGuest = playerId.startsWith('guest_');

    await this.db
      .insert(players)
      .values({
        id: playerId,
        displayName:
          state.displayName?.trim() ||
          (isGuest ? `Player${playerId.slice(-4).toUpperCase()}` : 'Player'),
        selectedBoardTheme: safeSelected,
        unlockedBoardThemes: mergedUnlocked,
        isGuest,
        isBot: playerId.startsWith('bot_'),
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: players.id,
        set: {
          selectedBoardTheme: safeSelected,
          unlockedBoardThemes: mergedUnlocked,
          updatedAt: new Date(),
        },
      });

    return {
      selectedBoardTheme: safeSelected,
      unlockedBoardThemes: mergedUnlocked,
    };
  }

  async getPlayerRating(playerId: string): Promise<PlayerRatingState> {
    const [row] = await this.db
      .select({
        eloRating: players.eloRating,
        peakEloRating: players.peakEloRating,
      })
      .from(players)
      .where(eq(players.id, playerId))
      .limit(1);

    const eloRating = row?.eloRating ?? DEFAULT_ELO_RATING;
    const peakEloRating = row?.peakEloRating ?? eloRating;
    return { eloRating, peakEloRating, rankTier: getRankTier(eloRating) };
  }

  async getOrAssignPlayerTag(playerId: string): Promise<string> {
    const [row] = await this.db
      .select({ playerTag: players.playerTag })
      .from(players)
      .where(eq(players.id, playerId))
      .limit(1);

    if (row?.playerTag) {
      return row.playerTag;
    }

    const candidates = [
      generateDeterministicPlayerTag(playerId),
      generateRandomTag(),
      generateRandomTag(),
      generateRandomTag(),
    ];

    for (const candidate of candidates) {
      const [taken] = await this.db
        .select({ id: players.id })
        .from(players)
        .where(eq(players.playerTag, candidate))
        .limit(1);
      if (taken && taken.id !== playerId) continue;

      if (row) {
        await this.db
          .update(players)
          .set({ playerTag: candidate, updatedAt: new Date() })
          .where(eq(players.id, playerId));
      } else {
        const isGuest = playerId.startsWith('guest_');
        await this.db
          .insert(players)
          .values({
            id: playerId,
            playerTag: candidate,
            displayName: isGuest ? `Player${playerId.slice(-4).toUpperCase()}` : 'Player',
            isGuest,
            isBot: playerId.startsWith('bot_'),
            updatedAt: new Date(),
          })
          .onConflictDoNothing();
      }
      return candidate;
    }

    return generateDeterministicPlayerTag(playerId);
  }

  async findPlayerByTag(tag: string): Promise<PlayerIdentityRecord | null> {
    const normalized = normalizePlayerTag(tag);
    if (!normalized) return null;

    const [row] = await this.db
      .select()
      .from(players)
      .where(eq(sqlExpr`UPPER(${players.playerTag})`, normalized))
      .limit(1);

    if (!row) return null;
    return {
      playerId: row.id,
      playerTag: row.playerTag ?? normalized,
      displayName: row.displayName,
      avatarColor: row.avatarColor,
      isGuest: row.isGuest,
      isBot: row.isBot,
      eloRating: row.eloRating,
      peakEloRating: row.peakEloRating,
      selectedBoardTheme: sanitizeBoardThemeId(row.selectedBoardTheme),
      unlockedBoardThemes: mergeUnlockedThemes(row.unlockedBoardThemes),
    };
  }

  async getPlayerRecord(playerId: string): Promise<PlayerIdentityRecord | null> {
    const [row] = await this.db
      .select()
      .from(players)
      .where(eq(players.id, playerId))
      .limit(1);

    if (!row) return null;
    const playerTag = row.playerTag ?? (await this.getOrAssignPlayerTag(playerId));
    return {
      playerId: row.id,
      playerTag,
      displayName: row.displayName,
      avatarColor: row.avatarColor,
      isGuest: row.isGuest,
      isBot: row.isBot,
      eloRating: row.eloRating,
      peakEloRating: row.peakEloRating,
      selectedBoardTheme: sanitizeBoardThemeId(row.selectedBoardTheme),
      unlockedBoardThemes: mergeUnlockedThemes(row.unlockedBoardThemes),
    };
  }

  async removeFriend(playerId: string, friendId: string): Promise<void> {
    await this.db
      .delete(playerFriends)
      .where(
        or(
          and(
            eq(playerFriends.playerId, playerId),
            eq(playerFriends.friendId, friendId)
          ),
          and(
            eq(playerFriends.playerId, friendId),
            eq(playerFriends.friendId, playerId)
          )
        )
      );
  }

  async listFriendRequests(playerId: string): Promise<RawFriendRequestRow[]> {
    const rows = await this.db
      .select()
      .from(friendRequests)
      .where(
        and(
          eq(friendRequests.status, 'pending'),
          or(
            eq(friendRequests.senderId, playerId),
            eq(friendRequests.receiverId, playerId)
          )
        )
      )
      .orderBy(desc(friendRequests.updatedAt));

    return rows.map((r) => ({
      id: r.id,
      senderId: r.senderId,
      receiverId: r.receiverId,
      status: r.status,
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
    }));
  }

  async createOrUpdateFriendRequest(
    senderId: string,
    receiverId: string
  ): Promise<{ request: RawFriendRequestRow; autoAccepted: boolean; alreadyPending?: boolean }> {
    return this.db.transaction(async (tx) => {
      // Check if receiver already sent a pending request -> auto-accept!
      const [reverse] = await tx
        .select()
        .from(friendRequests)
        .where(
          and(
            eq(friendRequests.senderId, receiverId),
            eq(friendRequests.receiverId, senderId),
            eq(friendRequests.status, 'pending')
          )
        )
        .limit(1);

      const now = new Date();
      if (reverse) {
        const [updated] = await tx
          .update(friendRequests)
          .set({ status: 'accepted', updatedAt: now })
          .where(eq(friendRequests.id, reverse.id))
          .returning();

        await tx
          .insert(playerFriends)
          .values([
            { playerId: senderId, friendId: receiverId },
            { playerId: receiverId, friendId: senderId },
          ])
          .onConflictDoNothing();

        return {
          autoAccepted: true,
          request: {
            id: updated.id,
            senderId: updated.senderId,
            receiverId: updated.receiverId,
            status: updated.status,
            createdAt: updated.createdAt.toISOString(),
            updatedAt: updated.updatedAt.toISOString(),
          },
        };
      }

      const [existing] = await tx
        .select()
        .from(friendRequests)
        .where(
          and(
            eq(friendRequests.senderId, senderId),
            eq(friendRequests.receiverId, receiverId)
          )
        )
        .limit(1);

      if (existing) {
        if (existing.status === 'pending') {
          return {
            autoAccepted: false,
            alreadyPending: true,
            request: {
              id: existing.id,
              senderId: existing.senderId,
              receiverId: existing.receiverId,
              status: existing.status,
              createdAt: existing.createdAt.toISOString(),
              updatedAt: existing.updatedAt.toISOString(),
            },
          };
        }
        const [reopened] = await tx
          .update(friendRequests)
          .set({ status: 'pending', updatedAt: now })
          .where(eq(friendRequests.id, existing.id))
          .returning();
        return {
          autoAccepted: false,
          request: {
            id: reopened.id,
            senderId: reopened.senderId,
            receiverId: reopened.receiverId,
            status: reopened.status,
            createdAt: reopened.createdAt.toISOString(),
            updatedAt: reopened.updatedAt.toISOString(),
          },
        };
      }

      const [inserted] = await tx
        .insert(friendRequests)
        .values({
          senderId,
          receiverId,
          status: 'pending',
          createdAt: now,
          updatedAt: now,
        })
        .returning();

      return {
        autoAccepted: false,
        request: {
          id: inserted.id,
          senderId: inserted.senderId,
          receiverId: inserted.receiverId,
          status: inserted.status,
          createdAt: inserted.createdAt.toISOString(),
          updatedAt: inserted.updatedAt.toISOString(),
        },
      };
    });
  }

  async respondFriendRequest(
    playerId: string,
    requestId: string,
    action: 'accept' | 'decline'
  ): Promise<RawFriendRequestRow | null> {
    return this.db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(friendRequests)
        .where(
          and(
            eq(friendRequests.id, requestId),
            eq(friendRequests.receiverId, playerId),
            eq(friendRequests.status, 'pending')
          )
        )
        .limit(1);

      if (!existing) return null;

      const status: FriendRequestStatus = action === 'accept' ? 'accepted' : 'declined';
      const [updated] = await tx
        .update(friendRequests)
        .set({ status, updatedAt: new Date() })
        .where(eq(friendRequests.id, requestId))
        .returning();

      if (action === 'accept') {
        await tx
          .insert(playerFriends)
          .values([
            { playerId: existing.senderId, friendId: existing.receiverId },
            { playerId: existing.receiverId, friendId: existing.senderId },
          ])
          .onConflictDoNothing();
      }

      return {
        id: updated.id,
        senderId: updated.senderId,
        receiverId: updated.receiverId,
        status: updated.status,
        createdAt: updated.createdAt.toISOString(),
        updatedAt: updated.updatedAt.toISOString(),
      };
    });
  }

  async cancelFriendRequest(
    playerId: string,
    requestId: string
  ): Promise<RawFriendRequestRow | null> {
    const [deleted] = await this.db
      .delete(friendRequests)
      .where(
        and(
          eq(friendRequests.id, requestId),
          eq(friendRequests.senderId, playerId),
          eq(friendRequests.status, 'pending')
        )
      )
      .returning();

    if (!deleted) return null;
    return {
      id: deleted.id,
      senderId: deleted.senderId,
      receiverId: deleted.receiverId,
      status: deleted.status,
      createdAt: deleted.createdAt.toISOString(),
      updatedAt: deleted.updatedAt.toISOString(),
    };
  }

  async getPushToken(playerId: string): Promise<string | null> {
    const [row] = await this.db
      .select({ pushToken: players.pushToken })
      .from(players)
      .where(eq(players.id, playerId))
      .limit(1);
    return row?.pushToken ?? null;
  }

  async savePushToken(
    playerId: string,
    pushToken: string | null,
    displayName?: string
  ): Promise<void> {
    const isGuest = playerId.startsWith('guest_');
    await this.db
      .insert(players)
      .values({
        id: playerId,
        displayName:
          displayName?.trim() ||
          (isGuest ? `Player${playerId.slice(-4).toUpperCase()}` : 'Player'),
        pushToken,
        isGuest,
        isBot: playerId.startsWith('bot_'),
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: players.id,
        set: {
          pushToken,
          updatedAt: new Date(),
        },
      });
  }

  async getFriendIds(playerId: string): Promise<string[]> {
    const rows = await this.db
      .select({ friendId: playerFriends.friendId })
      .from(playerFriends)
      .where(eq(playerFriends.playerId, playerId))
      .orderBy(desc(playerFriends.createdAt));
    return rows.map((r) => r.friendId);
  }

  async addFriend(playerId: string, friendId: string): Promise<void> {
    if (playerId === friendId) return;
    await this.db
      .insert(playerFriends)
      .values({ playerId, friendId })
      .onConflictDoNothing();
  }

  async getPlayerSocialSummaries(playerIds: string[]) {
    const map = new Map<string, PlayerSocialSummaryRaw>();
    if (playerIds.length === 0) return map;

    const rows = await this.db
      .select({
        id: players.id,
        playerTag: players.playerTag,
        displayName: players.displayName,
        avatarColor: players.avatarColor,
        eloRating: players.eloRating,
        wins: players.wins,
        gamesPlayed: players.gamesPlayed,
      })
      .from(players)
      .where(inArray(players.id, playerIds));

    for (const r of rows) {
      map.set(r.id, {
        playerTag: r.playerTag ?? generateDeterministicPlayerTag(r.id),
        displayName: r.displayName,
        avatarColor: r.avatarColor,
        eloRating: r.eloRating,
        wins: r.wins,
        gamesPlayed: r.gamesPlayed,
      });
    }
    return map;
  }

  async close(): Promise<void> {
    await this.closeSql();
  }
}

export class InMemoryMatchRepository implements MatchRepository {
  readonly mode = 'memory' as const;
  private readonly rows: MatchRecord[] = [];
  private readonly themes = new Map<string, PlayerThemeState>();
  private readonly ratings = new Map<string, { eloRating: number; peakEloRating: number }>();
  private readonly pushTokens = new Map<string, string | null>();
  private readonly friends = new Map<string, Set<string>>();
  private readonly tags = new Map<string, string>();
  private readonly profiles = new Map<
    string,
    { displayName: string; avatarColor: string; isGuest: boolean; isBot: boolean }
  >();
  private readonly friendRequests = new Map<string, RawFriendRequestRow>();

  async saveMatch(match: MatchRecord): Promise<void> {
    this.rows.unshift(match);
    this.profiles.set(match.player1Id, {
      displayName: match.player1Name,
      avatarColor: match.player1AvatarColor,
      isGuest: !match.player1IsBot && match.player1Id.startsWith('guest_'),
      isBot: match.player1IsBot,
    });
    this.profiles.set(match.player2Id, {
      displayName: match.player2Name,
      avatarColor: match.player2AvatarColor,
      isGuest: !match.player2IsBot && match.player2Id.startsWith('guest_'),
      isBot: match.player2IsBot,
    });
    if (!this.tags.has(match.player1Id)) {
      this.tags.set(match.player1Id, generateDeterministicPlayerTag(match.player1Id));
    }
    if (!this.tags.has(match.player2Id)) {
      this.tags.set(match.player2Id, generateDeterministicPlayerTag(match.player2Id));
    }

    // Update ELO for PvP matches
    if (match.gameMode !== 'bot' && !match.player1IsBot && !match.player2IsBot) {
      const loserId = match.winnerId === match.player1Id ? match.player2Id : match.player1Id;
      const winPrev = this.ratings.get(match.winnerId) ?? {
        eloRating: DEFAULT_ELO_RATING,
        peakEloRating: DEFAULT_ELO_RATING,
      };
      const losePrev = this.ratings.get(loserId) ?? {
        eloRating: DEFAULT_ELO_RATING,
        peakEloRating: DEFAULT_ELO_RATING,
      };
      const winnerBingoCount =
        match.winnerId === match.player1Id
          ? match.player1BingoCount
          : match.player2BingoCount;
      const loserBingoCount =
        loserId === match.player1Id
          ? match.player1BingoCount
          : match.player2BingoCount;
      const outcome = calculateEloResult(winPrev.eloRating, losePrev.eloRating, {
        durationSeconds: match.durationSeconds,
        totalMoves: match.totalMoves,
        winnerBingoCount,
        loserBingoCount,
        simultaneousBingo: match.simultaneousBingo,
        resultType: match.resultType,
      });
      this.ratings.set(match.winnerId, {
        eloRating: outcome.winnerNextElo,
        peakEloRating: Math.max(winPrev.peakEloRating, outcome.winnerNextElo),
      });
      this.ratings.set(loserId, {
        eloRating: outcome.loserNextElo,
        peakEloRating: Math.max(losePrev.peakEloRating, outcome.loserNextElo),
      });
    }

    for (const playerId of [match.player1Id, match.player2Id]) {
      const playerMatches = this.rows.filter(
        (m) => m.player1Id === playerId || m.player2Id === playerId
      );
      const stats = computePlayerStats(playerId, playerMatches);
      const existing = this.themes.get(playerId);
      const unlockedBoardThemes = mergeUnlockedThemes(
        existing?.unlockedBoardThemes,
        computeUnlockedThemesFromAchievements(stats.achievements)
      );
      this.themes.set(playerId, {
        selectedBoardTheme: existing?.selectedBoardTheme ?? DEFAULT_BOARD_THEME_ID,
        unlockedBoardThemes,
      });
    }
  }

  async listMatches(options: ListMatchesOptions): Promise<MatchRecord[]> {
    const filtered = options.playerId
      ? this.rows.filter(
          (m) => m.player1Id === options.playerId || m.player2Id === options.playerId
        )
      : this.rows;
    return filtered.slice(0, options.limit);
  }

  async getMatchById(id: string): Promise<MatchRecord | null> {
    return this.rows.find((m) => m.id === id) ?? null;
  }

  async getLeaderboard(options: LeaderboardOptions): Promise<LeaderboardEntry[]> {
    return computeLeaderboardFromMatches(this.rows, options);
  }

  async getRankedLeaderboard(
    options: RankedLeaderboardOptions
  ): Promise<RankedLeaderboardEntry[]> {
    const baseSort: LeaderboardSort = options.sortBy === 'elo' ? 'wins' : options.sortBy;
    const base = computeLeaderboardFromMatches(this.rows, {
      sortBy: baseSort,
      limit: 500,
      includeBots: options.includeBots,
    });
    const enriched: RankedLeaderboardEntry[] = base.map((entry) => {
      const rating = this.ratings.get(entry.playerId) ?? {
        eloRating: DEFAULT_ELO_RATING,
        peakEloRating: DEFAULT_ELO_RATING,
      };
      return {
        ...entry,
        eloRating: rating.eloRating,
        peakEloRating: rating.peakEloRating,
        rankTier: getRankTier(rating.eloRating),
      };
    });

    if (options.sortBy === 'elo') {
      enriched.sort((a, b) => b.eloRating - a.eloRating || b.wins - a.wins);
    }
    return enriched.slice(0, options.limit);
  }

  async getPlayerThemes(playerId: string): Promise<PlayerThemeState> {
    const existing = this.themes.get(playerId);
    if (!existing) {
      return {
        selectedBoardTheme: DEFAULT_BOARD_THEME_ID,
        unlockedBoardThemes: [...FREE_BOARD_THEME_IDS],
      };
    }
    return {
      selectedBoardTheme: sanitizeBoardThemeId(existing.selectedBoardTheme),
      unlockedBoardThemes: mergeUnlockedThemes(existing.unlockedBoardThemes),
    };
  }

  async savePlayerThemes(
    playerId: string,
    state: {
      selectedBoardTheme: BoardThemeId;
      unlockedBoardThemes: BoardThemeId[];
    }
  ): Promise<PlayerThemeState> {
    const saved: PlayerThemeState = {
      selectedBoardTheme: sanitizeBoardThemeId(state.selectedBoardTheme),
      unlockedBoardThemes: mergeUnlockedThemes(state.unlockedBoardThemes),
    };
    this.themes.set(playerId, saved);
    return saved;
  }

  async getPlayerRating(playerId: string): Promise<PlayerRatingState> {
    const rating = this.ratings.get(playerId) ?? {
      eloRating: DEFAULT_ELO_RATING,
      peakEloRating: DEFAULT_ELO_RATING,
    };
    return {
      eloRating: rating.eloRating,
      peakEloRating: rating.peakEloRating,
      rankTier: getRankTier(rating.eloRating),
    };
  }

  async getOrAssignPlayerTag(playerId: string): Promise<string> {
    const existing = this.tags.get(playerId);
    if (existing) return existing;
    const tag = generateDeterministicPlayerTag(playerId);
    this.tags.set(playerId, tag);
    return tag;
  }

  async findPlayerByTag(tag: string): Promise<PlayerIdentityRecord | null> {
    const normalized = normalizePlayerTag(tag);
    if (!normalized) return null;
    for (const [playerId, playerTag] of this.tags.entries()) {
      if (playerTag.toUpperCase() === normalized) {
        return this.getPlayerRecord(playerId);
      }
    }
    return null;
  }

  async getPlayerRecord(playerId: string): Promise<PlayerIdentityRecord | null> {
    const meta = this.profiles.get(playerId);
    const hasHistory = this.rows.some((m) => m.player1Id === playerId || m.player2Id === playerId);
    const hasTag = this.tags.has(playerId);
    const hasTheme = this.themes.has(playerId);
    if (!meta && !hasHistory && !hasTag && !hasTheme) return null;

    const rating = this.ratings.get(playerId) ?? {
      eloRating: DEFAULT_ELO_RATING,
      peakEloRating: DEFAULT_ELO_RATING,
    };
    const theme = await this.getPlayerThemes(playerId);
    const playerTag = await this.getOrAssignPlayerTag(playerId);
    return {
      playerId,
      playerTag,
      displayName: meta?.displayName ?? `Player${playerId.slice(-4).toUpperCase()}`,
      avatarColor: meta?.avatarColor ?? '#3B82F6',
      isGuest: meta?.isGuest ?? playerId.startsWith('guest_'),
      isBot: meta?.isBot ?? playerId.startsWith('bot_'),
      eloRating: rating.eloRating,
      peakEloRating: rating.peakEloRating,
      selectedBoardTheme: theme.selectedBoardTheme,
      unlockedBoardThemes: theme.unlockedBoardThemes,
    };
  }

  async getPushToken(playerId: string): Promise<string | null> {
    return this.pushTokens.get(playerId) ?? null;
  }

  async savePushToken(playerId: string, pushToken: string | null, displayName?: string): Promise<void> {
    this.pushTokens.set(playerId, pushToken);
    if (displayName && !this.profiles.has(playerId)) {
      this.profiles.set(playerId, {
        displayName,
        avatarColor: '#3B82F6',
        isGuest: playerId.startsWith('guest_'),
        isBot: playerId.startsWith('bot_'),
      });
    }
    if (!this.tags.has(playerId)) {
      this.tags.set(playerId, generateDeterministicPlayerTag(playerId));
    }
  }

  async getFriendIds(playerId: string): Promise<string[]> {
    return Array.from(this.friends.get(playerId) ?? []);
  }

  async addFriend(playerId: string, friendId: string): Promise<void> {
    if (playerId === friendId) return;
    let set = this.friends.get(playerId);
    if (!set) {
      set = new Set();
      this.friends.set(playerId, set);
    }
    set.add(friendId);
  }

  async removeFriend(playerId: string, friendId: string): Promise<void> {
    this.friends.get(playerId)?.delete(friendId);
    this.friends.get(friendId)?.delete(playerId);
  }

  async listFriendRequests(playerId: string): Promise<RawFriendRequestRow[]> {
    return Array.from(this.friendRequests.values())
      .filter(
        (r) =>
          r.status === 'pending' &&
          (r.senderId === playerId || r.receiverId === playerId)
      )
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  async createOrUpdateFriendRequest(
    senderId: string,
    receiverId: string
  ): Promise<{ request: RawFriendRequestRow; autoAccepted: boolean; alreadyPending?: boolean }> {
    const now = new Date().toISOString();
    for (const req of this.friendRequests.values()) {
      if (
        req.senderId === receiverId &&
        req.receiverId === senderId &&
        req.status === 'pending'
      ) {
        req.status = 'accepted';
        req.updatedAt = now;
        await this.addFriend(senderId, receiverId);
        await this.addFriend(receiverId, senderId);
        return { request: { ...req }, autoAccepted: true };
      }
      if (req.senderId === senderId && req.receiverId === receiverId) {
        if (req.status === 'pending') {
          return { request: { ...req }, autoAccepted: false, alreadyPending: true };
        }
        req.status = 'pending';
        req.updatedAt = now;
        return { request: { ...req }, autoAccepted: false };
      }
    }

    const request: RawFriendRequestRow = {
      id: randomUUID(),
      senderId,
      receiverId,
      status: 'pending',
      createdAt: now,
      updatedAt: now,
    };
    this.friendRequests.set(request.id, request);
    return { request: { ...request }, autoAccepted: false };
  }

  async respondFriendRequest(
    playerId: string,
    requestId: string,
    action: 'accept' | 'decline'
  ): Promise<RawFriendRequestRow | null> {
    const req = this.friendRequests.get(requestId);
    if (!req || req.receiverId !== playerId || req.status !== 'pending') {
      return null;
    }
    req.status = action === 'accept' ? 'accepted' : 'declined';
    req.updatedAt = new Date().toISOString();
    if (action === 'accept') {
      await this.addFriend(req.senderId, req.receiverId);
      await this.addFriend(req.receiverId, req.senderId);
    }
    return { ...req };
  }

  async cancelFriendRequest(
    playerId: string,
    requestId: string
  ): Promise<RawFriendRequestRow | null> {
    const req = this.friendRequests.get(requestId);
    if (!req || req.senderId !== playerId || req.status !== 'pending') {
      return null;
    }
    this.friendRequests.delete(requestId);
    return { ...req };
  }

  async getPlayerSocialSummaries(playerIds: string[]) {
    const map = new Map<string, PlayerSocialSummaryRaw>();
    for (const id of playerIds) {
      const playerMatches = this.rows.filter((m) => m.player1Id === id || m.player2Id === id);
      const last = playerMatches[0];
      const meta = this.profiles.get(id);
      const name =
        meta?.displayName ??
        (last
          ? last.player1Id === id
            ? last.player1Name
            : last.player2Name
          : `Player${id.slice(-4).toUpperCase()}`);
      const color =
        meta?.avatarColor ??
        (last
          ? last.player1Id === id
            ? last.player1AvatarColor
            : last.player2AvatarColor
          : '#3B82F6');
      const rating = this.ratings.get(id)?.eloRating ?? DEFAULT_ELO_RATING;
      const wins = playerMatches.filter((m) => m.winnerId === id).length;
      const playerTag = await this.getOrAssignPlayerTag(id);
      map.set(id, {
        playerTag,
        displayName: name,
        avatarColor: color,
        eloRating: rating,
        wins,
        gamesPlayed: playerMatches.length,
      });
    }
    return map;
  }
}
