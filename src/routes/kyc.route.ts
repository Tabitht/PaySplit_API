import { Router } from 'express';
import type { RequestHandler } from 'express';

import KycController from '../controllers/kyc.controller.js';
import kycRouteDependencies from '../dependencies/kyc.dependencies.js';

interface IKycRouteDependencies {
  controller: KycController;
  authenticate: RequestHandler;
  validateKycSubmission: RequestHandler;
  kycRateLimiter: RequestHandler;
}

const createKycRouter = ({
  controller,
  authenticate,
  validateKycSubmission,
  kycRateLimiter,
}: IKycRouteDependencies): Router => {
  const router = Router();

  /**
   * @openapi
   * /api/v1/kyc:
   *   get:
   *     summary: Get the authenticated user's KYC profile
   *     description: Retrieves the user's KYC status, submitted identity type, masked identity number, and verification history.
   *     tags:
   *       - KYC
   *     security:
   *       - bearerAuth: []
   *     responses:
   *       200:
   *         description: KYC profile retrieved successfully, or no profile exists yet.
   *       401:
   *         description: Authentication is required.
   *       500:
   *         description: Internal server error.
   */
  router.get('/', authenticate, controller.getProfile);

  /**
   * @openapi
   * /api/v1/kyc/identity:
   *   post:
   *     summary: Submit BVN or NIN for identity verification
   *     description: Submits a Nigerian user's BVN or NIN to the configured identity verification provider. The user's email must be verified and their country and phone number must be completed before submission. A successful identity lookup does not automatically approve KYC.
   *     tags:
   *       - KYC
   *     security:
   *       - bearerAuth: []
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             type: object
   *             required:
   *               - identityType
   *               - identityNumber
   *             properties:
   *               identityType:
   *                 type: string
   *                 enum:
   *                   - BVN
   *                   - NIN
   *                 example: BVN
   *               identityNumber:
   *                 type: string
   *                 description: The 11-digit BVN or NIN.
   *                 minLength: 11
   *                 maxLength: 11
   *                 example: '22222222222'
   *     responses:
   *       200:
   *         description: Identity verification result recorded.
   *       400:
   *         description: Invalid identity details or incomplete user profile.
   *       401:
   *         description: Authentication is required.
   *       403:
   *         description: Email verification is required.
   *       409:
   *         description: An active or completed KYC verification already exists.
   *       422:
   *         description: Unsupported identity type or jurisdiction.
   *       429:
   *         description: KYC submission rate limit exceeded.
   *       503:
   *         description: Identity verification provider is temporarily unavailable.
   */
  router.post(
    '/identity',
    authenticate,
    kycRateLimiter,
    validateKycSubmission,
    controller.submitIdentity,
  );

  return router;
};

const kycRouter = createKycRouter(kycRouteDependencies);

export default kycRouter;
