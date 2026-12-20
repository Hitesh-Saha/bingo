import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema';

export function createDrizzleClient(databaseUrl: string) {
  const isLocal =
    databaseUrl.includes('localhost') || databaseUrl.includes('127.0.0.1');

  // prepare: false is required for Supabase Transaction Pooler (PgBouncer) compatibility
  const sql = postgres(databaseUrl, {
    prepare: false,
    ssl: isLocal ? false : 'require',
    max: 10,
  });

  const db = drizzle(sql, { schema });
  return { db, sql };
}

export type BingoDatabase = ReturnType<typeof createDrizzleClient>['db'];
