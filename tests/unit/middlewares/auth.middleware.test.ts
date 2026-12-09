import { jest } from '@jest/globals';
import type { NextFunction, Request, Response } from 'express';
import type {
  IAuthRepository,
  IAuthUserRecord,
} from '../../../src/interfaces/auth.interface.js';
import authenticate from '../../../src/middleware/auth.middleware.js';
import { signAccessToken } from '../../../src/utils/jwt.util.js';

const createUser = (
  overrides: Partial<IAuthUserRecord> = {},
): IAuthUserRecord => ({
  id: 'user-123',
  firstName: 'Tabitha',
  lastName: 'Imafidon',
  email: 'tabitha@example.com',
  passwordHash: 'hashed-password',
  role: 'USER',
  status: 'ACTIVE',
  countryCode: 'NG',
  phoneNumber: '+2348012345678',
  avatarUrl: null,
  emailVerifiedAt: new Date('2026-01-01T00:00:00.000Z'),
  deletedAt: null,
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
  updatedAt: new Date('2026-01-01T00:00:00.000Z'),
  ...overrides,
});

const createRequest = (authorization?: string): Request =>
  ({
    get: (headerName: string) =>
      headerName.toLowerCase() === 'authorization' ? authorization : undefined,
    auth: undefined,
  }) as unknown as Request;

const response = {} as Response;

describe('Authentication middleware', () => {
  const findUserById = jest.fn<IAuthRepository['findUserById']>();

  const repository = {
    findUserById,
  } as unknown as IAuthRepository;

  const middleware = authenticate(repository);

  it('should reject a request without an authorization header', async () => {
    const req = createRequest();
    const next = jest.fn<NextFunction>();

    await middleware(req, response, next);

    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({
        message: 'Authentication is required.',
        statusCode: 401,
      }),
    );
    expect(findUserById).not.toHaveBeenCalled();
  });

  it('should reject an authorization header without the Bearer scheme', async () => {
    const req = createRequest('Basic some-token');
    const next = jest.fn<NextFunction>();

    await middleware(req, response, next);

    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({
        message: 'Invalid authorization header.',
        statusCode: 401,
      }),
    );
    expect(findUserById).not.toHaveBeenCalled();
  });

  it('should reject an authorization header with no token', async () => {
    const req = createRequest('Bearer ');
    const next = jest.fn<NextFunction>();

    await middleware(req, response, next);

    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({
        message: 'Invalid authorization header.',
        statusCode: 401,
      }),
    );
  });

  it('should reject an authorization header containing multiple tokens', async () => {
    const req = createRequest('Bearer token-one token-two');
    const next = jest.fn<NextFunction>();

    await middleware(req, response, next);

    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({
        message: 'Invalid authorization header.',
        statusCode: 401,
      }),
    );
  });

  it('should accept the Bearer scheme without case sensitivity', async () => {
    const token = await signAccessToken({
      userId: 'user-123',
      role: 'USER',
    });

    findUserById.mockResolvedValue(createUser());

    const req = createRequest(`bearer ${token}`);
    const next = jest.fn<NextFunction>();

    await middleware(req, response, next);

    expect(next).toHaveBeenCalledWith();
    expect(req.auth?.id).toBe('user-123');
  });

  it('should reject an invalid access token', async () => {
    const req = createRequest('Bearer invalid-token');
    const next = jest.fn<NextFunction>();

    await middleware(req, response, next);

    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({
        message: 'Invalid or expired access token.',
        statusCode: 401,
      }),
    );
    expect(findUserById).not.toHaveBeenCalled();
  });

  it('should reject a valid token when its user does not exist', async () => {
    const token = await signAccessToken({
      userId: 'missing-user',
      role: 'USER',
    });

    findUserById.mockResolvedValue(null);

    const req = createRequest(`Bearer ${token}`);
    const next = jest.fn<NextFunction>();

    await middleware(req, response, next);

    expect(findUserById).toHaveBeenCalledWith('missing-user');
    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({
        message: 'Authentication is required.',
        statusCode: 401,
      }),
    );
  });

  it('should reject a suspended user', async () => {
    const token = await signAccessToken({
      userId: 'user-123',
      role: 'USER',
    });

    findUserById.mockResolvedValue(createUser({ status: 'SUSPENDED' }));

    const req = createRequest(`Bearer ${token}`);
    const next = jest.fn<NextFunction>();

    await middleware(req, response, next);

    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({
        message: 'Your account is currently suspended.',
        statusCode: 403,
      }),
    );
    expect(req.auth).toBeUndefined();
  });

  it('should authenticate an active user', async () => {
    const token = await signAccessToken({
      userId: 'user-123',
      role: 'USER',
    });

    const user = createUser();
    findUserById.mockResolvedValue(user);

    const req = createRequest(`Bearer ${token}`);
    const next = jest.fn<NextFunction>();

    await middleware(req, response, next);

    expect(next).toHaveBeenCalledWith();
    expect(req.auth).toEqual({
      id: user.id,
      firstName: user.firstName,
      lastName: user.lastName,
      email: user.email,
      role: user.role,
      status: user.status,
      countryCode: user.countryCode,
      phoneNumber: user.phoneNumber,
      avatarUrl: user.avatarUrl,
      emailVerifiedAt: user.emailVerifiedAt,
    });
  });

  it('should use the current database role instead of the role in the JWT', async () => {
    const token = await signAccessToken({
      userId: 'admin-123',
      role: 'USER',
    });

    findUserById.mockResolvedValue(
      createUser({
        id: 'admin-123',
        role: 'ADMIN',
      }),
    );

    const req = createRequest(`Bearer ${token}`);
    const next = jest.fn<NextFunction>();

    await middleware(req, response, next);

    expect(next).toHaveBeenCalledWith();
    expect(req.auth?.role).toBe('ADMIN');
  });

  it('should propagate unexpected repository errors to the error handler', async () => {
    const token = await signAccessToken({
      userId: 'user-123',
      role: 'USER',
    });

    const repositoryError = new Error('Database connection failed.');
    findUserById.mockRejectedValue(repositoryError);

    const req = createRequest(`Bearer ${token}`);
    const next = jest.fn<NextFunction>();

    await middleware(req, response, next);

    expect(next).toHaveBeenCalledWith(repositoryError);
  });
});
