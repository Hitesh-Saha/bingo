import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { NextFunction, Request, Response } from 'express';
import { errorHandler, notFoundHandler } from '../middleware/error-handler';

function createMockRes() {
  let statusCode = 200;
  let body: unknown = null;
  const res = {
    headersSent: false,
    status(code: number) {
      statusCode = code;
      return res;
    },
    json(payload: unknown) {
      body = payload;
      return res;
    },
  };
  return {
    res: res as unknown as Response,
    getStatus: () => statusCode,
    getBody: () => body as Record<string, unknown>,
  };
}

describe('error-handler middleware', () => {
  it('notFoundHandler returns 404 JSON with method and URL', () => {
    const req = { method: 'GET', originalUrl: '/api/missing' } as Request;
    const mock = createMockRes();
    const next = (() => {}) as NextFunction;

    notFoundHandler(req, mock.res, next);
    assert.equal(mock.getStatus(), 404);
    assert.equal(mock.getBody().code, 'NOT_FOUND');
    assert.match(String(mock.getBody().error), /GET \/api\/missing/);
  });

  it('errorHandler returns 500 JSON for Error and non-Error values', () => {
    const req = {} as Request;
    const next = (() => {}) as NextFunction;

    const mock1 = createMockRes();
    errorHandler(new Error('Boom'), req, mock1.res, next);
    assert.equal(mock1.getStatus(), 500);
    assert.equal(mock1.getBody().error, 'Boom');
    assert.equal(mock1.getBody().code, 'INTERNAL_ERROR');

    const mock2 = createMockRes();
    errorHandler('string error', req, mock2.res, next);
    assert.equal(mock2.getStatus(), 500);
    assert.equal(mock2.getBody().error, 'Internal server error');
  });

  it('errorHandler skips writing if headers were already sent', () => {
    const req = {} as Request;
    const next = (() => {}) as NextFunction;
    const mock = createMockRes();
    (mock.res as { headersSent: boolean }).headersSent = true;

    errorHandler(new Error('Too late'), req, mock.res, next);
    assert.equal(mock.getBody(), null);
  });
});
