import { Router } from 'express';

import { authenticate } from '../dependencies/auth.dependencies.js';
import { requireCompletedOnboarding } from '../dependencies/onboarding.dependencies.js';
import { beneficiaryTransferController } from '../dependencies/beneficiaryTransfer.dependencies.js';
import validateRequest from '../middleware/validation.middleware.js';
import { submitBeneficiaryTransferOtpSchema } from '../schemas/beneficiaryTransfer.schema.js';

const router: Router = Router();

/**
 * @openapi
 * /beneficiary-transfers/otp:
 *   post:
 *     summary: Authorize a pending beneficiary transfer
 *     description: Submits the Paystack test-mode OTP for a transfer awaiting authorization. The transfer reference is returned with split execution history.
 *     tags: [Beneficiaries]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [reference, otp]
 *             properties:
 *               reference:
 *                 type: string
 *                 example: PS9901ad849fe84e69b68f7fcbf6949a81
 *               otp:
 *                 type: string
 *                 pattern: '^\d{4,8}$'
 *                 example: '123456'
 *     responses:
 *       200:
 *         description: Transfer authorization submitted to Paystack.
 *       400:
 *         description: Invalid request body.
 *       401:
 *         description: Authentication required.
 *       403:
 *         description: Account onboarding is incomplete.
 *       409:
 *         description: Transfer is not waiting for OTP authorization.
 *       422:
 *         description: Paystack rejected the OTP.
 *       503:
 *         description: Transfer outcome is being reconciled with Paystack.
 */
router.post(
  '/otp',
  authenticate,
  requireCompletedOnboarding,
  validateRequest(submitBeneficiaryTransferOtpSchema),
  beneficiaryTransferController.submitOtp.bind(beneficiaryTransferController),
);

export default router;
