import type { Logger } from 'pino';

import type { IEmailOutboxRepository } from '../interfaces/email-outbox.interface.js';
import type { INotificationPreferenceRepository } from '../interfaces/notificationPreference.interface.js';
import type { INotificationService } from '../interfaces/notification.interface.js';
import type { IUserProfileRepository } from '../interfaces/user.interface.js';
import { encryptPayload } from '../utils/encryption.util.js';

type NotificationEmailType =
  'SALARY_RECEIVED' | 'TRANSFER_RECEIPT' | 'TRANSFER_FAILED';

class NotificationService implements INotificationService {
  constructor(
    private readonly userRepository: IUserProfileRepository,
    private readonly preferenceRepository: INotificationPreferenceRepository,
    private readonly emailOutboxRepository: IEmailOutboxRepository,
    private readonly logger: Logger,
  ) {}

  private async queueOptionalEmail(input: {
    userId: string;
    type: NotificationEmailType;
    reference: string;
    subject: string;
    headline: string;
    message: string;
  }): Promise<void> {
    try {
      const [user, preferences] = await Promise.all([
        this.userRepository.findProfileByUserId(input.userId),
        this.preferenceRepository.getOrCreate(input.userId),
      ]);

      if (!user) {
        this.logger.warn(
          { userId: input.userId, notificationType: input.type },
          'Optional notification could not be queued because the user was not found.',
        );
        return;
      }

      if (!preferences.optionalEmailEnabled) {
        this.logger.info(
          { userId: input.userId, notificationType: input.type },
          'Optional email notification skipped by user preference.',
        );
        return;
      }

      const created = await this.emailOutboxRepository.createEmail({
        deduplicationKey: `notification:${input.type}:${input.reference}`,
        recipient: user.email,
        type: input.type,
        encryptedPayload: encryptPayload(
          JSON.stringify({
            firstName: user.firstName,
            subject: input.subject,
            headline: input.headline,
            message: input.message,
          }),
        ),
      });

      if (!created) {
        this.logger.info(
          {
            userId: input.userId,
            notificationType: input.type,
            eventReference: input.reference,
          },
          'Duplicate optional notification was skipped.',
        );
        return;
      }

      this.logger.info(
        {
          userId: input.userId,
          notificationType: input.type,
          eventReference: input.reference,
        },
        'Optional email notification queued successfully.',
      );
    } catch (error: unknown) {
      this.logger.error(
        {
          userId: input.userId,
          notificationType: input.type,
          eventReference: input.reference,
          err: error,
        },
        'Optional email notification could not be queued.',
      );
    }
  }

  async notifySalaryReceived(input: {
    userId: string;
    amount: bigint;
    reference: string;
  }): Promise<void> {
    await this.queueOptionalEmail({
      userId: input.userId,
      type: 'SALARY_RECEIVED',
      reference: input.reference,
      subject: 'Your PaySplit salary payment was received',
      headline: 'Salary received',
      message: `A salary payment of ${input.amount.toString()} kobo was received and recorded in your dedicated salary account.`,
    });
  }

  async notifyTransferReceipt(input: {
    userId: string;
    amount: bigint;
    reference: string;
  }): Promise<void> {
    await this.queueOptionalEmail({
      userId: input.userId,
      type: 'TRANSFER_RECEIPT',
      reference: input.reference,
      subject: 'Your PaySplit beneficiary transfer was completed',
      headline: 'Transfer completed',
      message: `A beneficiary transfer of ${input.amount.toString()} kobo was completed successfully. Reference: ${input.reference}.`,
    });
  }

  async notifyTransferFailed(input: {
    userId: string;
    amount: bigint;
    reference: string;
  }): Promise<void> {
    await this.queueOptionalEmail({
      userId: input.userId,
      type: 'TRANSFER_FAILED',
      reference: input.reference,
      subject: 'Your PaySplit beneficiary transfer failed',
      headline: 'Transfer failed',
      message: `A beneficiary transfer of ${input.amount.toString()} kobo failed. Reserved funds were returned to your salary account. Reference: ${input.reference}.`,
    });
  }
}

export default NotificationService;
