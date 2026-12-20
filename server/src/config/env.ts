import 'dotenv/config';
import { z } from 'zod';

const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  CORS_ORIGIN: z.string().default('*'),
  DATABASE_URL: z
    .string()
    .trim()
    .refine(
      (val) => val === '' || val.startsWith('postgres://') || val.startsWith('postgresql://'),
      'DATABASE_URL must start with postgresql:// or postgres://'
    )
    .optional(),
});

const parsed = EnvSchema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = {
  ...parsed.data,
  hasDatabase: Boolean(parsed.data.DATABASE_URL),
  allowedOrigins:
    parsed.data.CORS_ORIGIN === '*'
      ? true
      : parsed.data.CORS_ORIGIN.split(',').map((origin) => origin.trim()),
};

export const SERVER_CONSTANTS = {
  ROOM_CLEANUP_INTERVAL_MS: 1000 * 60 * 15, // 15 minutes
  STALE_ROOM_MAX_AGE_MS: 1000 * 60 * 60 * 3, // 3 hours
  DEFAULT_HISTORY_LIMIT: 50,
  STATS_QUERY_LIMIT: 500,
} as const;
