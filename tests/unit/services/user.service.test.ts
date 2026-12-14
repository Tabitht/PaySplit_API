import { jest } from '@jest/globals';
import type { Logger } from 'pino';

import type { IUserProfileRepository } from '../../../src/interfaces/user.interface.js';
import UserService from '../../../src/services/user.service.js';
import { AppError } from '../../../src/utils/appError.util.js';
import { hashPassword } from '../../../src/utils/password.util.js';

const createLogger = (): Logger =>
  ({
    info: jest.fn(),
  }) as unknown as Logger;

describe('UserService account closure', () => {
  it('should close an account after password confirmation', async () => {
    const passwordHash = await hashPassword('TestPassword123!');
    const repository = {
      findPasswordHashByUserId: jest.fn().mockResolvedValue(passwordHash),
      closeAccount: jest.fn().mockResolvedValue(true),
    } as unknown as IUserProfileRepository;
    const service = new UserService(repository, createLogger());

    await expect(
      service.closeAccount('user-1', {
        password: 'TestPassword123!',
        confirmation: 'CLOSE_ACCOUNT',
      }),
    ).resolves.toBeUndefined();

    expect(repository.closeAccount).toHaveBeenCalledWith(
      'user-1',
      expect.any(Date),
    );
  });

  it('should reject an incorrect password', async () => {
    const passwordHash = await hashPassword('TestPassword123!');
    const repository = {
      findPasswordHashByUserId: jest.fn().mockResolvedValue(passwordHash),
      closeAccount: jest.fn(),
    } as unknown as IUserProfileRepository;
    const service = new UserService(repository, createLogger());

    await expect(
      service.closeAccount('user-1', {
        password: 'IncorrectPassword123!',
        confirmation: 'CLOSE_ACCOUNT',
      }),
    ).rejects.toMatchObject({
      statusCode: 401,
    });

    expect(repository.closeAccount).not.toHaveBeenCalled();
  });

  it('should reject closure while pending financial activity remains', async () => {
    const passwordHash = await hashPassword('TestPassword123!');
    const repository = {
      findPasswordHashByUserId: jest.fn().mockResolvedValue(passwordHash),
      closeAccount: jest
        .fn()
        .mockRejectedValue(
          new AppError(
            'Account closure requires all pending financial activity to finish.',
            409,
          ),
        ),
    } as unknown as IUserProfileRepository;
    const service = new UserService(repository, createLogger());

    await expect(
      service.closeAccount('user-1', {
        password: 'TestPassword123!',
        confirmation: 'CLOSE_ACCOUNT',
      }),
    ).rejects.toMatchObject({
      statusCode: 409,
    });
  });
});
