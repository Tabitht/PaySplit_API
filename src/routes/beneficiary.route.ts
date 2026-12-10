import { Router } from 'express';

import { authenticate } from '../dependencies/auth.dependencies.js';
import { beneficiaryController } from '../dependencies/beneficiary.dependencies.js';

import validateRequest from '../middleware/validation.middleware.js';

import {
  lookupBeneficiaryAccountSchema,
  createBeneficiarySchema,
  updateBeneficiarySchema,
} from '../schemas/beneficiary.schema.js';

const router: Router = Router();

/**
 * @swagger
 * tags:
 *   name: Beneficiaries
 *   description: Beneficiary and bank account management
 */

/**
 * @swagger
 * /beneficiaries/banks:
 *   get:
 *     summary: Get supported Nigerian banks
 *     tags: [Beneficiaries]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Supported banks retrieved successfully
 */
router.get(
  '/banks',
  authenticate,
  beneficiaryController.getBanks.bind(beneficiaryController),
);

/**
 * @swagger
 * /beneficiaries/account-lookup:
 *   post:
 *     summary: Resolve a bank account before creating a beneficiary
 *     tags: [Beneficiaries]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - bankCode
 *               - accountNumber
 *             properties:
 *               bankCode:
 *                 type: string
 *                 example: "058"
 *               accountNumber:
 *                 type: string
 *                 example: "0123456789"
 *     responses:
 *       200:
 *         description: Account resolved. User must confirm the returned account name before creating a beneficiary.
 *       422:
 *         description: Account details could not be verified
 *       503:
 *         description: Bank provider unavailable
 */
router.post(
  '/account-lookup',
  authenticate,
  validateRequest(lookupBeneficiaryAccountSchema),
  beneficiaryController.lookupAccount.bind(beneficiaryController),
);

/**
 * @swagger
 * /beneficiaries:
 *   post:
 *     summary: Create a beneficiary after confirming the resolved account name
 *     tags: [Beneficiaries]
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
 *               - bankCode
 *               - accountNumber
 *               - confirmedAccountName
 *             properties:
 *               name:
 *                 type: string
 *                 example: Monthly Rent
 *               category:
 *                 type: string
 *                 enum: [FAMILY, PERSONAL, RENT, UTILITIES, EDUCATION, BILLS, OTHER]
 *               bankCode:
 *                 type: string
 *                 example: "058"
 *               accountNumber:
 *                 type: string
 *                 example: "0123456789"
 *               confirmedAccountName:
 *                 type: string
 *                 example: TABITHA IMAFIDON
 *               narration:
 *                 type: string
 *                 nullable: true
 *                 example: Monthly rent payment
 *     responses:
 *       201:
 *         description: Beneficiary created successfully
 *       422:
 *         description: Account details or confirmed account name are invalid
 */
router.post(
  '/',
  authenticate,
  validateRequest(createBeneficiarySchema),
  beneficiaryController.createBeneficiary.bind(beneficiaryController),
);

/**
 * @swagger
 * /beneficiaries:
 *   get:
 *     summary: Get all beneficiaries belonging to the authenticated user
 *     tags: [Beneficiaries]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Beneficiaries retrieved successfully
 */
router.get(
  '/',
  authenticate,
  beneficiaryController.getBeneficiaries.bind(beneficiaryController),
);

/**
 * @swagger
 * /beneficiaries/{beneficiaryId}:
 *   get:
 *     summary: Get beneficiary details
 *     tags: [Beneficiaries]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: beneficiaryId
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Beneficiary retrieved successfully
 *       404:
 *         description: Beneficiary not found
 */
router.get(
  '/:beneficiaryId',
  authenticate,
  beneficiaryController.getBeneficiaryById.bind(beneficiaryController),
);

/**
 * @swagger
 * /beneficiaries/{beneficiaryId}:
 *   patch:
 *     summary: Update beneficiary details
 *     tags: [Beneficiaries]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: beneficiaryId
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Beneficiary updated successfully
 *       404:
 *         description: Beneficiary not found
 *       422:
 *         description: Updated bank account could not be verified
 */
router.patch(
  '/:beneficiaryId',
  authenticate,
  validateRequest(updateBeneficiarySchema),
  beneficiaryController.updateBeneficiary.bind(beneficiaryController),
);

/**
 * @swagger
 * /beneficiaries/{beneficiaryId}:
 *   delete:
 *     summary: Delete a beneficiary
 *     tags: [Beneficiaries]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: beneficiaryId
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Beneficiary deleted successfully
 *       404:
 *         description: Beneficiary not found
 *       409:
 *         description: Beneficiary has an active split rule
 */
router.delete(
  '/:beneficiaryId',
  authenticate,
  beneficiaryController.deleteBeneficiary.bind(beneficiaryController),
);

export default router;
