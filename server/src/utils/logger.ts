type LogLevel = 'info' | 'warn' | 'error';

function formatMessage(level: LogLevel, scope: string, message: string): string {
  const ts = new Date().toISOString();
  return `[${ts}] [${level.toUpperCase()}] [${scope}] ${message}`;
}

export const logger = {
  info(scope: string, message: string, meta?: unknown): void {
    if (meta !== undefined) {
      console.log(formatMessage('info', scope, message), meta);
    } else {
      console.log(formatMessage('info', scope, message));
    }
  },
  warn(scope: string, message: string, meta?: unknown): void {
    if (meta !== undefined) {
      console.warn(formatMessage('warn', scope, message), meta);
    } else {
      console.warn(formatMessage('warn', scope, message));
    }
  },
  error(scope: string, message: string, meta?: unknown): void {
    if (meta !== undefined) {
      console.error(formatMessage('error', scope, message), meta);
    } else {
      console.error(formatMessage('error', scope, message));
    }
  },
};
