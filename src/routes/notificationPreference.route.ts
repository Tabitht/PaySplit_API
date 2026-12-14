import { Router } from 'express';

import { authenticate } from '../dependencies/auth.dependencies.js';
import { notificationPreferenceController } from '../dependencies/notificationPreference.dependencies.js';
import validateBody from '../middleware/validation.middleware.js';
import { updateNotificationPreferenceSchema } from '../schemas/notificationPreference.schema.js';

const notificationPreferenceRouter: Router = Router();

/**
 * @openapi
 * /notification-preferences:
 *   get:
 *     summary: Get notification preferences
 *     description: Retrieves optional email notification preferences. Mandatory security and service notices cannot be disabled.
 *     tags: [Notification Preferences]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Notification preferences retrieved successfully.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/NotificationPreferenceResponse'
 *       401:
 *         description: Authentication required.
 */
notificationPreferenceRouter.get(
  '/',
  authenticate,
  notificationPreferenceController.getPreferences,
);

/**
 * @openapi
 * /notification-preferences:
 *   patch:
 *     summary: Update notification preferences
 *     description: >
 *       Updates one or more optional notification preferences.
 *       This endpoint supports partial updates, so only the supplied
 *       preferences are changed. Mandatory security, legal, compliance,
 *       and service notifications cannot be disabled. SMS notifications
 *       are not yet supported and cannot be enabled.
 *     tags: [Notification Preferences]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             minProperties: 1
 *             additionalProperties: false
 *             properties:
 *               optionalEmailEnabled:
 *                 type: boolean
 *                 description: >
 *                   Enables or disables optional email notifications.
 *                 example: false
 *               optionalPushEnabled:
 *                 type: boolean
 *                 description: >
 *                   Stores the user's preference for optional push
 *                   notifications.
 *                 example: true
 *               optionalSmsEnabled:
 *                 type: boolean
 *                 enum: [false]
 *                 description: >
 *                   SMS notifications are coming soon. This preference
 *                   can only be set to false.
 *                 example: false
 *           examples:
 *             updateEmailPreference:
 *               summary: Disable optional email notifications
 *               value:
 *                 optionalEmailEnabled: false
 *             updatePushPreference:
 *               summary: Enable optional push notifications
 *               value:
 *                 optionalPushEnabled: true
 *             updateMultiplePreferences:
 *               summary: Update email and push preferences
 *               value:
 *                 optionalEmailEnabled: false
 *                 optionalPushEnabled: true
 *     responses:
 *       200:
 *         description: Notification preferences updated successfully.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/NotificationPreferenceResponse'
 *       400:
 *         description: >
 *           Invalid request body. Returned when no preferences are provided,
 *           an unsupported property is included, a value has the wrong type,
 *           or SMS notifications are enabled.
 *       401:
 *         description: Authentication required.
 *       500:
 *         description: Internal server error.
 */
notificationPreferenceRouter.patch(
  '/',
  authenticate,
  validateBody(updateNotificationPreferenceSchema),
  notificationPreferenceController.updatePreferences,
);

export default notificationPreferenceRouter;
