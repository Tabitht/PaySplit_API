import type { Request, Response } from 'express';

import type { INotificationPreferenceService } from '../interfaces/notificationPreference.interface.js';

class NotificationPreferenceController {
  constructor(
    private readonly notificationPreferenceService: INotificationPreferenceService,
  ) {}

  getPreferences = async (req: Request, res: Response): Promise<void> => {
    const preferences = await this.notificationPreferenceService.getPreferences(
      req.auth!.id,
    );

    res.status(200).json({
      success: true,
      message: 'Notification preferences retrieved successfully.',
      data: preferences,
    });
  };

  updatePreferences = async (req: Request, res: Response): Promise<void> => {
    const preferences =
      await this.notificationPreferenceService.updatePreferences(
        req.auth!.id,
        req.body,
      );

    res.status(200).json({
      success: true,
      message: 'Notification preferences updated successfully.',
      data: preferences,
    });
  };
}

export default NotificationPreferenceController;
