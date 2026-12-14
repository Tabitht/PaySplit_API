import type { NotificationPreferenceDto } from '../dtos/notificationPreference.dto.js';

import type {
  INotificationPreferenceRecord,
  INotificationPreferenceRepository,
  INotificationPreferenceService,
  NotificationPreferenceUpdate,
} from '../interfaces/notificationPreference.interface.js';

class NotificationPreferenceService implements INotificationPreferenceService {
  constructor(private readonly repository: INotificationPreferenceRepository) {}

  private toDto(
    preference: INotificationPreferenceRecord,
  ): NotificationPreferenceDto {
    return {
      optionalEmailEnabled: preference.optionalEmailEnabled,
      optionalPushEnabled: preference.optionalPushEnabled,
      optionalSmsEnabled: preference.optionalSmsEnabled,

      supportedOptionalChannels: ['EMAIL', 'PUSH'],
      mandatoryChannels: ['EMAIL'],

      createdAt: preference.createdAt,
      updatedAt: preference.updatedAt,
    };
  }

  async getPreferences(userId: string): Promise<NotificationPreferenceDto> {
    const preferences = await this.repository.getOrCreate(userId);

    return this.toDto(preferences);
  }

  async updatePreferences(
    userId: string,
    preferences: NotificationPreferenceUpdate,
  ): Promise<NotificationPreferenceDto> {
    const updatedPreferences = await this.repository.update(
      userId,
      preferences,
    );

    return this.toDto(updatedPreferences);
  }
}

export default NotificationPreferenceService;
