import { Router } from 'express';

import { authenticate } from '../dependencies/auth.dependencies.js';
import { salaryAccountController } from '../dependencies/salaryAccount.dependencies.js';
import { requireCompletedOnboarding } from '../dependencies/onboarding.dependencies.js';

import validateRequest from '../middleware/validation.middleware.js';

import {
  submitPaystackIdentificationSchema,
  updateSalarySettingsSchema,
} from '../schemas/salaryAccount.schema.js';

const salaryAccountRouter: Router = Router();

/**
 * @openapi
 * /api/v1/salary-account:
 *   get:
 *     summary: Get the authenticated user's salary account
 *     tags: [Salary Account]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Salary account retrieved successfully.
 *       401:
 *         description: Authentication required.
 */
salaryAccountRouter.get(
  '/salary-account',
  authenticate,
  salaryAccountController.getSalaryAccount.bind(salaryAccountController),
);

/**
 * @openapi
 * /api/v1/salary-account:
 *   post:
 *     summary: Initialize salary account provisioning
 *     description: Creates a Paystack customer profile for the authenticated user. The user must complete onboarding before provisioning.
 *     tags: [Salary Account]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       202:
 *         description: Salary account provisioning initialized or already in progress.
 *       403:
 *         description: Account onboarding is incomplete.
 *       401:
 *         description: Authentication required.
 */
salaryAccountRouter.post(
  '/salary-account',
  authenticate,
  requireCompletedOnboarding,
  salaryAccountController.provisionSalaryAccount.bind(salaryAccountController),
);

/**
 * @openapi
 * /api/v1/salary-account/identification:
 *   post:
 *     summary: Submit Paystack customer identification
 *     description: Submits the user's BVN and personal bank account details to Paystack for dedicated virtual account eligibility validation. Explicit consent is required.
 *     tags: [Salary Account]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - bvn
 *               - accountNumber
 *               - bankCode
 *               - consent
 *             properties:
 *               bvn:
 *                 type: string
 *                 example: '222222222221'
 *               accountNumber:
 *                 type: string
 *                 example: '0111111111'
 *               bankCode:
 *                 type: string
 *                 example: '007'
 *               consent:
 *                 type: boolean
 *                 example: true
 *     responses:
 *       202:
 *         description: Identification submitted and awaiting Paystack verification.
 *       400:
 *         description: Invalid identification details or missing consent.
 *       403:
 *         description: Account onboarding is incomplete.
 *       409:
 *         description: Identification is already being processed.
 *       401:
 *         description: Authentication required.
 */
salaryAccountRouter.post(
  '/salary-account/identification',
  authenticate,
  requireCompletedOnboarding,
  validateRequest(submitPaystackIdentificationSchema),
  salaryAccountController.submitCustomerIdentification.bind(
    salaryAccountController,
  ),
);

/**
 * @openapi
 * /api/v1/salary-settings:
 *   get:
 *     summary: Get expected salary settings
 *     description: Retrieves the user's expected monthly salary day, timezone and next estimated salary date. The estimated date does not trigger a salary split.
 *     tags: [Salary Settings]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Salary settings retrieved successfully.
 *       401:
 *         description: Authentication required.
 */
salaryAccountRouter.get(
  '/salary-settings',
  authenticate,
  salaryAccountController.getSalarySettings.bind(salaryAccountController),
);

/**
 * @openapi
 * /api/v1/salary-settings:
 *   patch:
 *     summary: Update expected salary settings
 *     description: Sets or clears the expected monthly salary day and optionally updates the user's timezone.
 *     tags: [Salary Settings]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - expectedSalaryDay
 *             properties:
 *               expectedSalaryDay:
 *                 type: integer
 *                 minimum: 1
 *                 maximum: 31
 *                 nullable: true
 *                 example: 25
 *               timezone:
 *                 type: string
 *                 example: Africa/Lagos
 *     responses:
 *       200:
 *         description: Salary settings updated successfully.
 *       400:
 *         description: Invalid salary settings.
 *       401:
 *         description: Authentication required.
 */
salaryAccountRouter.patch(
  '/salary-settings',
  authenticate,
  validateRequest(updateSalarySettingsSchema),
  salaryAccountController.updateSalarySettings.bind(salaryAccountController),
);

export default salaryAccountRouter;
