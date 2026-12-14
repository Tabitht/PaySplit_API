import { randomUUID } from 'node:crypto';
import type { Logger } from 'pino';

import EmailOutboxRepository from '../repositories/email-outbox.repository.js';
import type { IClaimedOutboxEmail } from '../interfaces/email-outbox.interface.js';

import ResendClient from '../integrations/resend/resend.client.js';

import {
  createNotificationEmail,
  createPasswordResetEmail,
  createVerificationEmail,
} from '../integrations/resend/templates/index.js';

import { decryptPayload } from '../utils/encryption.util.js';

interface IEmailPayload {
  firstName: string;
  verificationUrl?: string;
  resetUrl?: string;
  subject?: string;
  headline?: string;
  message?: string;
  actionUrl?: string;
}

interface IEmailProcessingSummary {
  claimed: number;
  sent: number;
  failed: number;
}

const BATCH_SIZE = 10;
const STALE_LOCK_DURATION_MS = 5 * 60 * 1000;

const BASE_RETRY_DELAY_MS = 60 * 1000;
const MAX_RETRY_DELAY_MS = 60 * 60 * 1000;

class EmailOutboxService {
  constructor(
    private readonly repository: EmailOutboxRepository,
    private readonly resendClient: ResendClient,
    private readonly logger: Logger,
  ) {}

  async processPendingEmails(): Promise<IEmailProcessingSummary> {
    const now = new Date();

    const emails = await this.repository.claimAvailableEmails({
      limit: BATCH_SIZE,
      now,
      staleLockBefore: new Date(now.getTime() - STALE_LOCK_DURATION_MS),
      lockToken: randomUUID(),
    });

    const summary: IEmailProcessingSummary = {
      claimed: emails.length,
      sent: 0,
      failed: 0,
    };

    for (const email of emails) {
      try {
        const result = await this.deliverEmail(email);

        summary.sent += 1;

        try {
          const markedAsSent = await this.repository.markEmailAsSent({
            emailId: email.id,
            lockToken: email.lockToken,
            sentAt: new Date(),
          });

          if (!markedAsSent) {
            this.logger.warn(
              {
                emailId: email.id,
                emailType: email.type,
                providerMessageId: result.messageId,
              },
              'Email was delivered, but its outbox record could not be marked as sent. The processing lock may no longer be valid.',
            );

            continue;
          }

          this.logger.info(
            {
              emailId: email.id,
              emailType: email.type,
              providerMessageId: result.messageId,
            },
            'Email delivered successfully.',
          );
        } catch (error: unknown) {
          this.logger.error(
            {
              emailId: email.id,
              emailType: email.type,
              providerMessageId: result.messageId,
              err: error,
            },
            'Email was delivered, but updating its outbox status failed.',
          );
        }
      } catch (error: unknown) {
        summary.failed += 1;

        this.logger.error(
          {
            emailId: email.id,
            emailType: email.type,
            attempt: email.attempts,
            maxAttempts: email.maxAttempts,
            err: error,
          },
          'Email delivery failed.',
        );

        await this.scheduleRetry(email, error);
      }
    }

    return summary;
  }

  private async deliverEmail(
    email: IClaimedOutboxEmail,
  ): Promise<{ messageId: string }> {
    const plaintext = decryptPayload(email.encryptedPayload);
    const payload = this.parsePayload(plaintext);

    let message;

    switch (email.type) {
      case 'VERIFY_EMAIL': {
        if (!payload.verificationUrl) {
          throw new Error(
            'Verification email payload is missing its verification URL.',
          );
        }

        message = createVerificationEmail({
          to: email.recipient,
          firstName: payload.firstName,
          verificationUrl: payload.verificationUrl,
        });

        break;
      }

      case 'RESET_PASSWORD': {
        if (!payload.resetUrl) {
          throw new Error(
            'Password reset email payload is missing its reset URL.',
          );
        }

        message = createPasswordResetEmail({
          to: email.recipient,
          firstName: payload.firstName,
          resetUrl: payload.resetUrl,
        });

        break;
      }

      case 'KYC_STATUS_UPDATE':
      case 'SALARY_ACCOUNT_ASSIGNED':
      case 'SALARY_RECEIVED':
      case 'TRANSFER_RECEIPT':
      case 'TRANSFER_FAILED':
      case 'MONTHLY_SUMMARY': {
        if (!payload.subject || !payload.headline || !payload.message) {
          throw new Error(
            'Notification email payload is missing its subject, headline or message.',
          );
        }

        message = createNotificationEmail({
          to: email.recipient,
          firstName: payload.firstName,
          subject: payload.subject,
          headline: payload.headline,
          message: payload.message,
          actionUrl: payload.actionUrl,
        });

        break;
      }

      default: {
        throw new Error(`Unsupported email type: ${email.type}`);
      }
    }

    return this.resendClient.sendEmail(message);
  }

  private parsePayload(plaintext: string): IEmailPayload {
    const parsed: unknown = JSON.parse(plaintext);

    if (
      typeof parsed !== 'object' ||
      parsed === null ||
      Array.isArray(parsed)
    ) {
      throw new Error('Invalid email payload.');
    }

    const record = parsed as Record<string, unknown>;

    if (
      typeof record['firstName'] !== 'string' ||
      record['firstName'].trim().length === 0
    ) {
      throw new Error('Email payload is missing a valid first name.');
    }

    const payload: IEmailPayload = {
      firstName: record['firstName'],
    };

    if (typeof record['verificationUrl'] === 'string') {
      payload.verificationUrl = record['verificationUrl'];
    }

    if (typeof record['resetUrl'] === 'string') {
      payload.resetUrl = record['resetUrl'];
    }

    for (const key of [
      'subject',
      'headline',
      'message',
      'actionUrl',
    ] as const) {
      if (typeof record[key] === 'string') {
        payload[key] = record[key];
      }
    }

    return payload;
  }

  private async scheduleRetry(
    email: IClaimedOutboxEmail,
    error: unknown,
  ): Promise<void> {
    const retryDelay = Math.min(
      BASE_RETRY_DELAY_MS * 2 ** (email.attempts - 1),
      MAX_RETRY_DELAY_MS,
    );

    const retryAt = new Date(Date.now() + retryDelay);

    try {
      const updated = await this.repository.scheduleEmailRetry({
        emailId: email.id,
        lockToken: email.lockToken,
        attempts: email.attempts,
        maxAttempts: email.maxAttempts,
        retryAt,
        error:
          error instanceof Error
            ? error.message
            : 'Unknown email delivery error.',
      });

      if (!updated) {
        this.logger.warn(
          {
            emailId: email.id,
            emailType: email.type,
          },
          'Email retry status could not be updated because the processing lock is no longer valid.',
        );

        return;
      }

      if (email.attempts >= email.maxAttempts) {
        this.logger.error(
          {
            emailId: email.id,
            emailType: email.type,
            attempts: email.attempts,
          },
          'Email delivery exhausted all retry attempts.',
        );

        return;
      }

      this.logger.warn(
        {
          emailId: email.id,
          emailType: email.type,
          attempt: email.attempts,
          retryAt,
        },
        'Email scheduled for another delivery attempt.',
      );
    } catch (retryError: unknown) {
      this.logger.error(
        {
          emailId: email.id,
          emailType: email.type,
          err: retryError,
        },
        'Failed to schedule email retry.',
      );
    }
  }
}

export default EmailOutboxService;
