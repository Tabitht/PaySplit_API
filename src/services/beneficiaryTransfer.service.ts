import type { Logger } from 'pino';

import type {
  IBeneficiaryTransferRepository,
  IBeneficiaryTransferService,
  IBeneficiaryTransferRecord,
} from '../interfaces/beneficiaryTransfer.interface.js';
import type { INotificationService } from '../interfaces/notification.interface.js';
import PaystackTransferIntegration, {
  PaystackTransferError,
  type PaystackTransferResult,
} from '../integrations/paystack/paystackTransfer.integration.js';
import { decryptPayload } from '../utils/encryption.util.js';
import { AppError } from '../utils/appError.util.js';

const RECONCILIATION_INTERVAL_MS = 60_000;

class BeneficiaryTransferService implements IBeneficiaryTransferService {
  constructor(
    private readonly repository: IBeneficiaryTransferRepository,
    private readonly paystack: PaystackTransferIntegration,
    private readonly logger: Logger,
    private readonly notificationService?: INotificationService,
  ) {}

  private getRetryTime(attempts: number): Date {
    const delay = Math.min(
      RECONCILIATION_INTERVAL_MS * 2 ** Math.min(attempts, 6),
      60 * 60 * 1000,
    );
    return new Date(Date.now() + delay);
  }

  private async applyProviderResult(
    transfer: IBeneficiaryTransferRecord,
    result: PaystackTransferResult,
  ): Promise<void> {
    if (result.reference !== transfer.reference) {
      await this.repository.setTransferUnknown(
        transfer.id,
        this.getRetryTime(transfer.attempts),
      );
      return;
    }

    switch (result.status.toLowerCase()) {
      case 'success':
        await this.repository.completeTransfer({
          transferId: transfer.id,
          successful: true,
          transferCode: result.transferCode,
        });
        await this.notificationService?.notifyTransferReceipt({
          userId: transfer.userId,
          amount: transfer.amount,
          reference: transfer.reference,
        });
        return;
      case 'failed':
      case 'reversed':
        await this.repository.completeTransfer({
          transferId: transfer.id,
          successful: false,
          transferCode: result.transferCode,
          reason: 'Paystack reported that the transfer failed.',
        });
        await this.notificationService?.notifyTransferFailed({
          userId: transfer.userId,
          amount: transfer.amount,
          reference: transfer.reference,
        });
        return;
      case 'otp':
        await this.repository.setTransferPending({
          transferId: transfer.id,
          transferCode: result.transferCode,
          message: result.transferCode
            ? 'Paystack requires transfer authorization. Submit the OTP from your Paystack test account.'
            : 'Paystack is awaiting transfer authorization; the transfer will be checked again.',
          nextAttemptAt: result.transferCode
            ? null
            : this.getRetryTime(transfer.attempts),
        });
        return;
      default:
        await this.repository.setTransferPending({
          transferId: transfer.id,
          transferCode: result.transferCode,
          message: null,
          nextAttemptAt: this.getRetryTime(transfer.attempts),
        });
    }
  }

  private async createRecipient(
    transfer: IBeneficiaryTransferRecord,
  ): Promise<string> {
    const recipientCode = await this.paystack.createRecipient({
      name: transfer.beneficiary.accountName ?? transfer.beneficiary.name,
      accountNumber: decryptPayload(
        transfer.beneficiary.accountNumberEncrypted,
      ),
      bankCode: transfer.beneficiary.bankCode,
    });
    await this.repository.setRecipientCode(transfer.id, recipientCode);
    return recipientCode;
  }

  async processNextTransfer(): Promise<boolean> {
    const transfer = await this.repository.claimNextTransfer(new Date());
    if (!transfer) {
      return false;
    }

    const isReconciliation =
      transfer.status !== 'QUEUED' && transfer.submittedAt !== null;

    try {
      if (isReconciliation) {
        const result = await this.paystack.verifyTransfer(transfer.reference);
        await this.applyProviderResult(transfer, result);
        return true;
      }

      const recipientCode =
        transfer.recipientCode ?? (await this.createRecipient(transfer));
      await this.repository.markTransferSubmitted(transfer.id);
      const result = await this.paystack.initiateTransfer({
        recipientCode,
        amount: transfer.amount,
        reference: transfer.reference,
        reason: transfer.beneficiary.narration ?? 'PaySplit allocation',
      });
      await this.repository.setTransferPending({
        transferId: transfer.id,
        transferCode: result.transferCode,
        message: null,
        nextAttemptAt: this.getRetryTime(transfer.attempts),
      });
      await this.applyProviderResult(transfer, result);
    } catch (error) {
      if (isReconciliation) {
        await this.repository.retryTransferCheck(
          transfer.id,
          this.getRetryTime(transfer.attempts),
        );
        this.logger.warn(
          {
            transferReference: transfer.reference,
            attempt: transfer.attempts,
            errorType: error instanceof Error ? error.name : 'UnknownError',
          },
          'Paystack transfer status could not be verified; reserved funds remain pending.',
        );
        return true;
      }

      if (error instanceof PaystackTransferError && error.outcomeUnknown) {
        await this.repository.setTransferUnknown(
          transfer.id,
          this.getRetryTime(transfer.attempts),
        );
        this.logger.warn(
          {
            transferReference: transfer.reference,
            attempt: transfer.attempts,
            errorType: error.name,
          },
          'Paystack transfer outcome is unknown; reserved funds will remain pending during reconciliation.',
        );
        return true;
      }

      if (
        (error instanceof PaystackTransferError && !error.outcomeUnknown) ||
        (error instanceof AppError && error.statusCode < 500)
      ) {
        await this.repository.completeTransfer({
          transferId: transfer.id,
          successful: false,
          reason: 'Paystack rejected the beneficiary transfer.',
        });
        this.logger.warn(
          {
            transferReference: transfer.reference,
            attempt: transfer.attempts,
            errorType: error instanceof Error ? error.name : 'UnknownError',
          },
          'Paystack rejected a beneficiary transfer; reserved funds were returned.',
        );
        return true;
      }

      await this.repository.setTransferUnknown(
        transfer.id,
        this.getRetryTime(transfer.attempts),
      );
      this.logger.error(
        {
          transferReference: transfer.reference,
          attempt: transfer.attempts,
          errorType: error instanceof Error ? error.name : 'UnknownError',
        },
        'Beneficiary transfer processing failed unexpectedly; funds remain reserved for reconciliation.',
      );
    }

    return true;
  }

  async submitOtp(
    userId: string,
    reference: string,
    otp: string,
  ): Promise<void> {
    const transfer = await this.repository.claimTransferForOtp(
      reference,
      userId,
    );

    if (!transfer) {
      throw new AppError(
        'Transfer not found or it is not waiting for OTP authorization.',
        409,
      );
    }
    if (!transfer.transferCode) {
      await this.repository.restoreOtpPending(transfer.id);
      throw new AppError(
        'Paystack transfer authorization is not available yet.',
        409,
      );
    }

    let result: PaystackTransferResult;
    try {
      result = await this.paystack.finalizeTransfer({
        transferCode: transfer.transferCode,
        otp,
      });
    } catch (error) {
      if (error instanceof PaystackTransferError && error.outcomeUnknown) {
        await this.repository.setTransferUnknown(
          transfer.id,
          this.getRetryTime(transfer.attempts),
        );
        this.logger.warn(
          {
            transferReference: transfer.reference,
            errorType: error.name,
          },
          'Paystack OTP submission outcome is unknown; transfer status will be reconciled.',
        );
        throw new AppError(
          'Paystack did not confirm OTP submission. The transfer is being reconciled before further action.',
          503,
        );
      }

      if (error instanceof PaystackTransferError) {
        await this.repository.restoreOtpPending(transfer.id);
        this.logger.warn(
          {
            transferReference: transfer.reference,
            errorType: error.name,
          },
          'Paystack rejected beneficiary transfer OTP authorization.',
        );
        throw new AppError(
          'Paystack did not accept the OTP. Check the code and try again.',
          422,
        );
      }

      await this.repository.setTransferUnknown(
        transfer.id,
        this.getRetryTime(transfer.attempts),
      );
      this.logger.error(
        {
          transferReference: transfer.reference,
          errorType: error instanceof Error ? error.name : 'UnknownError',
        },
        'Unexpected OTP submission failure; transfer will be reconciled.',
      );
      throw error;
    }

    await this.applyProviderResult(transfer, result);
  }

  async handleProviderEvent(
    reference: string,
    event: 'transfer.success' | 'transfer.failed' | 'transfer.reversed',
  ): Promise<void> {
    const transfer = await this.repository.findTransferByReference(reference);

    await this.repository.completeTransfer({
      reference,
      successful: event === 'transfer.success',
      reason:
        event === 'transfer.success'
          ? null
          : 'Paystack reported that the transfer failed or was reversed.',
    });

    if (transfer) {
      if (event === 'transfer.success') {
        await this.notificationService?.notifyTransferReceipt({
          userId: transfer.userId,
          amount: transfer.amount,
          reference,
        });
      } else {
        await this.notificationService?.notifyTransferFailed({
          userId: transfer.userId,
          amount: transfer.amount,
          reference,
        });
      }
    }
  }
}

export default BeneficiaryTransferService;
