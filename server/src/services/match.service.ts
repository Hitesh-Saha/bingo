import { LeaderboardEntry, MatchRecord, PlayerStats } from '@bingo/contracts';
import { SERVER_CONSTANTS } from '../config/env';
import {
  LeaderboardOptions,
  ListMatchesOptions,
  MatchRepository,
  StorageMode,
} from '../repositories';
import { logger } from '../utils/logger';
import { computePlayerStats } from '../utils/stats';

export class MatchService {
  constructor(private readonly repository: MatchRepository) {}

  get storageMode(): StorageMode {
    return this.repository.mode;
  }

  async recordMatch(match: MatchRecord): Promise<void> {
    try {
      await this.repository.saveMatch(match);
    } catch (err) {
      logger.error('match-service', `Failed to persist match ${match.id}`, err);
    }
  }

  async getHistory(options: ListMatchesOptions): Promise<MatchRecord[]> {
    return this.repository.listMatches(options);
  }

  async getMatchById(id: string): Promise<MatchRecord | null> {
    return this.repository.getMatchById(id);
  }

  async getPlayerStats(playerId: string): Promise<PlayerStats> {
    const rows = await this.repository.listMatches({
      playerId,
      limit: SERVER_CONSTANTS.STATS_QUERY_LIMIT,
    });
    return computePlayerStats(playerId, rows);
  }

  async getLeaderboard(options: LeaderboardOptions): Promise<LeaderboardEntry[]> {
    return this.repository.getLeaderboard(options);
  }

  async close(): Promise<void> {
    await this.repository.close?.();
  }
}
