export interface INotificationService {
  notifySalaryReceived(input: {
    userId: string;
    amount: bigint;
    reference: string;
  }): Promise<void>;
  notifyTransferReceipt(input: {
    userId: string;
    amount: bigint;
    reference: string;
  }): Promise<void>;
  notifyTransferFailed(input: {
    userId: string;
    amount: bigint;
    reference: string;
  }): Promise<void>;
}
