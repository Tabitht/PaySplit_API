import { z } from 'zod';

export const updateNotificationPreferenceSchema = z
  .object({
    optionalEmailEnabled: z.boolean().optional(),
    optionalPushEnabled: z.boolean().optional(),
    optionalSmsEnabled: z
      .boolean()
      .optional()
      .refine((value) => value !== true, {
        message: 'SMS notifications are coming soon.',
      }),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one notification preference must be provided.',
  });
