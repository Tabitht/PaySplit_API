import { jest } from '@jest/globals';

import type {
  INotificationPreferenceRecord,
  INotificationPreferenceRepository,
} from '../../../src/interfaces/notificationPreference.interface.js';
import NotificationPreferenceService from '../../../src/services/notificationPreference.service.js';

const record: INotificationPreferenceRecord = {
  id: 'preference-1',
  userId: 'user-1',
  optionalEmailEnabled: true,
  optionalPushEnabled: false,
  optionalSmsEnabled: false,
  createdAt: new Date('2026-12-13T00:00:00Z'),
  updatedAt: new Date('2026-12-13T00:00:00Z'),
};

describe('NotificationPreferenceService', () => {
  it('should expose mandatory and supported optional channels', async () => {
    const repository = {
      getOrCreate: jest.fn().mockResolvedValue(record),
      update: jest.fn(),
    } as INotificationPreferenceRepository;
    const service = new NotificationPreferenceService(repository);

    await expect(service.getPreferences('user-1')).resolves.toMatchObject({
      optionalEmailEnabled: true,
      supportedOptionalChannels: ['EMAIL'],
      mandatoryChannels: ['EMAIL'],
    });
  });

  it('should update optional email preference', async () => {
    const repository = {
      getOrCreate: jest.fn(),
      update: jest.fn().mockResolvedValue({
        ...record,
        optionalEmailEnabled: false,
      }),
    } as INotificationPreferenceRepository;
    const service = new NotificationPreferenceService(repository);

    await expect(
      service.updatePreferences('user-1', false),
    ).resolves.toMatchObject({
      optionalEmailEnabled: false,
    });
  });
});
