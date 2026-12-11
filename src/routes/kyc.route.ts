import express, { Router } from 'express';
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
   * /kyc:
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
   * /kyc/identity:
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

  /**
   * @openapi
   * /kyc/liveness:
   *   post:
   *     summary: Submit a selfie for liveness verification
   *     description: Sends a raw JPEG, PNG, or WebP selfie to Luxand for passive liveness detection. The authenticated user must already have a pending identity verification. A passed result approves the pending KYC profile and latest identity attempt; a failed result keeps the profile pending review.
   *     tags:
   *       - KYC
   *     security:
   *       - bearerAuth: []
   *     requestBody:
   *       required: true
   *       content:
   *         image/jpeg:
   *           schema:
   *             type: string
   *             format: binary
   *         image/png:
   *           schema:
   *             type: string
   *             format: binary
   *         image/webp:
   *           schema:
   *             type: string
   *             format: binary
   *     responses:
   *       200:
   *         description: Liveness result recorded. The response can indicate PASSED or FAILED.
   *         content:
   *           application/json:
   *             schema:
   *               type: object
   *               required:
   *                 - success
   *                 - message
   *                 - data
   *               properties:
   *                 success:
   *                   type: boolean
   *                   example: true
   *                 message:
   *                   type: string
   *                   example: Liveness verification passed.
   *                 data:
   *                   type: object
   *                   required:
   *                     - message
   *                     - isLive
   *                     - confidenceScore
   *                     - livenessStatus
   *                     - profile
   *                   properties:
   *                     message:
   *                       type: string
   *                       example: Liveness verification passed.
   *                     isLive:
   *                       type: boolean
   *                       example: true
   *                     confidenceScore:
   *                       type: number
   *                       nullable: true
   *                       example: 0.98
   *                     livenessStatus:
   *                       type: string
   *                       enum:
   *                         - PENDING
   *                         - PASSED
   *                         - FAILED
   *                       example: PASSED
   *                     profile:
   *                       type: object
   *                       description: Updated KYC profile with its latest verification attempt.
   *                       required:
   *                         - id
   *                         - identityType
   *                         - status
   *                         - livenessStatus
   *                         - verificationAttempts
   *                       properties:
   *                         id:
   *                           type: string
   *                           example: kyc-profile-123
   *                         identityType:
   *                           type: string
   *                           enum:
   *                             - BVN
   *                             - NIN
   *                           nullable: true
   *                           example: BVN
   *                         status:
   *                           type: string
   *                           enum:
   *                             - NOT_STARTED
   *                             - IN_PROGRESS
   *                             - PENDING_REVIEW
   *                             - ACTION_REQUIRED
   *                             - APPROVED
   *                             - REJECTED
   *                             - RE_VERIFICATION_REQUIRED
   *                           example: PENDING_REVIEW
   *                         livenessStatus:
   *                           type: string
   *                           enum:
   *                             - NOT_REQUIRED
   *                             - PENDING
   *                             - PASSED
   *                             - FAILED
   *                           example: PASSED
   *                         verificationAttempts:
   *                           type: array
   *                           items:
   *                             type: object
   *                             required:
   *                               - id
   *                               - identityType
   *                               - status
   *                               - livenessStatus
   *                             properties:
   *                               id:
   *                                 type: string
   *                                 example: attempt-123
   *                               identityType:
   *                                 type: string
   *                                 enum:
   *                                   - BVN
   *                                   - NIN
   *                                 example: BVN
   *                               status:
   *                                 type: string
   *                                 enum:
   *                                   - NOT_STARTED
   *                                   - IN_PROGRESS
   *                                   - PENDING_REVIEW
   *                                   - ACTION_REQUIRED
   *                                   - APPROVED
   *                                   - REJECTED
   *                                   - RE_VERIFICATION_REQUIRED
   *                                 example: PENDING_REVIEW
   *                               livenessStatus:
   *                                 type: string
   *                                 enum:
   *                                   - NOT_REQUIRED
   *                                   - PENDING
   *                                   - PASSED
   *                                   - FAILED
   *                                 example: PASSED
   *       400:
   *         description: A selfie image is missing or the request body is empty.
   *       401:
   *         description: Authentication is required.
   *       409:
   *         description: Identity verification is not pending, liveness already passed, or no identity attempt exists.
   *       413:
   *         description: The selfie exceeds the 5 MB request limit.
   *       415:
   *         description: The request content type is not JPEG, PNG, or WebP.
   *       422:
   *         description: Luxand rejected the selfie as an invalid or unusable image.
   *       429:
   *         description: KYC submission rate limit exceeded.
   *       503:
   *         description: Luxand is temporarily unavailable.
   */
  router.post(
    '/liveness',
    authenticate,
    kycRateLimiter,
    express.raw({
      type: ['image/jpeg', 'image/png', 'image/webp'],
      limit: '5mb',
    }),
    controller.submitLiveness,
  );

  return router;
};

const kycRouter = createKycRouter(kycRouteDependencies);

export default kycRouter;
