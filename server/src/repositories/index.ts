import { env } from '../config/env';
import { logger } from '../utils/logger';
import {
  DrizzleMatchRepository,
  InMemoryMatchRepository,
  MatchRepository,
} from './match.repository';

export type {
  LeaderboardOptions,
  ListMatchesOptions,
  MatchRepository,
  StorageMode,
} from './match.repository';

export function createMatchRepository(): MatchRepository {
  if (env.hasDatabase && env.DATABASE_URL) {
    logger.info('db', 'Using Drizzle ORM with Supabase PostgreSQL');
    return new DrizzleMatchRepository(env.DATABASE_URL);
  }

  logger.warn(
    'db',
    'DATABASE_URL not set — using in-memory fallback store. Configure server/.env for persistent Supabase PostgreSQL history.'
  );
  return new InMemoryMatchRepository();
}
