import type { NotificationPreferenceDto } from '../dtos/notificationPreference.dto.js';

export interface INotificationPreferenceRecord {
  id: string;
  userId: string;
  optionalEmailEnabled: boolean;
  optionalPushEnabled: boolean;
  optionalSmsEnabled: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface NotificationPreferenceUpdate {
  optionalEmailEnabled?: boolean;
  optionalPushEnabled?: boolean;
  optionalSmsEnabled?: boolean;
}

export interface INotificationPreferenceRepository {
  getOrCreate(userId: string): Promise<INotificationPreferenceRecord>;

  update(
    userId: string,
    preferences: NotificationPreferenceUpdate,
  ): Promise<INotificationPreferenceRecord>;
}

export interface INotificationPreferenceService {
  getPreferences(userId: string): Promise<NotificationPreferenceDto>;

  updatePreferences(
    userId: string,
    preferences: NotificationPreferenceUpdate,
  ): Promise<NotificationPreferenceDto>;
}
