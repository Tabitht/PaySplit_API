import type { NextFunction, Request, Response } from 'express';
import { jest } from '@jest/globals';
import { z } from 'zod';

import validateBody, {
  validateQuery,
} from '../../../src/middleware/validation.middleware.js';

const response = {} as Response;

const schema = z.object({
  name: z.string().trim().min(2),
  email: z.string().email(),
});

const createRequest = (body: unknown): Request =>
  ({
    body,
  }) as Request;

const createQueryRequest = (query: unknown): Request =>
  ({
    query,
  }) as Request;

describe('Request validation middleware', () => {
  const middleware = validateBody(schema);

  it('should allow a valid request body', () => {
    const req = createRequest({
      name: 'Tabitha',
      email: 'tabitha@example.com',
    });
    const next = jest.fn<NextFunction>();

    middleware(req, response, next);

    expect(next).toHaveBeenCalledWith();
  });

  it('should replace the request body with the parsed data', () => {
    const req = createRequest({
      name: '  Tabitha  ',
      email: 'tabitha@example.com',
    });
    const next = jest.fn<NextFunction>();

    middleware(req, response, next);

    expect(req.body).toEqual({
      name: 'Tabitha',
      email: 'tabitha@example.com',
    });
  });

  it('should reject a request with an invalid body', () => {
    const req = createRequest({
      name: 'T',
      email: 'invalid-email',
    });
    const next = jest.fn<NextFunction>();

    middleware(req, response, next);

    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({
        message: 'Request validation failed.',
        statusCode: 400,
      }),
    );
  });

  it('should reject a request with a missing required field', () => {
    const req = createRequest({
      name: 'Tabitha',
    });
    const next = jest.fn<NextFunction>();

    middleware(req, response, next);

    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 400,
      }),
    );
  });

  it('should reject a request with an empty body', () => {
    const req = createRequest({});
    const next = jest.fn<NextFunction>();

    middleware(req, response, next);

    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 400,
      }),
    );
  });

  it('should not call next without an error when validation fails', () => {
    const req = createRequest({
      name: '',
      email: 'invalid',
    });
    const next = jest.fn<NextFunction>();

    middleware(req, response, next);

    expect(next).toHaveBeenCalledTimes(1);
    expect(next.mock.calls[0]?.[0]).toBeInstanceOf(Error);
  });

  it('should strip unknown properties from the request body', () => {
    const req = createRequest({
      name: 'Tabitha',
      email: 'tabitha@example.com',
      unexpectedField: 'should be removed',
    });
    const next = jest.fn<NextFunction>();

    middleware(req, response, next);

    expect(req.body).toEqual({
      name: 'Tabitha',
      email: 'tabitha@example.com',
    });
  });

  it('should replace and parse the request query', () => {
    const querySchema = z.object({
      page: z.coerce.number().int().positive().default(1),
      limit: z.coerce.number().int().positive().default(20),
    });
    const req = createQueryRequest({ page: '2', limit: '10' });
    const next = jest.fn<NextFunction>();

    validateQuery(querySchema)(req, response, next);

    expect(next).toHaveBeenCalledWith();
    expect(req.query).toEqual({ page: 2, limit: 10 });
  });
});
