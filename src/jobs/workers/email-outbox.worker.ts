import type { Logger } from 'pino';

import EmailOutboxService from '../../services/email-outbox.service.js';

const POLLING_INTERVAL_MS = 5_000;

class EmailOutboxWorker {
  private interval: NodeJS.Timeout | null = null;
  private isProcessing = false;
  private isRunning = false;

  constructor(
    private readonly emailOutboxService: EmailOutboxService,
    private readonly logger: Logger,
  ) {}

  start(): void {
    if (this.isRunning) {
      this.logger.warn('Email outbox worker is already running.');
      return;
    }

    this.isRunning = true;

    this.logger.info('Email outbox worker started.');

    void this.process();

    this.interval = setInterval(() => {
      void this.process();
    }, POLLING_INTERVAL_MS);
  }

  async stop(): Promise<void> {
    if (!this.isRunning) {
      return;
    }

    this.isRunning = false;

    if (this.interval) {
      clearInterval(this.interval);
      this.interval = null;
    }

    this.logger.info('Stopping email outbox worker.');

    while (this.isProcessing) {
      await new Promise<void>((resolve) => {
        setTimeout(resolve, 100);
      });
    }

    this.logger.info('Email outbox worker stopped.');
  }

  private async process(): Promise<void> {
    if (!this.isRunning || this.isProcessing) {
      return;
    }

    this.isProcessing = true;

    try {
      const summary = await this.emailOutboxService.processPendingEmails();

      if (summary.claimed > 0) {
        this.logger.info(
          {
            ...summary,
          },
          'Email outbox batch processed.',
        );
      }
    } catch (error: unknown) {
      this.logger.error(
        { err: error },
        'Email outbox worker encountered an unexpected error.',
      );
    } finally {
      this.isProcessing = false;
    }
  }
}

export default EmailOutboxWorker;
