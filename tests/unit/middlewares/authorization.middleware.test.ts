import { jest } from '@jest/globals';
import type { NextFunction, Request, Response } from 'express';
import authorize from '../../../src/middleware/authorization.middleware.js';
import type { IAuthenticatedUser } from '../../../src/interfaces/auth-user.interface.js';

const createRequest = (user?: Partial<IAuthenticatedUser>): Request =>
  ({
    auth: user
      ? {
          id: 'user-123',
          firstName: 'Tabitha',
          lastName: 'Imafidon',
          email: 'tabitha@example.com',
          role: 'USER',
          status: 'ACTIVE',
          countryCode: 'NG',
          phoneNumber: '+2348012345678',
          avatarUrl: null,
          emailVerifiedAt: null,
          ...user,
        }
      : undefined,
  }) as unknown as Request;

const response = {} as Response;

describe('Authorization middleware', () => {
  it('should reject middleware creation without allowed roles', () => {
    expect(() => authorize()).toThrow(
      'Authorization middleware requires at least one allowed role.',
    );
  });

  it('should reject a request without an authenticated user', () => {
    const middleware = authorize('USER', 'ADMIN');
    const req = createRequest();
    const next = jest.fn<NextFunction>();

    middleware(req, response, next);

    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({
        message: 'Authentication is required.',
        statusCode: 401,
      }),
    );
  });

  it('should allow a USER when USER is an allowed role', () => {
    const middleware = authorize('USER');
    const req = createRequest({ role: 'USER' });
    const next = jest.fn<NextFunction>();

    middleware(req, response, next);

    expect(next).toHaveBeenCalledWith();
  });

  it('should allow an ADMIN when ADMIN is an allowed role', () => {
    const middleware = authorize('ADMIN');
    const req = createRequest({ role: 'ADMIN' });
    const next = jest.fn<NextFunction>();

    middleware(req, response, next);

    expect(next).toHaveBeenCalledWith();
  });

  it('should allow any one of multiple configured roles', () => {
    const middleware = authorize('USER', 'ADMIN');
    const req = createRequest({ role: 'ADMIN' });
    const next = jest.fn<NextFunction>();

    middleware(req, response, next);

    expect(next).toHaveBeenCalledWith();
  });

  it('should reject a USER accessing an ADMIN-only resource', () => {
    const middleware = authorize('ADMIN');
    const req = createRequest({ role: 'USER' });
    const next = jest.fn<NextFunction>();

    middleware(req, response, next);

    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({
        message: 'You do not have permission to perform this action.',
        statusCode: 403,
      }),
    );
  });

  it('should reject an ADMIN when only USER is allowed', () => {
    const middleware = authorize('USER');
    const req = createRequest({ role: 'ADMIN' });
    const next = jest.fn<NextFunction>();

    middleware(req, response, next);

    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 403,
      }),
    );
  });

  it('should not modify the authenticated user', () => {
    const middleware = authorize('USER');
    const req = createRequest({ role: 'USER' });
    const originalUser = (req as Request & { auth?: IAuthenticatedUser }).auth;
    const next = jest.fn<NextFunction>();

    middleware(req, response, next);

    expect(req.auth).toBe(originalUser);
  });
});
