import { Resend } from 'resend';

import { env } from '../../config/env.js';
import type {
  IEmailDeliveryResult,
  IEmailMessage,
} from '../../interfaces/email.interface.js';
import ResendDeliveryError from './resend.error.js';

class ResendClient {
  private readonly client: Resend;

  constructor(apiKey?: string) {
    const resendApiKey = apiKey ?? env.RESEND_API_KEY;

    if (!resendApiKey) {
      throw new Error('RESEND_API_KEY is not configured.');
    }

    this.client = new Resend(resendApiKey);
  }

  async sendEmail(message: IEmailMessage): Promise<IEmailDeliveryResult> {
    try {
      const emailFrom = env.EMAIL_FROM;

      if (!emailFrom) {
        throw new ResendDeliveryError('EMAIL_FROM is not configured.');
      }

      const { data, error } = await this.client.emails.send({
        from: emailFrom,
        to: message.to,
        subject: message.subject,
        html: message.html,
        text: message.text,
      });

      if (error) {
        throw new ResendDeliveryError(error.message);
      }

      if (!data?.id) {
        throw new ResendDeliveryError(
          'Resend did not return an email delivery ID.',
        );
      }

      return { messageId: data.id };
    } catch (error) {
      if (error instanceof ResendDeliveryError) {
        throw error;
      }

      throw new ResendDeliveryError(
        error instanceof Error
          ? error.message
          : 'An unexpected error occurred during email delivery.',
      );
    }
  }
}

export default ResendClient;
