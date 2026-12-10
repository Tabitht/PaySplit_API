import { Router } from 'express';

import { authenticate } from '../dependencies/auth.dependencies.js';
import { walletController } from '../dependencies/wallet.dependencies.js';

import validateRequest from '../middleware/validation.middleware.js';

import {
  createWalletSchema,
  updateWalletSchema,
} from '../schemas/wallet.schema.js';

const router: Router = Router();

/**
 * @openapi
 * tags:
 *   - name: Wallets
 *     description: Manage user wallets and view wallet activity
 */

/**
 * @openapi
 * /wallets:
 *   post:
 *     summary: Create a wallet
 *     description: Creates a wallet for the authenticated user. Wallet creation does not require completed KYC.
 *     tags: [Wallets]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - name
 *               - category
 *             properties:
 *               name:
 *                 type: string
 *                 minLength: 2
 *                 maxLength: 50
 *                 example: Emergency Fund
 *               category:
 *                 type: string
 *                 enum: [SAVINGS, EMERGENCY, RENT, BILLS, EDUCATION, TRAVEL, INVESTMENT, OTHER]
 *                 example: EMERGENCY
 *               description:
 *                 type: string
 *                 nullable: true
 *                 example: Savings for unexpected expenses
 *               targetAmount:
 *                 type: string
 *                 pattern: '^[1-9]\d*$'
 *                 example: '500000'
 *                 description: Target amount in kobo.
 *     responses:
 *       201:
 *         description: Wallet created successfully.
 *       400:
 *         description: Invalid request body.
 *       401:
 *         description: Authentication required.
 *       409:
 *         description: A wallet with this name already exists.
 */
router.post(
  '/',
  authenticate,
  validateRequest(createWalletSchema),
  walletController.createWallet,
);

/**
 * @openapi
 * /wallets:
 *   get:
 *     summary: Get all wallets
 *     description: Retrieves all active wallets belonging to the authenticated user.
 *     tags: [Wallets]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Wallets retrieved successfully.
 *       401:
 *         description: Authentication required.
 */
router.get('/', authenticate, walletController.getWallets);

/**
 * @openapi
 * /wallets/{walletId}:
 *   get:
 *     summary: Get wallet details
 *     description: Retrieves a wallet, its balances, allocation summaries and transaction history.
 *     tags: [Wallets]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: walletId
 *         required: true
 *         schema:
 *           type: string
 *         description: Wallet ID.
 *     responses:
 *       200:
 *         description: Wallet retrieved successfully.
 *       401:
 *         description: Authentication required.
 *       404:
 *         description: Wallet not found.
 */
router.get('/:walletId', authenticate, walletController.getWalletById);

/**
 * @openapi
 * /wallets/{walletId}:
 *   patch:
 *     summary: Update a wallet
 *     description: Updates the name, category, description or target amount of an existing wallet.
 *     tags: [Wallets]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: walletId
 *         required: true
 *         schema:
 *           type: string
 *         description: Wallet ID.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             minProperties: 1
 *             properties:
 *               name:
 *                 type: string
 *                 minLength: 2
 *                 maxLength: 50
 *               category:
 *                 type: string
 *                 enum: [SAVINGS, EMERGENCY, RENT, BILLS, EDUCATION, TRAVEL, INVESTMENT, OTHER]
 *               description:
 *                 type: string
 *                 nullable: true
 *               targetAmount:
 *                 type: string
 *                 nullable: true
 *                 pattern: '^[1-9]\d*$'
 *                 description: Target amount in kobo. Set to null to remove the target.
 *     responses:
 *       200:
 *         description: Wallet updated successfully.
 *       400:
 *         description: Invalid request body.
 *       401:
 *         description: Authentication required.
 *       404:
 *         description: Wallet not found.
 *       409:
 *         description: A wallet with this name already exists.
 */
router.patch(
  '/:walletId',
  authenticate,
  validateRequest(updateWalletSchema),
  walletController.updateWallet,
);

/**
 * @openapi
 * /wallets/{walletId}:
 *   delete:
 *     summary: Delete a wallet
 *     description: Soft-deletes a wallet. Wallets with a non-zero balance or pending transactions cannot be deleted.
 *     tags: [Wallets]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: walletId
 *         required: true
 *         schema:
 *           type: string
 *         description: Wallet ID.
 *     responses:
 *       200:
 *         description: Wallet deleted successfully.
 *       401:
 *         description: Authentication required.
 *       404:
 *         description: Wallet not found or cannot be deleted.
 */
router.delete('/:walletId', authenticate, walletController.deleteWallet);

export default router;
