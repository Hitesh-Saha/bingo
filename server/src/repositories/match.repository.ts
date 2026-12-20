import { asc, desc, eq, or, sql as sqlExpr } from 'drizzle-orm';
import {
  DEFAULT_TURN_DURATION_SECONDS,
  LeaderboardEntry,
  LeaderboardSort,
  MatchRecord,
  TurnDurationSeconds,
} from '@bingo/contracts';
import { BingoDatabase, createDrizzleClient } from '../db';
import { MatchDbRow, matches, players } from '../db/schema';
import { computeLeaderboardFromMatches } from '../utils/stats';

export type StorageMode = 'supabase' | 'memory';

export interface ListMatchesOptions {
  playerId?: string;
  limit: number;
}

export interface LeaderboardOptions {
  sortBy: LeaderboardSort;
  limit: number;
  includeBots: boolean;
}

export interface MatchRepository {
  readonly mode: StorageMode;
  saveMatch(match: MatchRecord): Promise<void>;
  listMatches(options: ListMatchesOptions): Promise<MatchRecord[]>;
  getMatchById(id: string): Promise<MatchRecord | null>;
  getLeaderboard(options: LeaderboardOptions): Promise<LeaderboardEntry[]>;
  close?(): Promise<void>;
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

      // Upsert both player profiles & update aggregate streak/win counters atomically
      for (const p of participants) {
        const isGuest = !p.isBot && p.id.startsWith('guest_');
        const nextFastest = p.isWinner ? match.durationSeconds : null;

        await tx
          .insert(players)
          .values({
            id: p.id,
            displayName: p.displayName,
            avatarColor: p.avatarColor,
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
              displayName: p.displayName,
              avatarColor: p.avatarColor,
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

      // Insert full match record with replay data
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
    const baseQuery = this.db.select().from(players);
    const filtered = options.includeBots
      ? baseQuery
      : baseQuery.where(eq(players.isBot, false));

    const orderClauses =
      options.sortBy === 'streak'
        ? [desc(players.bestStreak), desc(players.wins)]
        : options.sortBy === 'fastest'
        ? [sqlExpr`${players.fastestWinSeconds} ASC NULLS LAST`, desc(players.wins), asc(players.displayName)]
        : [desc(players.wins), desc(players.bestStreak)];

    const rows = await filtered.orderBy(...orderClauses).limit(options.limit);

    return rows.map((row) => ({
      playerId: row.id,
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
    }));
  }

  async close(): Promise<void> {
    await this.closeSql();
  }
}

export class InMemoryMatchRepository implements MatchRepository {
  readonly mode = 'memory' as const;
  private readonly rows: MatchRecord[] = [];

  async saveMatch(match: MatchRecord): Promise<void> {
    this.rows.unshift(match);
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
}
