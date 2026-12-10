import type { Logger } from 'pino';

import type { IBeneficiaryTransferService } from '../../interfaces/beneficiaryTransfer.interface.js';

const POLLING_INTERVAL_MS = 5_000;

class BeneficiaryTransferWorker {
  private interval: NodeJS.Timeout | null = null;
  private isProcessing = false;
  private isRunning = false;

  constructor(
    private readonly transferService: IBeneficiaryTransferService,
    private readonly logger: Logger,
  ) {}

  start(): void {
    if (this.isRunning) {
      this.logger.warn('Beneficiary transfer worker is already running.');
      return;
    }

    this.isRunning = true;
    this.logger.info('Beneficiary transfer worker started.');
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

    while (this.isProcessing) {
      await new Promise<void>((resolve) => setTimeout(resolve, 100));
    }
    this.logger.info('Beneficiary transfer worker stopped.');
  }

  private async process(): Promise<void> {
    if (!this.isRunning || this.isProcessing) {
      return;
    }

    this.isProcessing = true;
    try {
      while (this.isRunning) {
        const claimed = await this.transferService.processNextTransfer();
        if (!claimed) {
          break;
        }
      }
    } catch (error: unknown) {
      this.logger.error(
        { err: error },
        'Beneficiary transfer worker encountered an unexpected error.',
      );
    } finally {
      this.isProcessing = false;
    }
  }
}

export default BeneficiaryTransferWorker;
