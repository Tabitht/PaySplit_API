import { z } from 'zod';

const emailSchema = z
  .string()
  .trim()
  .email('Please provide a valid email address.')
  .max(254, 'Email address is too long.')
  .transform((email) => email.toLowerCase());

const passwordSchema = z
  .string()
  .min(8, 'Password must contain at least 8 characters.')
  .max(128, 'Password cannot exceed 128 characters.')
  .regex(/[A-Z]/, 'Password must contain at least one uppercase letter.')
  .regex(/[a-z]/, 'Password must contain at least one lowercase letter.')
  .regex(/[0-9]/, 'Password must contain at least one number.')
  .regex(
    /[^A-Za-z0-9]/,
    'Password must contain at least one special character.',
  );

const countryCodeSchema = z
  .string()
  .trim()
  .length(2, 'Country code must contain exactly 2 characters.')
  .regex(/^[A-Za-z]{2}$/, 'Provide a valid ISO country code.')
  .transform((countryCode) => countryCode.toUpperCase());

const phoneNumberSchema = z
  .string()
  .trim()
  .regex(
    /^\+[1-9]\d{7,14}$/,
    'Phone number must be in international E.164 format.',
  );

/**
 * User registration.
 */
export const registerSchema = z
  .object({
    firstName: z
      .string()
      .trim()
      .min(2, 'First name must contain at least 2 characters.')
      .max(50, 'First name cannot exceed 50 characters.'),

    lastName: z
      .string()
      .trim()
      .min(2, 'Last name must contain at least 2 characters.')
      .max(50, 'Last name cannot exceed 50 characters.'),

    email: emailSchema,

    password: passwordSchema,

    confirmPassword: z.string().min(1, 'Please confirm your password.'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  });

/**
 * User login.
 */
export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Password is required.'),
});

/**
 * Email verification.
 */
export const verifyEmailSchema = z.object({
  token: z.string().trim().min(1, 'Verification token is required.'),
});

/**
 * Resend email verification link.
 */
export const resendVerificationEmailSchema = z.object({
  email: emailSchema,
});

/**
 * Request password reset.
 */
export const forgotPasswordSchema = z.object({
  email: emailSchema,
});

/**
 * Reset password using a valid reset token.
 */
export const resetPasswordSchema = z
  .object({
    token: z.string().trim().min(1, 'Reset token is required.'),
    newPassword: passwordSchema,
    confirmPassword: z.string().min(1, 'Please confirm your password.'),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  });

/**
 * Change password for an authenticated user.
 */
export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Current password is required.'),
    newPassword: passwordSchema,
    confirmNewPassword: z.string().min(1, 'Please confirm your new password.'),
  })
  .refine((data) => data.newPassword === data.confirmNewPassword, {
    message: 'Passwords do not match.',
    path: ['confirmNewPassword'],
  })
  .refine((data) => data.currentPassword !== data.newPassword, {
    message: 'New password must be different from your current password.',
    path: ['newPassword'],
  });

export { countryCodeSchema, phoneNumberSchema };
