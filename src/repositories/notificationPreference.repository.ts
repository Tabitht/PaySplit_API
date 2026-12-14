import type { PrismaClient } from '../generated/prisma/client.js';

import type {
  INotificationPreferenceRecord,
  INotificationPreferenceRepository,
  NotificationPreferenceUpdate,
} from '../interfaces/notificationPreference.interface.js';

class NotificationPreferenceRepository implements INotificationPreferenceRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async getOrCreate(userId: string): Promise<INotificationPreferenceRecord> {
    return this.prisma.notificationPreference.upsert({
      where: { userId },
      create: { userId },
      update: {},
    });
  }

  async update(
    userId: string,
    preferences: NotificationPreferenceUpdate,
  ): Promise<INotificationPreferenceRecord> {
    return this.prisma.notificationPreference.upsert({
      where: { userId },
      create: {
        userId,
        ...preferences,
      },
      update: preferences,
    });
  }
}

export default NotificationPreferenceRepository;
