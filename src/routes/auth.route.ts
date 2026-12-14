import { Router } from 'express';

import {
  authenticationRateLimiter,
  emailActionRateLimiter,
} from '../middleware/rateLimiter.middleware.js';

import validateBody from '../middleware/validation.middleware.js';

import csrfProtection, {
  issueCsrfToken,
} from '../middleware/csrf.middleware.js';

import {
  authenticate,
  authController,
} from '../dependencies/auth.dependencies.js';

import {
  registerSchema,
  loginSchema,
  verifyEmailSchema,
  resendVerificationEmailSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  changePasswordSchema,
} from '../schemas/auth.schema.js';

const router: Router = Router();

/**
 * @openapi
 * /auth/csrf:
 *   get:
 *     summary: Get a CSRF token
 *     description: Issues a signed CSRF token cookie and returns its value for use in the x-csrf-token header.
 *     tags:
 *       - Authentication
 *     responses:
 *       200:
 *         description: CSRF token issued successfully.
 *         headers:
 *           Set-Cookie:
 *             schema:
 *               type: string
 *             description: Sets the paysplit_csrf cookie.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 csrfToken:
 *                   type: string
 *       500:
 *         description: Unable to issue CSRF token.
 */
router.get('/csrf', issueCsrfToken);

/**
 * @openapi
 * /auth/register:
 *   post:
 *     summary: Register a new user
 *     tags:
 *       - Authentication
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/RegisterRequest'
 *     responses:
 *       201:
 *         description: Account created. Verification email queued.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/MessageResponse'
 *       400:
 *         description: Invalid registration details.
 *       409:
 *         description: Email or phone number already exists.
 *       429:
 *         description: Too many registration attempts.
 *       500:
 *         description: Internal server error.
 */
router.post(
  '/register',
  authenticationRateLimiter,
  validateBody(registerSchema),
  authController.register,
);

/**
 * @openapi
 * /auth/login:
 *   post:
 *     summary: Log in
 *     description: Authenticates a user, returns an access token and sets the refresh token as an HttpOnly cookie. Requires a valid CSRF token.
 *     tags:
 *       - Authentication
 *     security:
 *       - csrfCookie: []
 *         csrfHeader: []
 *     requestBody:
 *       description: Use this Login example to continue testing. The account have its email verified already, emails can only be sent to email registered on resend for now
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/LoginRequest'
 *     responses:
 *       200:
 *         description: Login successful. Refresh token is set as a cookie.
 *         headers:
 *           Set-Cookie:
 *             schema:
 *               type: string
 *             description: Sets the HttpOnly paysplit_refresh cookie.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/AuthSessionResponse'
 *       400:
 *         description: Invalid request body.
 *       401:
 *         description: Invalid credentials.
 *       403:
 *         description: Account suspended or CSRF validation failed.
 *       429:
 *         description: Too many login attempts.
 *       500:
 *         description: Internal server error.
 */
router.post(
  '/login',
  authenticationRateLimiter,
  csrfProtection,
  validateBody(loginSchema),
  authController.login,
);

/**
 * @openapi
 * /auth/verify-email:
 *   post:
 *     summary: Verify email address
 *     tags:
 *       - Authentication
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/TokenRequest'
 *     responses:
 *       200:
 *         description: Email verified successfully.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/MessageResponse'
 *       400:
 *         description: Verification token is invalid or expired.
 *       429:
 *         description: Too many verification attempts.
 *       500:
 *         description: Internal server error.
 */
router.post(
  '/verify-email',
  emailActionRateLimiter,
  validateBody(verifyEmailSchema),
  authController.verifyEmail,
);

/**
 * @openapi
 * /auth/resend-verification:
 *   post:
 *     summary: Resend email verification
 *     description: Requests another verification email without revealing whether an account exists.
 *     tags:
 *       - Authentication
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/EmailRequest'
 *     responses:
 *       200:
 *         description: Request processed.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/MessageResponse'
 *       400:
 *         description: Invalid email address.
 *       429:
 *         description: Too many requests.
 *       500:
 *         description: Internal server error.
 */
router.post(
  '/resend-verification',
  emailActionRateLimiter,
  validateBody(resendVerificationEmailSchema),
  authController.resendVerificationEmail,
);

/**
 * @openapi
 * /auth/forgot-password:
 *   post:
 *     summary: Request password reset
 *     description: Requests a password reset email without revealing whether the email belongs to an account.
 *     tags:
 *       - Authentication
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/EmailRequest'
 *     responses:
 *       200:
 *         description: Request processed.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/MessageResponse'
 *       400:
 *         description: Invalid email address.
 *       429:
 *         description: Too many password reset requests.
 *       500:
 *         description: Internal server error.
 */
router.post(
  '/forgot-password',
  emailActionRateLimiter,
  validateBody(forgotPasswordSchema),
  authController.forgotPassword,
);

/**
 * @openapi
 * /auth/reset-password:
 *   post:
 *     summary: Reset password
 *     tags:
 *       - Authentication
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/ResetPasswordRequest'
 *     responses:
 *       200:
 *         description: Password reset successfully.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/MessageResponse'
 *       400:
 *         description: Invalid or expired token, or invalid password.
 *       429:
 *         description: Too many reset attempts.
 *       500:
 *         description: Internal server error.
 */
router.post(
  '/reset-password',
  emailActionRateLimiter,
  validateBody(resetPasswordSchema),
  authController.resetPassword,
);

/**
 * @openapi
 * /auth/refresh:
 *   post:
 *     summary: Refresh access token
 *     description: Rotates the refresh token and issues a new access token. Requires the refresh cookie and CSRF protection.
 *     tags:
 *       - Authentication
 *     security:
 *       - refreshCookie: []
 *         csrfCookie: []
 *         csrfHeader: []
 *     responses:
 *       200:
 *         description: Session refreshed successfully.
 *         headers:
 *           Set-Cookie:
 *             schema:
 *               type: string
 *             description: Replaces the refresh-token cookie.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/AuthSessionResponse'
 *       401:
 *         description: Missing, invalid, expired or revoked refresh token.
 *       403:
 *         description: CSRF validation failed.
 *       429:
 *         description: Too many refresh attempts.
 *       500:
 *         description: Internal server error.
 */
router.post(
  '/refresh',
  authenticationRateLimiter,
  csrfProtection,
  authController.refresh,
);

/**
 * @openapi
 * /auth/logout:
 *   post:
 *     summary: Log out
 *     description: Revokes the refresh token and clears its cookie. Requires CSRF protection.
 *     tags:
 *       - Authentication
 *     security:
 *       - csrfCookie: []
 *         csrfHeader: []
 *     responses:
 *       200:
 *         description: Logout successful.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/MessageResponse'
 *       403:
 *         description: CSRF validation failed.
 *       429:
 *         description: Too many logout attempts.
 *       500:
 *         description: Internal server error.
 */
router.post(
  '/logout',
  authenticationRateLimiter,
  csrfProtection,
  authController.logout,
);

/**
 * @openapi
 * /auth/change-password:
 *   post:
 *     summary: Change authenticated user's password
 *     description: Changes the current password and revokes all existing refresh sessions.
 *     tags:
 *       - Authentication
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/ChangePasswordRequest'
 *     responses:
 *       200:
 *         description: Password changed successfully.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/MessageResponse'
 *       400:
 *         description: Current password is incorrect or request validation failed.
 *       401:
 *         description: Authentication is required or access token is invalid.
 *       429:
 *         description: Too many password change attempts.
 *       500:
 *         description: Internal server error.
 */
router.post(
  '/change-password',
  authenticate,
  authenticationRateLimiter,
  validateBody(changePasswordSchema),
  authController.changePassword,
);

export default router;
