import { jest } from '@jest/globals';
import type { Logger } from 'pino';

import type { IEmailOutboxRepository } from '../../../src/interfaces/email-outbox.interface.js';
import type { INotificationPreferenceRepository } from '../../../src/interfaces/notificationPreference.interface.js';
import type { IUserProfileRepository } from '../../../src/interfaces/user.interface.js';
import NotificationService from '../../../src/services/notification.service.js';

const createLogger = (): Logger =>
  ({
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  }) as unknown as Logger;

describe('NotificationService', () => {
  it('should queue an optional email notification once', async () => {
    const userRepository = {
      findProfileByUserId: jest.fn().mockResolvedValue({
        id: 'user-1',
        firstName: 'Test',
        email: 'test@example.com',
      }),
    } as unknown as IUserProfileRepository;
    const preferenceRepository = {
      getOrCreate: jest.fn().mockResolvedValue({
        optionalEmailEnabled: true,
      }),
    } as INotificationPreferenceRepository;
    const createEmail = jest.fn().mockResolvedValue(true);
    const emailOutboxRepository = {
      createEmail,
    } as IEmailOutboxRepository;
    const logger = createLogger();
    const service = new NotificationService(
      userRepository,
      preferenceRepository,
      emailOutboxRepository,
      logger,
    );

    await service.notifySalaryReceived({
      userId: 'user-1',
      amount: BigInt(500000),
      reference: 'provider-ref',
    });

    expect(createEmail).toHaveBeenCalledTimes(1);
    expect(createEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        deduplicationKey: 'notification:SALARY_RECEIVED:provider-ref',
        recipient: 'test@example.com',
        type: 'SALARY_RECEIVED',
      }),
    );
  });

  it('should skip optional email when the preference is disabled', async () => {
    const userRepository = {
      findProfileByUserId: jest.fn().mockResolvedValue({
        id: 'user-1',
        firstName: 'Test',
        email: 'test@example.com',
      }),
    } as unknown as IUserProfileRepository;
    const preferenceRepository = {
      getOrCreate: jest.fn().mockResolvedValue({
        optionalEmailEnabled: false,
      }),
    } as INotificationPreferenceRepository;
    const createEmail = jest.fn();
    const emailOutboxRepository = {
      createEmail,
    } as IEmailOutboxRepository;
    const service = new NotificationService(
      userRepository,
      preferenceRepository,
      emailOutboxRepository,
      createLogger(),
    );

    await service.notifyTransferReceipt({
      userId: 'user-1',
      amount: BigInt(100000),
      reference: 'transfer-ref',
    });

    expect(createEmail).not.toHaveBeenCalled();
  });

  it('should skip duplicate notifications without throwing', async () => {
    const userRepository = {
      findProfileByUserId: jest.fn().mockResolvedValue({
        id: 'user-1',
        firstName: 'Test',
        email: 'test@example.com',
      }),
    } as unknown as IUserProfileRepository;
    const preferenceRepository = {
      getOrCreate: jest.fn().mockResolvedValue({
        optionalEmailEnabled: true,
      }),
    } as INotificationPreferenceRepository;
    const createEmail = jest.fn().mockResolvedValue(false);
    const emailOutboxRepository = {
      createEmail,
    } as IEmailOutboxRepository;
    const logger = createLogger();
    const service = new NotificationService(
      userRepository,
      preferenceRepository,
      emailOutboxRepository,
      logger,
    );

    await expect(
      service.notifyTransferFailed({
        userId: 'user-1',
        amount: BigInt(100000),
        reference: 'transfer-ref',
      }),
    ).resolves.toBeUndefined();

    expect(logger.info).toHaveBeenCalled();
  });
});
