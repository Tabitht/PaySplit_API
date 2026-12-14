import { Router } from 'express';

import { authenticate } from '../dependencies/auth.dependencies.js';
import { transactionController } from '../dependencies/transaction.dependencies.js';
import { validateQuery } from '../middleware/validation.middleware.js';
import {
  statementQuerySchema,
  transactionQuerySchema,
} from '../schemas/transaction.schema.js';

const transactionRouter: Router = Router();

/**
 * @openapi
 * /transactions:
 *   get:
 *     summary: List authenticated user's transactions
 *     description: Lists authoritative financial transactions with filters, search and pagination.
 *     tags: [Transactions]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: type
 *         schema:
 *           type: string
 *           enum: [SALARY_RECEIVED, WALLET_ALLOCATION, BENEFICIARY_TRANSFER, WALLET_TO_SALARY, FEE, REFUND, REVERSAL]
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *           enum: [PENDING, SUCCESSFUL, FAILED, REVERSED, RETRYING]
 *       - in: query
 *         name: walletId
 *         schema:
 *           type: string
 *       - in: query
 *         name: beneficiaryId
 *         schema:
 *           type: string
 *       - in: query
 *         name: from
 *         schema:
 *           type: string
 *           format: date-time
 *       - in: query
 *         name: to
 *         schema:
 *           type: string
 *           format: date-time
 *       - in: query
 *         name: search
 *         schema:
 *           type: string
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *           minimum: 1
 *           default: 1
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           minimum: 1
 *           maximum: 100
 *           default: 20
 *     responses:
 *       200:
 *         description: Transactions retrieved successfully.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/TransactionPageResponse'
 *       400:
 *         description: Invalid query parameters.
 *       401:
 *         description: Authentication required.
 */
transactionRouter.get(
  '/',
  authenticate,
  validateQuery(transactionQuerySchema),
  transactionController.getTransactions,
);

/**
 * @openapi
 * /transactions/statements/csv:
 *   get:
 *     summary: Download a CSV account statement
 *     tags: [Transactions]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: from
 *         required: true
 *         schema:
 *           type: string
 *           format: date-time
 *       - in: query
 *         name: to
 *         required: true
 *         schema:
 *           type: string
 *           format: date-time
 *     responses:
 *       200:
 *         description: CSV statement downloaded.
 *         content:
 *           text/csv:
 *             schema:
 *               type: string
 *       400:
 *         description: Invalid date range.
 *       401:
 *         description: Authentication required.
 */
transactionRouter.get(
  '/statements/csv',
  authenticate,
  validateQuery(statementQuerySchema),
  transactionController.downloadStatementCsv,
);

/**
 * @openapi
 * /transactions/statements/pdf:
 *   get:
 *     summary: Download a PDF account statement
 *     tags: [Transactions]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: from
 *         required: true
 *         schema:
 *           type: string
 *           format: date-time
 *       - in: query
 *         name: to
 *         required: true
 *         schema:
 *           type: string
 *           format: date-time
 *     responses:
 *       200:
 *         description: PDF statement downloaded.
 *         content:
 *           application/pdf:
 *             schema:
 *               type: string
 *               format: binary
 *       400:
 *         description: Invalid date range.
 *       401:
 *         description: Authentication required.
 */
transactionRouter.get(
  '/statements/pdf',
  authenticate,
  validateQuery(statementQuerySchema),
  transactionController.downloadStatementPdf,
);

/**
 * @openapi
 * /transactions/{transactionId}:
 *   get:
 *     summary: Get transaction details
 *     tags: [Transactions]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: transactionId
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Transaction retrieved successfully.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/TransactionDetailsResponse'
 *       401:
 *         description: Authentication required.
 *       404:
 *         description: Transaction not found.
 */
transactionRouter.get(
  '/:transactionId',
  authenticate,
  transactionController.getTransaction,
);

/**
 * @openapi
 * /transactions/{transactionId}/receipt:
 *   get:
 *     summary: Get a successful transaction receipt
 *     tags: [Transactions]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: transactionId
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Receipt retrieved successfully.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/TransactionReceiptResponse'
 *       401:
 *         description: Authentication required.
 *       404:
 *         description: Transaction not found.
 *       409:
 *         description: Receipt is unavailable for a non-successful transaction.
 */
transactionRouter.get(
  '/:transactionId/receipt',
  authenticate,
  transactionController.getReceipt,
);

/**
 * @openapi
 * /transactions/{transactionId}/receipt.pdf:
 *   get:
 *     summary: Download a successful transaction receipt PDF
 *     tags: [Transactions]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: transactionId
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Receipt PDF downloaded.
 *         content:
 *           application/pdf:
 *             schema:
 *               type: string
 *               format: binary
 *       401:
 *         description: Authentication required.
 *       404:
 *         description: Transaction not found.
 *       409:
 *         description: Receipt is unavailable for a non-successful transaction.
 */
transactionRouter.get(
  '/:transactionId/receipt.pdf',
  authenticate,
  transactionController.downloadReceiptPdf,
);

export default transactionRouter;
