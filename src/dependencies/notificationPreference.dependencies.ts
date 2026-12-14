import { prisma } from '../config/database.js';

import NotificationPreferenceRepository from '../repositories/notificationPreference.repository.js';
import NotificationPreferenceService from '../services/notificationPreference.service.js';
import NotificationPreferenceController from '../controllers/notificationPreference.controller.js';

export const notificationPreferenceRepository =
  new NotificationPreferenceRepository(prisma);

export const notificationPreferenceService = new NotificationPreferenceService(
  notificationPreferenceRepository,
);

export const notificationPreferenceController =
  new NotificationPreferenceController(notificationPreferenceService);
