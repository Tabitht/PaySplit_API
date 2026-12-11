import { createTransport } from 'nodemailer';
import type { Transporter } from 'nodemailer';
import type { Logger } from 'pino';

import { env } from '../../config/env.js';
import type {
  IEmailDeliveryClient,
  IEmailDeliveryResult,
  IEmailMessage,
} from '../../interfaces/email.interface.js';
import SmtpDeliveryError from './smtp.error.js';

export interface ISmtpConfig {
  host: string;
  port: number;
  user: string;
  password: string;
  emailFrom: string;
}

class SmtpClient implements IEmailDeliveryClient {
  private readonly transporter: Transporter;

  private readonly emailFrom: string;

  constructor(
    private readonly logger: Logger,
    config?: ISmtpConfig,
  ) {
    const smtpConfig = config ?? this.getConfigFromEnv();

    this.emailFrom = smtpConfig.emailFrom;
    this.transporter = createTransport({
      host: smtpConfig.host,
      port: smtpConfig.port,
      secure: smtpConfig.port === 465,
      auth: {
        user: smtpConfig.user,
        pass: smtpConfig.password,
      },
    });
  }

  async sendEmail(message: IEmailMessage): Promise<IEmailDeliveryResult> {
    this.logger.debug(
      { provider: 'smtp', subject: message.subject },
      'Starting SMTP email delivery.',
    );

    try {
      const result = await this.transporter.sendMail({
        from: this.emailFrom,
        to: message.to,
        subject: message.subject,
        html: message.html,
        text: message.text,
      });

      if (!result.messageId) {
        throw new SmtpDeliveryError(
          'SMTP did not return an email delivery ID.',
        );
      }

      this.logger.info(
        { provider: 'smtp', messageId: result.messageId },
        'SMTP email delivered successfully.',
      );

      return { messageId: result.messageId };
    } catch (error: unknown) {
      this.logger.error(
        {
          provider: 'smtp',
          errorType: error instanceof Error ? error.name : 'UnknownError',
        },
        'SMTP email delivery failed.',
      );

      if (error instanceof SmtpDeliveryError) {
        throw error;
      }

      throw new SmtpDeliveryError(
        error instanceof Error
          ? error.message
          : 'An unexpected error occurred during SMTP email delivery.',
      );
    }
  }

  private getConfigFromEnv(): ISmtpConfig {
    const host = env.SMTP_HOST;
    const user = env.SMTP_USER;
    const password = env.SMTP_PASSWORD;
    const emailFrom = env.EMAIL_FROM;

    if (!host) {
      throw new SmtpDeliveryError('SMTP_HOST is not configured.');
    }

    if (!user) {
      throw new SmtpDeliveryError('SMTP_USER is not configured.');
    }

    if (!password) {
      throw new SmtpDeliveryError('SMTP_PASSWORD is not configured.');
    }

    if (!emailFrom) {
      throw new SmtpDeliveryError('EMAIL_FROM is not configured.');
    }

    return {
      host,
      port: env.SMTP_PORT,
      user,
      password,
      emailFrom,
    };
  }
}

export default SmtpClient;
