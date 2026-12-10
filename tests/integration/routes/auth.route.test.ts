import app from '../../../src/app.js';
import { prisma } from '../../../src/config/database.js';
import { env } from '../../../src/config/env.js';
import request from 'supertest';
import { randomUUID } from 'node:crypto';

import {
  cleanTestDatabase,
  connectTestDatabase,
  disconnectTestDatabase,
} from '../../setup/testDatabase.js';

import { decryptPayload } from '../../../src/utils/encryption.util.js';

const API_PREFIX = env.API_PREFIX;
const AUTH_URL = `${API_PREFIX}/auth`;

const TEST_PASSWORD = 'TestPassword123!';
const RESET_PASSWORD = 'ResetPassword123!';
const CHANGED_PASSWORD = 'ChangedPassword123!';

const getTokenFromOutbox = async (
  recipient: string,
  type: 'VERIFY_EMAIL' | 'RESET_PASSWORD',
): Promise<string> => {
  const email = await prisma.outboxEmail.findFirst({
    where: {
      recipient,
      type,
    },
    orderBy: {
      createdAt: 'desc',
    },
  });

  if (!email) {
    throw new Error(`No ${type} email found for ${recipient}.`);
  }

  const payload = JSON.parse(decryptPayload(email.encryptedPayload)) as {
    verificationUrl?: string;
    resetUrl?: string;
  };

  const emailUrl =
    type === 'VERIFY_EMAIL' ? payload.verificationUrl : payload.resetUrl;

  if (!emailUrl) {
    throw new Error(`The ${type} email payload does not contain its URL.`);
  }

  const token = new URL(emailUrl).searchParams.get('token');

  if (!token) {
    throw new Error(`The ${type} email URL does not contain a token.`);
  }

  return token;
};

describe('Authentication API integration tests', () => {
  beforeAll(async () => {
    await connectTestDatabase();
  });

  beforeEach(async () => {
    await cleanTestDatabase();
  });

  afterAll(async () => {
    await cleanTestDatabase();
    await disconnectTestDatabase();
  });

  it('should complete registration, email verification, password reset, login, refresh, logout and password change', async () => {
    const client = request.agent(app);

    const email = `auth-${randomUUID()}@example.com`;

    // 1. Obtain CSRF token for cookie-authenticated endpoints.
    const csrfResponse = await client.get(`${AUTH_URL}/csrf`);

    expect(csrfResponse.status).toBe(200);
    expect(csrfResponse.body.success).toBe(true);

    const csrfToken = csrfResponse.body.csrfToken as string;

    expect(typeof csrfToken).toBe('string');

    // 2. Register a new user.
    const registrationResponse = await client
      .post(`${AUTH_URL}/register`)
      .send({
        firstName: 'Test',
        lastName: 'User',
        email,
        password: TEST_PASSWORD,
        confirmPassword: TEST_PASSWORD,
        countryCode: 'NG',
      });

    expect(registrationResponse.status).toBe(201);
    expect(registrationResponse.body).toEqual({
      success: true,
      message:
        'Registration successful. Please check your email to verify your account.',
    });

    // Confirm that the user was created.
    const user = await prisma.user.findUnique({
      where: { email },
    });

    expect(user).not.toBeNull();
    expect(user?.emailVerifiedAt).toBeNull();

    // Confirm that the verification email was queued.
    const verificationEmail = await prisma.outboxEmail.findFirst({
      where: {
        recipient: email,
        type: 'VERIFY_EMAIL',
      },
    });

    expect(verificationEmail).not.toBeNull();
    expect(verificationEmail?.status).toBe('PENDING');

    // 3. Duplicate registration should return 409.
    const duplicateResponse = await client.post(`${AUTH_URL}/register`).send({
      firstName: 'Test',
      lastName: 'User',
      email,
      password: TEST_PASSWORD,
      confirmPassword: TEST_PASSWORD,
      countryCode: 'NG',
    });

    expect(duplicateResponse.status).toBe(409);

    // 4. Extract the verification token from the encrypted outbox email.
    const verificationToken = await getTokenFromOutbox(email, 'VERIFY_EMAIL');

    // 5. Verify the user's email.
    const verificationResponse = await client
      .post(`${AUTH_URL}/verify-email`)
      .send({
        token: verificationToken,
      });

    expect(verificationResponse.status).toBe(200);
    expect(verificationResponse.body).toEqual({
      success: true,
      message: 'Email address verified successfully.',
    });

    const verifiedUser = await prisma.user.findUnique({
      where: { email },
    });

    expect(verifiedUser?.emailVerifiedAt).toBeInstanceOf(Date);

    // 6. Resending verification for an already verified account
    // should still return the generic success response.
    const resendResponse = await client
      .post(`${AUTH_URL}/resend-verification`)
      .send({ email });

    expect(resendResponse.status).toBe(200);
    expect(resendResponse.body.message).toBe(
      'If an account with that email exists and requires verification, a verification email will be sent.',
    );

    // 7. Request a password reset.
    const forgotPasswordResponse = await client
      .post(`${AUTH_URL}/forgot-password`)
      .send({ email });

    expect(forgotPasswordResponse.status).toBe(200);
    expect(forgotPasswordResponse.body.message).toBe(
      'If an account with that email exists, password reset instructions will be sent.',
    );

    const resetEmail = await prisma.outboxEmail.findFirst({
      where: {
        recipient: email,
        type: 'RESET_PASSWORD',
      },
    });

    expect(resetEmail).not.toBeNull();
    expect(resetEmail?.status).toBe('PENDING');

    // 8. Extract the reset token from the encrypted outbox email.
    const resetToken = await getTokenFromOutbox(email, 'RESET_PASSWORD');

    // 9. Reset the user's password.
    const resetResponse = await client.post(`${AUTH_URL}/reset-password`).send({
      token: resetToken,
      newPassword: RESET_PASSWORD,
      confirmPassword: RESET_PASSWORD,
    });

    expect(resetResponse.status).toBe(200);
    expect(resetResponse.body).toEqual({
      success: true,
      message: 'Password reset successfully. Please log in again.',
    });

    // 10. Log in using the new password.
    const loginResponse = await client
      .post(`${AUTH_URL}/login`)
      .set('Origin', env.CLIENT_URL)
      .set('x-csrf-token', csrfToken)
      .send({
        email,
        password: RESET_PASSWORD,
      });

    expect(loginResponse.status).toBe(200);
    expect(loginResponse.body.success).toBe(true);
    expect(loginResponse.body.data.user.email).toBe(email);
    expect(loginResponse.body.data.user).not.toHaveProperty('passwordHash');
    expect(typeof loginResponse.body.data.accessToken).toBe('string');

    expect(loginResponse.headers['set-cookie']).toBeDefined();

    // 11. Refresh the session.
    const refreshResponse = await client
      .post(`${AUTH_URL}/refresh`)
      .set('Origin', env.CLIENT_URL)
      .set('x-csrf-token', csrfToken);

    expect(refreshResponse.status).toBe(200);
    expect(refreshResponse.body).toMatchObject({
      success: true,
      message: 'Session refreshed successfully.',
    });

    expect(typeof refreshResponse.body.data.accessToken).toBe('string');
    expect(refreshResponse.body.data.user).not.toHaveProperty('passwordHash');
    expect(refreshResponse.headers['set-cookie']).toBeDefined();

    // Confirm that the original refresh token was rotated.
    const refreshTokens = await prisma.refreshToken.findMany({
      where: {
        userId: user!.id,
      },
      orderBy: {
        issuedAt: 'asc',
      },
    });

    expect(refreshTokens).toHaveLength(2);
    expect(refreshTokens[0]?.revokedAt).toBeInstanceOf(Date);
    expect(refreshTokens[0]?.replacedBy).toBe(refreshTokens[1]?.id);
    expect(refreshTokens[1]?.revokedAt).toBeNull();

    // 12. Log out and confirm that the refresh token is revoked.
    const logoutResponse = await client
      .post(`${AUTH_URL}/logout`)
      .set('Origin', env.CLIENT_URL)
      .set('x-csrf-token', csrfToken);

    expect(logoutResponse.status).toBe(200);
    expect(logoutResponse.body).toEqual({
      success: true,
      message: 'Logged out successfully.',
    });

    const tokensAfterLogout = await prisma.refreshToken.findMany({
      where: {
        userId: user!.id,
      },
    });

    expect(tokensAfterLogout.every((token) => token.revokedAt !== null)).toBe(
      true,
    );

    // 13. Log in again to obtain a valid access token for password change.
    const secondLoginResponse = await client
      .post(`${AUTH_URL}/login`)
      .set('Origin', env.CLIENT_URL)
      .set('x-csrf-token', csrfToken)
      .send({
        email,
        password: RESET_PASSWORD,
      });

    expect(secondLoginResponse.status).toBe(200);

    const secondAccessToken = secondLoginResponse.body.data
      .accessToken as string;

    // 14. Change the authenticated user's password.
    const changePasswordResponse = await client
      .post(`${AUTH_URL}/change-password`)
      .set('Authorization', `Bearer ${secondAccessToken}`)
      .send({
        currentPassword: RESET_PASSWORD,
        newPassword: CHANGED_PASSWORD,
        confirmNewPassword: CHANGED_PASSWORD,
      });

    expect(changePasswordResponse.status).toBe(200);
    expect(changePasswordResponse.body).toEqual({
      success: true,
      message:
        'Password changed successfully. Please log in again on your other devices.',
    });

    // Password change should revoke all existing refresh sessions.
    const activeRefreshTokens = await prisma.refreshToken.count({
      where: {
        userId: user!.id,
        revokedAt: null,
      },
    });

    expect(activeRefreshTokens).toBe(0);
  });
});
