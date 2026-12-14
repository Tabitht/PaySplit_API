import type { Request, Response } from 'express';

import type {
  IStatementQuery,
  ITransactionQuery,
  ITransactionService,
} from '../interfaces/transaction.interface.js';

class TransactionController {
  constructor(private readonly transactionService: ITransactionService) {}

  getTransactions = async (req: Request, res: Response): Promise<void> => {
    const query = req.query as unknown as Omit<ITransactionQuery, 'userId'>;
    const result = await this.transactionService.getTransactions(
      req.auth!.id,
      query,
    );

    res.status(200).json({
      success: true,
      message: 'Transactions retrieved successfully.',
      data: result,
    });
  };

  getTransaction = async (req: Request, res: Response): Promise<void> => {
    const transaction = await this.transactionService.getTransaction(
      req.auth!.id,
      req.params['transactionId'] as string,
    );

    res.status(200).json({
      success: true,
      message: 'Transaction retrieved successfully.',
      data: transaction,
    });
  };

  getReceipt = async (req: Request, res: Response): Promise<void> => {
    const receipt = await this.transactionService.getReceipt(
      req.auth!.id,
      req.params['transactionId'] as string,
    );

    res.status(200).json({
      success: true,
      message: 'Transaction receipt retrieved successfully.',
      data: receipt,
    });
  };

  downloadReceiptPdf = async (req: Request, res: Response): Promise<void> => {
    const receipt = await this.transactionService.getReceipt(
      req.auth!.id,
      req.params['transactionId'] as string,
    );
    const pdf = await this.transactionService.createReceiptPdf(receipt);

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="paysplit-receipt-${receipt.reference}.pdf"`,
    );
    res.status(200).send(pdf);
  };

  downloadStatementCsv = async (req: Request, res: Response): Promise<void> => {
    const query = req.query as unknown as Omit<IStatementQuery, 'userId'>;
    const statement = await this.transactionService.getStatement(
      req.auth!.id,
      query,
    );
    const csv = this.transactionService.createStatementCsv(statement);

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="paysplit-statement-${statement.from.toISOString().slice(0, 10)}-${statement.to.toISOString().slice(0, 10)}.csv"`,
    );
    res.status(200).send(csv);
  };

  downloadStatementPdf = async (req: Request, res: Response): Promise<void> => {
    const query = req.query as unknown as Omit<IStatementQuery, 'userId'>;
    const statement = await this.transactionService.getStatement(
      req.auth!.id,
      query,
    );
    const pdf = await this.transactionService.createStatementPdf(statement);

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="paysplit-statement-${statement.from.toISOString().slice(0, 10)}-${statement.to.toISOString().slice(0, 10)}.pdf"`,
    );
    res.status(200).send(pdf);
  };
}

export default TransactionController;
