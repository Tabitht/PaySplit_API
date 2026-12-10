import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import pino from 'pino';

import AuthService from '../../../src/services/auth.service.js';

import type {
  IAuthRepository,
  IAuthUserRecord,
  IRefreshTokenRecord,
} from '../../../src/interfaces/auth.interface.js';

import { AppError } from '../../../src/utils/appError.util.js';
import { hashPassword } from '../../../src/utils/password.util.js';
import { hashToken } from '../../../src/utils/token.util.js';

const logger = pino({ level: 'silent' });

const authRepository = {
  createUserWithVerification: jest.fn(),
  findUserByEmail: jest.fn(),
  findUserById: jest.fn(),
  verifyEmail: jest.fn(),
  createPasswordResetRequest: jest.fn(),
  createVerificationRequest: jest.fn(),
  resetPassword: jest.fn(),
  updatePasswordAndRevokeSessions: jest.fn(),
  createRefreshToken: jest.fn(),
  findRefreshTokenByHash: jest.fn(),
  rotateRefreshToken: jest.fn(),
  revokeRefreshToken: jest.fn(),
  revokeAllUserRefreshTokens: jest.fn(),
  revokeRefreshTokenFamily: jest.fn(),
} satisfies jest.Mocked<IAuthRepository>;

const authService = new AuthService(authRepository, logger);

const userId = 'user-123';
const email = 'tabitha@example.com';
const password = 'Password123!';

const metadata = {
  ipAddress: '127.0.0.1',
  userAgent: 'Jest Test Agent',
};

const createUser = (
  overrides: Partial<IAuthUserRecord> = {},
): IAuthUserRecord => ({
  id: userId,
  firstName: 'Tabitha',
  lastName: 'Imafidon',
  email,
  passwordHash: 'existing-password-hash',
  role: 'USER',
  status: 'ACTIVE',
  countryCode: 'NG',
  phoneNumber: '+2348012345678',
  avatarUrl: null,
  emailVerifiedAt: null,
  deletedAt: null,
  createdAt: new Date(),
  updatedAt: new Date(),
  ...overrides,
});

const createRefreshToken = (
  overrides: Partial<IRefreshTokenRecord> = {},
): IRefreshTokenRecord => ({
  id: 'refresh-123',
  hashedToken: hashToken('valid-refresh-token'),
  userId,
  tokenFamilyId: 'family-123',
  expiresAt: new Date(Date.now() + 60 * 60 * 1000),
  revokedAt: null,
  replacedBy: null,
  ...overrides,
});

describe('AuthService', () => {
  beforeEach(() => {
    jest.clearAllMocks();

    authRepository.createUserWithVerification.mockResolvedValue(createUser());
    authRepository.findUserByEmail.mockResolvedValue(null);
    authRepository.findUserById.mockResolvedValue(createUser());
    authRepository.verifyEmail.mockResolvedValue(true);
    authRepository.createPasswordResetRequest.mockResolvedValue(undefined);
    authRepository.createVerificationRequest.mockResolvedValue(undefined);
    authRepository.resetPassword.mockResolvedValue(true);
    authRepository.updatePasswordAndRevokeSessions.mockResolvedValue(undefined);
    authRepository.createRefreshToken.mockResolvedValue(createRefreshToken());
    authRepository.findRefreshTokenByHash.mockResolvedValue(null);
    authRepository.rotateRefreshToken.mockResolvedValue(createRefreshToken());
    authRepository.revokeRefreshToken.mockResolvedValue(true);
    authRepository.revokeAllUserRefreshTokens.mockResolvedValue(undefined);
    authRepository.revokeRefreshTokenFamily.mockResolvedValue(undefined);
  });

  describe('register', () => {
    const registrationData = {
      firstName: 'Tabitha',
      lastName: 'Imafidon',
      email,
      password,
      countryCode: 'NG',
      phoneNumber: '+2348012345678',
    };

    it('should register a user and queue an email verification message', async () => {
      await expect(
        authService.register(registrationData),
      ).resolves.toBeUndefined();

      expect(authRepository.createUserWithVerification).toHaveBeenCalledTimes(
        1,
      );

      const [data] = authRepository.createUserWithVerification.mock.calls[0]!;

      expect(data.user).toMatchObject({
        firstName: registrationData.firstName,
        lastName: registrationData.lastName,
        email: registrationData.email,
      });

      expect(data.user.passwordHash).not.toBe(password);
      expect(data.verificationToken.hashedToken).toBeTruthy();
      expect(data.verificationToken.expiresAt.getTime()).toBeGreaterThan(
        Date.now(),
      );

      expect(data.email).toMatchObject({
        recipient: email,
        type: 'VERIFY_EMAIL',
      });

      expect(data.email.encryptedPayload).not.toContain('verificationUrl');
    });

    it('should omit optional country and phone fields when not supplied', async () => {
      const {
        countryCode: _countryCode,
        phoneNumber: _phoneNumber,
        ...data
      } = registrationData;

      await authService.register(data);

      const [repositoryData] =
        authRepository.createUserWithVerification.mock.calls[0]!;

      expect(repositoryData.user).not.toHaveProperty('countryCode');
      expect(repositoryData.user).not.toHaveProperty('phoneNumber');
    });

    it('should convert a duplicate database record error into a conflict error', async () => {
      authRepository.createUserWithVerification.mockRejectedValue({
        code: 'P2002',
      });

      await expect(
        authService.register(registrationData),
      ).rejects.toMatchObject({
        message: 'An account with this email address already exists.',
        statusCode: 409,
      });
    });

    it('should propagate unexpected repository errors', async () => {
      const error = new Error('Database unavailable');

      authRepository.createUserWithVerification.mockRejectedValue(error);

      await expect(authService.register(registrationData)).rejects.toBe(error);
    });
  });

  describe('login', () => {
    it('should log in an active user and create a refresh-token session', async () => {
      const passwordHash = await hashPassword(password);

      authRepository.findUserByEmail.mockResolvedValue(
        createUser({ passwordHash }),
      );

      const result = await authService.login({ email, password }, metadata);

      expect(result.user.id).toBe(userId);
      expect(result.user).not.toHaveProperty('passwordHash');
      expect(result.accessToken).toBeTruthy();
      expect(result.refreshToken).toBeTruthy();
      expect(result.refreshTokenExpiresAt.getTime()).toBeGreaterThan(
        Date.now(),
      );

      expect(authRepository.createRefreshToken).toHaveBeenCalledTimes(1);

      const [refreshTokenData] =
        authRepository.createRefreshToken.mock.calls[0]!;

      expect(refreshTokenData.userId).toBe(userId);
      expect(refreshTokenData.hashedToken).toBe(hashToken(result.refreshToken));
      expect(refreshTokenData.ip).toBe(metadata.ipAddress);
      expect(refreshTokenData.userAgent).toBe(metadata.userAgent);
    });

    it('should reject login when the email does not exist', async () => {
      authRepository.findUserByEmail.mockResolvedValue(null);

      await expect(
        authService.login({ email, password }, metadata),
      ).rejects.toMatchObject({
        message: 'Invalid email or password.',
        statusCode: 401,
      });

      expect(authRepository.createRefreshToken).not.toHaveBeenCalled();
    });

    it('should reject login when the password is incorrect', async () => {
      const passwordHash = await hashPassword(password);

      authRepository.findUserByEmail.mockResolvedValue(
        createUser({ passwordHash }),
      );

      await expect(
        authService.login({ email, password: 'WrongPassword123!' }, metadata),
      ).rejects.toMatchObject({
        message: 'Invalid email or password.',
        statusCode: 401,
      });

      expect(authRepository.createRefreshToken).not.toHaveBeenCalled();
    });

    it('should reject login for a suspended account', async () => {
      const passwordHash = await hashPassword(password);

      authRepository.findUserByEmail.mockResolvedValue(
        createUser({ passwordHash, status: 'SUSPENDED' }),
      );

      await expect(
        authService.login({ email, password }, metadata),
      ).rejects.toMatchObject({
        message: 'Your account is currently suspended.',
        statusCode: 403,
      });

      expect(authRepository.createRefreshToken).not.toHaveBeenCalled();
    });
  });

  describe('verifyEmail', () => {
    it('should verify an email using the hashed verification token', async () => {
      const token = 'verification-token';

      await expect(authService.verifyEmail({ token })).resolves.toBeUndefined();

      expect(authRepository.verifyEmail).toHaveBeenCalledWith(
        hashToken(token),
        expect.any(Date),
      );
    });

    it('should reject an invalid or expired verification token', async () => {
      authRepository.verifyEmail.mockResolvedValue(false);

      await expect(
        authService.verifyEmail({ token: 'invalid-token' }),
      ).rejects.toMatchObject({
        message: 'The verification link is invalid or has expired.',
        statusCode: 400,
      });
    });
  });

  describe('resendVerificationEmail', () => {
    it('should queue another verification email for an unverified user', async () => {
      authRepository.findUserByEmail.mockResolvedValue(createUser());

      await authService.resendVerificationEmail({ email });

      expect(authRepository.createVerificationRequest).toHaveBeenCalledTimes(1);

      const [requestedUserId, tokenData, emailData] =
        authRepository.createVerificationRequest.mock.calls[0]!;

      expect(requestedUserId).toBe(userId);
      expect(tokenData.userId).toBe(userId);
      expect(tokenData.hashedToken).toBeTruthy();
      expect(emailData).toMatchObject({
        recipient: email,
        type: 'VERIFY_EMAIL',
      });
    });

    it('should not queue an email when the user does not exist', async () => {
      authRepository.findUserByEmail.mockResolvedValue(null);

      await expect(
        authService.resendVerificationEmail({ email }),
      ).resolves.toBeUndefined();

      expect(authRepository.createVerificationRequest).not.toHaveBeenCalled();
    });

    it('should not queue an email when the address is already verified', async () => {
      authRepository.findUserByEmail.mockResolvedValue(
        createUser({ emailVerifiedAt: new Date() }),
      );

      await authService.resendVerificationEmail({ email });

      expect(authRepository.createVerificationRequest).not.toHaveBeenCalled();
    });
  });

  describe('requestPasswordReset', () => {
    it('should queue a password reset email for an existing user', async () => {
      authRepository.findUserByEmail.mockResolvedValue(createUser());

      await authService.requestPasswordReset({ email });

      expect(authRepository.createPasswordResetRequest).toHaveBeenCalledTimes(
        1,
      );

      const [requestData] =
        authRepository.createPasswordResetRequest.mock.calls[0]!;

      expect(requestData.userId).toBe(userId);
      expect(requestData.resetToken.userId).toBe(userId);
      expect(requestData.resetToken.hashedToken).toBeTruthy();
      expect(requestData.email).toMatchObject({
        recipient: email,
        type: 'RESET_PASSWORD',
      });

      const expiryDuration =
        requestData.resetToken.expiresAt.getTime() - Date.now();

      expect(expiryDuration).toBeGreaterThan(59 * 60 * 1000);
      expect(expiryDuration).toBeLessThanOrEqual(60 * 60 * 1000);
    });

    it('should return successfully when the email does not belong to a user', async () => {
      authRepository.findUserByEmail.mockResolvedValue(null);

      await expect(
        authService.requestPasswordReset({ email }),
      ).resolves.toBeUndefined();

      expect(authRepository.createPasswordResetRequest).not.toHaveBeenCalled();
    });
  });

  describe('resetPassword', () => {
    it('should reset the password using a valid reset token', async () => {
      const token = 'valid-reset-token';
      const newPassword = 'NewPassword123!';

      await expect(
        authService.resetPassword({
          token,
          newPassword,
          confirmPassword: newPassword,
        }),
      ).resolves.toBeUndefined();

      expect(authRepository.resetPassword).toHaveBeenCalledTimes(1);

      const [hashedToken, newPasswordHash, resetAt] =
        authRepository.resetPassword.mock.calls[0]!;

      expect(hashedToken).toBe(hashToken(token));
      expect(newPasswordHash).not.toBe(newPassword);
      expect(resetAt).toBeInstanceOf(Date);
    });

    it('should reject an invalid or expired reset token', async () => {
      authRepository.resetPassword.mockResolvedValue(false);

      await expect(
        authService.resetPassword({
          token: 'invalid-token',
          newPassword: 'NewPassword123!',
          confirmPassword: 'NewPassword123!',
        }),
      ).rejects.toMatchObject({
        message: 'The password reset link is invalid or has expired.',
        statusCode: 400,
      });
    });
  });

  describe('refreshSession', () => {
    it('should reject an unknown refresh token', async () => {
      authRepository.findRefreshTokenByHash.mockResolvedValue(null);

      await expect(
        authService.refreshSession('unknown-token', metadata),
      ).rejects.toMatchObject({
        message: 'Invalid or expired refresh token.',
        statusCode: 401,
      });
    });

    it('should reject an already revoked refresh token', async () => {
      authRepository.findRefreshTokenByHash.mockResolvedValue(
        createRefreshToken({ revokedAt: new Date() }),
      );

      await expect(
        authService.refreshSession('revoked-token', metadata),
      ).rejects.toMatchObject({
        message: 'Invalid or expired refresh token.',
        statusCode: 401,
      });

      expect(authRepository.revokeRefreshTokenFamily).not.toHaveBeenCalled();
    });

    it('should revoke the token family when a rotated token is reused', async () => {
      authRepository.findRefreshTokenByHash.mockResolvedValue(
        createRefreshToken({
          revokedAt: new Date(),
          replacedBy: 'replacement-token-id',
        }),
      );

      await expect(
        authService.refreshSession('reused-token', metadata),
      ).rejects.toMatchObject({
        statusCode: 401,
      });

      expect(authRepository.revokeRefreshTokenFamily).toHaveBeenCalledWith(
        'family-123',
        expect.any(Date),
      );
    });

    it('should revoke an expired refresh token', async () => {
      authRepository.findRefreshTokenByHash.mockResolvedValue(
        createRefreshToken({
          expiresAt: new Date(Date.now() - 1000),
        }),
      );

      await expect(
        authService.refreshSession('expired-token', metadata),
      ).rejects.toMatchObject({
        message: 'Invalid or expired refresh token.',
        statusCode: 401,
      });

      expect(authRepository.revokeRefreshToken).toHaveBeenCalledWith(
        hashToken('expired-token'),
        expect.any(Date),
      );
    });

    it('should revoke the token family when the associated user is unavailable', async () => {
      authRepository.findRefreshTokenByHash.mockResolvedValue(
        createRefreshToken(),
      );
      authRepository.findUserById.mockResolvedValue(null);

      await expect(
        authService.refreshSession('valid-refresh-token', metadata),
      ).rejects.toMatchObject({
        message: 'Authentication is no longer valid.',
        statusCode: 401,
      });

      expect(authRepository.revokeRefreshTokenFamily).toHaveBeenCalledWith(
        'family-123',
        expect.any(Date),
      );
    });

    it('should revoke the token family when the associated user is suspended', async () => {
      authRepository.findRefreshTokenByHash.mockResolvedValue(
        createRefreshToken(),
      );
      authRepository.findUserById.mockResolvedValue(
        createUser({ status: 'SUSPENDED' }),
      );

      await expect(
        authService.refreshSession('valid-refresh-token', metadata),
      ).rejects.toMatchObject({
        message: 'Authentication is no longer valid.',
        statusCode: 401,
      });

      expect(authRepository.revokeRefreshTokenFamily).toHaveBeenCalledWith(
        'family-123',
        expect.any(Date),
      );
    });

    it('should rotate a valid refresh token and return a new session', async () => {
      authRepository.findRefreshTokenByHash.mockResolvedValue(
        createRefreshToken(),
      );
      authRepository.findUserById.mockResolvedValue(createUser());

      const result = await authService.refreshSession(
        'valid-refresh-token',
        metadata,
      );

      expect(result.user.id).toBe(userId);
      expect(result.accessToken).toBeTruthy();
      expect(result.refreshToken).toBeTruthy();
      expect(result.refreshToken).not.toBe('valid-refresh-token');

      expect(authRepository.rotateRefreshToken).toHaveBeenCalledTimes(1);

      const [rotationData] = authRepository.rotateRefreshToken.mock.calls[0]!;

      expect(rotationData.currentTokenHash).toBe(
        hashToken('valid-refresh-token'),
      );
      expect(rotationData.replacementToken.userId).toBe(userId);
      expect(rotationData.replacementToken.tokenFamilyId).toBe('family-123');
      expect(rotationData.replacementToken.hashedToken).toBe(
        hashToken(result.refreshToken),
      );
    });

    it('should detect concurrent refresh-token reuse after a failed rotation', async () => {
      authRepository.findRefreshTokenByHash
        .mockResolvedValueOnce(createRefreshToken())
        .mockResolvedValueOnce(
          createRefreshToken({
            revokedAt: new Date(),
            replacedBy: 'another-token-id',
          }),
        );

      authRepository.findUserById.mockResolvedValue(createUser());
      authRepository.rotateRefreshToken.mockResolvedValue(null);

      await expect(
        authService.refreshSession('valid-refresh-token', metadata),
      ).rejects.toMatchObject({
        message: 'Invalid or expired refresh token.',
        statusCode: 401,
      });

      expect(authRepository.revokeRefreshTokenFamily).toHaveBeenCalledWith(
        'family-123',
        expect.any(Date),
      );
    });
  });

  describe('logout', () => {
    it('should revoke the supplied refresh token', async () => {
      await expect(
        authService.logout('valid-refresh-token'),
      ).resolves.toBeUndefined();

      expect(authRepository.revokeRefreshToken).toHaveBeenCalledWith(
        hashToken('valid-refresh-token'),
        expect.any(Date),
      );
    });

    it('should complete successfully when the refresh token is already invalid', async () => {
      authRepository.revokeRefreshToken.mockResolvedValue(false);

      await expect(
        authService.logout('unknown-token'),
      ).resolves.toBeUndefined();
    });
  });

  describe('changePassword', () => {
    it('should update the password and revoke existing sessions', async () => {
      const passwordHash = await hashPassword(password);

      authRepository.findUserById.mockResolvedValue(
        createUser({ passwordHash }),
      );

      await expect(
        authService.changePassword(userId, {
          currentPassword: password,
          newPassword: 'DifferentPassword123!',
          confirmNewPassword: 'DifferentPassword123!',
        }),
      ).resolves.toBeUndefined();

      expect(
        authRepository.updatePasswordAndRevokeSessions,
      ).toHaveBeenCalledTimes(1);

      const [updatedUserId, newPasswordHash, changedAt] =
        authRepository.updatePasswordAndRevokeSessions.mock.calls[0]!;

      expect(updatedUserId).toBe(userId);
      expect(newPasswordHash).not.toBe(passwordHash);
      expect(changedAt).toBeInstanceOf(Date);
    });

    it('should reject a password change when the user does not exist', async () => {
      authRepository.findUserById.mockResolvedValue(null);

      await expect(
        authService.changePassword(userId, {
          currentPassword: password,
          newPassword: 'DifferentPassword123!',
          confirmNewPassword: 'DifferentPassword123!',
        }),
      ).rejects.toMatchObject({
        message: 'User account was not found.',
        statusCode: 404,
      });

      expect(
        authRepository.updatePasswordAndRevokeSessions,
      ).not.toHaveBeenCalled();
    });

    it('should reject a password change when the current password is incorrect', async () => {
      const passwordHash = await hashPassword(password);

      authRepository.findUserById.mockResolvedValue(
        createUser({ passwordHash }),
      );

      await expect(
        authService.changePassword(userId, {
          currentPassword: 'WrongPassword123!',
          newPassword: 'DifferentPassword123!',
          confirmNewPassword: 'DifferentPassword123!',
        }),
      ).rejects.toMatchObject({
        message: 'Your current password is incorrect.',
        statusCode: 400,
      });

      expect(
        authRepository.updatePasswordAndRevokeSessions,
      ).not.toHaveBeenCalled();
    });
  });

  describe('unexpected errors', () => {
    it('should propagate an unexpected repository error during login', async () => {
      const error = new Error('Database connection failed');

      authRepository.findUserByEmail.mockRejectedValue(error);

      await expect(
        authService.login({ email, password }, metadata),
      ).rejects.toBe(error);
    });

    it('should not convert application errors into unexpected errors', async () => {
      const applicationError = new AppError('Expected failure.', 400);

      authRepository.verifyEmail.mockRejectedValue(applicationError);

      await expect(authService.verifyEmail({ token: 'token' })).rejects.toBe(
        applicationError,
      );
    });
  });
});
