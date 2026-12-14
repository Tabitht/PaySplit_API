import { logger } from '../config/logger.js';

import { emailOutboxRepository } from './email.dependencies.js';
import { notificationPreferenceRepository } from './notificationPreference.dependencies.js';
import { userRepository } from './user.dependencies.js';
import NotificationService from '../services/notification.service.js';

export const notificationService = new NotificationService(
  userRepository,
  notificationPreferenceRepository,
  emailOutboxRepository,
  logger,
);
