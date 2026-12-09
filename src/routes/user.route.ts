import { Router } from 'express';

import { authenticate } from '../dependencies/auth.dependencies.js';
import { userController } from '../dependencies/user.dependencies.js';

import validateRequest from '../middleware/validation.middleware.js';
import { updateUserProfileSchema } from '../schemas/user.schema.js';

const router: Router = Router();

/**
 * @swagger
 * tags:
 *   name: Profile
 *   description: User profile and onboarding management
 */

/**
 * @swagger
 * /api/v1/profile:
 *   get:
 *     summary: Get authenticated user's profile
 *     description: Retrieves the authenticated user's profile and onboarding completion status.
 *     tags: [Profile]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Profile retrieved successfully.
 *       401:
 *         description: Authentication is required.
 *       404:
 *         description: User account was not found.
 */
router.get('/', authenticate, userController.getProfile.bind(userController));

/**
 * @swagger
 * /api/v1/profile:
 *   patch:
 *     summary: Complete or update user profile
 *     description: Saves the user's country and phone number. Email verification is required.
 *     tags: [Profile]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - countryCode
 *               - phoneNumber
 *             properties:
 *               countryCode:
 *                 type: string
 *                 example: NG
 *                 description: ISO 3166-1 alpha-2 country code.
 *               phoneNumber:
 *                 type: string
 *                 example: '+2348012345678'
 *                 description: Phone number in E.164 format.
 *     responses:
 *       200:
 *         description: Profile completed successfully.
 *       400:
 *         description: Invalid profile information.
 *       401:
 *         description: Authentication is required.
 *       403:
 *         description: Email verification is required.
 *       404:
 *         description: User account was not found.
 *       409:
 *         description: Phone number already exists or profile changes are restricted after KYC submission.
 */
router.patch(
  '/',
  authenticate,
  validateRequest(updateUserProfileSchema),
  userController.updateProfile.bind(userController),
);

export default router;
