import { ErrorRequestHandler, RequestHandler } from 'express';
import { logger } from '../utils/logger';

export const notFoundHandler: RequestHandler = (req, res) => {
  res.status(404).json({
    error: `Route not found: ${req.method} ${req.originalUrl}`,
    code: 'NOT_FOUND',
  });
};

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  logger.error('http', 'Unhandled request error', err);
  if (res.headersSent) {
    return;
  }
  const message = err instanceof Error ? err.message : 'Internal server error';
  res.status(500).json({ error: message, code: 'INTERNAL_ERROR' });
};
