import { z } from 'zod';

import type { IAuthenticatedUser } from '../interfaces/auth-user.interface.js';

import {
  changePasswordSchema,
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resendVerificationEmailSchema,
  resetPasswordSchema,
  verifyEmailSchema,
} from '../schemas/auth.schema.js';

// Request DTOs

export type RegisterDto = z.infer<typeof registerSchema>;

export type LoginDto = z.infer<typeof loginSchema>;

export type VerifyEmailDto = z.infer<typeof verifyEmailSchema>;

export type ResendVerificationEmailDto = z.infer<
  typeof resendVerificationEmailSchema
>;

export type ForgotPasswordDto = z.infer<typeof forgotPasswordSchema>;

export type ResetPasswordDto = z.infer<typeof resetPasswordSchema>;

export type ChangePasswordDto = z.infer<typeof changePasswordSchema>;

// Response DTOs

/**
 * Public authentication user information.
 */
export type AuthUserDto = IAuthenticatedUser;

/**
 * Returned after successful login or token refresh.
 *
 * The refresh token is deliberately excluded because it is
 * delivered through an HttpOnly cookie.
 */
export interface AuthSessionDto {
  user: AuthUserDto;
  accessToken: string;
}

/**
 * Standard message response for authentication operations.
 */
export interface AuthMessageDto {
  message: string;
}
