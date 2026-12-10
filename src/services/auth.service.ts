import { randomUUID } from 'node:crypto';
import type { Logger } from 'pino';

import { env } from '../config/env.js';

import type {
  IAuthRepository,
  IAuthSessionMetadata,
  IAuthSessionResult,
  IAuthUserRecord,
  ICreateOutboxEmail,
  ICreateOneTimeToken,
  ICreateRefreshToken,
} from '../interfaces/auth.interface.js';

import type { IAuthenticatedUser } from '../interfaces/auth-user.interface.js';

import type {
  ChangePasswordDto,
  ForgotPasswordDto,
  LoginDto,
  RegisterDto,
  ResendVerificationEmailDto,
  ResetPasswordDto,
  VerifyEmailDto,
} from '../dtos/auth.dto.js';

import { AppError } from '../utils/appError.util.js';
import { hashPassword, verifyPassword } from '../utils/password.util.js';
import { generateSecureToken, hashToken } from '../utils/token.util.js';
import { signAccessToken } from '../utils/jwt.util.js';
import { encryptPayload } from '../utils/encryption.util.js';

const VERIFICATION_TOKEN_EXPIRY_HOURS = 24;
const PASSWORD_RESET_TOKEN_EXPIRY_MINUTES = 60;

const millisecondsPerHour = 60 * 60 * 1000;
const millisecondsPerMinute = 60 * 1000;

const isUniqueConstraintError = (error: unknown): boolean => {
  if (typeof error !== 'object' || error === null || !('code' in error)) {
    return false;
  }

  return error.code === 'P2002';
};

class AuthService {
  constructor(
    private readonly authRepository: IAuthRepository,
    private readonly logger: Logger,
  ) {}

  /**
   * Logs unexpected failures without logging expected application errors.
   */
  private async executeWithLogging<T>(
    event: string,
    operation: () => Promise<T>,
    context?: Record<string, unknown>,
  ): Promise<T> {
    try {
      return await operation();
    } catch (error: unknown) {
      if (!(error instanceof AppError)) {
        this.logger.error(
          {
            event,
            ...context,
            err: error,
          },
          'Authentication operation failed unexpectedly.',
        );
      }

      throw error;
    }
  }

  private createVerificationUrl(token: string): string {
    const url = new URL('/verify-email', env.CLIENT_URL);

    url.searchParams.set('token', token);

    return url.toString();
  }

  private createPasswordResetUrl(token: string): string {
    const url = new URL('/reset-password', env.CLIENT_URL);

    url.searchParams.set('token', token);

    return url.toString();
  }

  private createOutboxEmail(
    recipient: string,
    type: 'VERIFY_EMAIL' | 'RESET_PASSWORD',
    payload: Record<string, string>,
  ): ICreateOutboxEmail {
    return {
      deduplicationKey: randomUUID(),
      recipient,
      type,
      encryptedPayload: encryptPayload(JSON.stringify(payload)),
    };
  }

  private async createSession(
    user: IAuthenticatedUser,
    tokenFamilyId: string,
    metadata: IAuthSessionMetadata,
  ): Promise<IAuthSessionResult> {
    const refreshToken = generateSecureToken();

    const refreshTokenExpiresAt = new Date(
      Date.now() + env.REFRESH_TOKEN_EXPIRES_IN_DAYS * 24 * 60 * 60 * 1000,
    );

    const refreshTokenData: ICreateRefreshToken = {
      hashedToken: hashToken(refreshToken),
      userId: user.id,
      tokenFamilyId,
      expiresAt: refreshTokenExpiresAt,
      ip: metadata.ipAddress,
      userAgent: metadata.userAgent,
    };

    await this.authRepository.createRefreshToken(refreshTokenData);

    const accessToken = await signAccessToken({
      userId: user.id,
      role: user.role,
    });

    return {
      user,
      accessToken,
      refreshToken,
      refreshTokenExpiresAt,
    };
  }

  private toAuthenticatedUser(user: IAuthUserRecord): IAuthenticatedUser {
    return {
      id: user.id,
      firstName: user.firstName,
      lastName: user.lastName,
      email: user.email,
      role: user.role,
      status: user.status,
      countryCode: user.countryCode,
      phoneNumber: user.phoneNumber,
      avatarUrl: user.avatarUrl,
      emailVerifiedAt: user.emailVerifiedAt,
    };
  }

  /**
   * Registers a user and queues an email verification message.
   *
   * Only account credentials and personal names are persisted here.
   * Profile information is collected during profile onboarding.
   */
  async register(data: RegisterDto): Promise<void> {
    return this.executeWithLogging('auth.register', async () => {
      const { firstName, lastName, email: userEmail, password } = data;

      const passwordHash = await hashPassword(password);

      const rawToken = generateSecureToken();
      const now = new Date();

      const verificationToken: ICreateOneTimeToken = {
        hashedToken: hashToken(rawToken),
        userId: '',
        expiresAt: new Date(
          now.getTime() + VERIFICATION_TOKEN_EXPIRY_HOURS * millisecondsPerHour,
        ),
      };

      const email = this.createOutboxEmail(userEmail, 'VERIFY_EMAIL', {
        firstName,
        verificationUrl: this.createVerificationUrl(rawToken),
      });

      let user: IAuthUserRecord;

      try {
        user = await this.authRepository.createUserWithVerification({
          user: {
            firstName,
            lastName,
            email: userEmail,
            passwordHash,
          },
          verificationToken,
          email,
        });
      } catch (error: unknown) {
        if (isUniqueConstraintError(error)) {
          throw new AppError(
            'An account with this email address already exists.',
            409,
          );
        }

        throw error;
      }

      this.logger.info(
        {
          event: 'auth.registration.completed',
          userId: user.id,
        },
        'User registration completed successfully.',
      );
    });
  }

  async login(
    data: LoginDto,
    metadata: IAuthSessionMetadata,
  ): Promise<IAuthSessionResult> {
    return this.executeWithLogging('auth.login', async () => {
      const user = await this.authRepository.findUserByEmail(data.email);

      if (!user) {
        this.logger.warn(
          { event: 'auth.login.failed', reason: 'invalid_credentials' },
          'Login attempt failed.',
        );

        throw new AppError('Invalid email or password.', 401);
      }

      const passwordIsValid = await verifyPassword(
        data.password,
        user.passwordHash,
      );

      if (!passwordIsValid) {
        this.logger.warn(
          {
            event: 'auth.login.failed',
            userId: user.id,
            reason: 'invalid_credentials',
          },
          'Login attempt failed.',
        );

        throw new AppError('Invalid email or password.', 401);
      }

      if (user.status !== 'ACTIVE') {
        this.logger.warn(
          {
            event: 'auth.login.blocked',
            userId: user.id,
            reason: 'account_suspended',
          },
          'Login attempt blocked for suspended account.',
        );

        throw new AppError('Your account is currently suspended.', 403);
      }

      const session = await this.createSession(
        this.toAuthenticatedUser(user),
        randomUUID(),
        metadata,
      );

      this.logger.info(
        {
          event: 'auth.login.completed',
          userId: user.id,
        },
        'User logged in successfully.',
      );

      return session;
    });
  }

  async verifyEmail(data: VerifyEmailDto): Promise<void> {
    return this.executeWithLogging('auth.email_verification', async () => {
      const verified = await this.authRepository.verifyEmail(
        hashToken(data.token),
        new Date(),
      );

      if (!verified) {
        this.logger.warn(
          { event: 'auth.email_verification.failed' },
          'Email verification failed because the token was invalid or expired.',
        );

        throw new AppError(
          'The verification link is invalid or has expired.',
          400,
        );
      }

      this.logger.info(
        { event: 'auth.email_verification.completed' },
        'Email address verified successfully.',
      );
    });
  }

  async resendVerificationEmail(
    data: ResendVerificationEmailDto,
  ): Promise<void> {
    return this.executeWithLogging(
      'auth.email_verification.resend',
      async () => {
        const user = await this.authRepository.findUserByEmail(data.email);

        if (!user || user.emailVerifiedAt) {
          this.logger.info(
            { event: 'auth.email_verification.resend.requested' },
            'Verification email resend request processed.',
          );

          return;
        }

        const rawToken = generateSecureToken();
        const now = new Date();

        const verificationToken: ICreateOneTimeToken = {
          hashedToken: hashToken(rawToken),
          userId: user.id,
          expiresAt: new Date(
            now.getTime() +
              VERIFICATION_TOKEN_EXPIRY_HOURS * millisecondsPerHour,
          ),
        };

        const email = this.createOutboxEmail(user.email, 'VERIFY_EMAIL', {
          firstName: user.firstName,
          verificationUrl: this.createVerificationUrl(rawToken),
        });

        await this.authRepository.createVerificationRequest(
          user.id,
          verificationToken,
          email,
        );

        this.logger.info(
          {
            event: 'auth.email_verification.resend.queued',
            userId: user.id,
          },
          'Verification email resend queued successfully.',
        );
      },
    );
  }

  async requestPasswordReset(data: ForgotPasswordDto): Promise<void> {
    return this.executeWithLogging('auth.password_reset.request', async () => {
      const user = await this.authRepository.findUserByEmail(data.email);

      if (!user) {
        this.logger.info(
          { event: 'auth.password_reset.requested' },
          'Password reset request processed.',
        );

        return;
      }

      const rawToken = generateSecureToken();
      const now = new Date();

      const resetToken: ICreateOneTimeToken = {
        hashedToken: hashToken(rawToken),
        userId: user.id,
        expiresAt: new Date(
          now.getTime() +
            PASSWORD_RESET_TOKEN_EXPIRY_MINUTES * millisecondsPerMinute,
        ),
      };

      const email = this.createOutboxEmail(user.email, 'RESET_PASSWORD', {
        firstName: user.firstName,
        resetUrl: this.createPasswordResetUrl(rawToken),
      });

      await this.authRepository.createPasswordResetRequest({
        userId: user.id,
        resetToken,
        email,
      });

      this.logger.info(
        {
          event: 'auth.password_reset.requested',
          userId: user.id,
        },
        'Password reset request processed.',
      );
    });
  }

  async resetPassword(data: ResetPasswordDto): Promise<void> {
    return this.executeWithLogging(
      'auth.password_reset.completed',
      async () => {
        const passwordHash = await hashPassword(data.newPassword);

        const reset = await this.authRepository.resetPassword(
          hashToken(data.token),
          passwordHash,
          new Date(),
        );

        if (!reset) {
          this.logger.warn(
            { event: 'auth.password_reset.failed' },
            'Password reset failed because the token was invalid or expired.',
          );

          throw new AppError(
            'The password reset link is invalid or has expired.',
            400,
          );
        }

        this.logger.info(
          { event: 'auth.password_reset.completed' },
          'Password reset completed successfully.',
        );
      },
    );
  }

  async refreshSession(
    rawRefreshToken: string,
    metadata: IAuthSessionMetadata,
  ): Promise<IAuthSessionResult> {
    return this.executeWithLogging('auth.session.refresh', async () => {
      const currentTokenHash = hashToken(rawRefreshToken);

      const currentToken =
        await this.authRepository.findRefreshTokenByHash(currentTokenHash);

      if (!currentToken) {
        this.logger.warn(
          { event: 'auth.session.refresh.failed', reason: 'unknown_token' },
          'Refresh token validation failed.',
        );

        throw new AppError('Invalid or expired refresh token.', 401);
      }

      if (currentToken.revokedAt) {
        if (currentToken.replacedBy) {
          await this.authRepository.revokeRefreshTokenFamily(
            currentToken.tokenFamilyId,
            new Date(),
          );

          this.logger.warn(
            {
              event: 'auth.session.refresh.reuse_detected',
              userId: currentToken.userId,
              tokenFamilyId: currentToken.tokenFamilyId,
            },
            'Refresh token reuse detected; token family revoked.',
          );
        } else {
          this.logger.warn(
            {
              event: 'auth.session.refresh.failed',
              userId: currentToken.userId,
              reason: 'revoked_token',
            },
            'Refresh token validation failed.',
          );
        }

        throw new AppError('Invalid or expired refresh token.', 401);
      }

      if (currentToken.expiresAt.getTime() <= Date.now()) {
        await this.authRepository.revokeRefreshToken(
          currentTokenHash,
          new Date(),
        );

        this.logger.warn(
          {
            event: 'auth.session.refresh.failed',
            userId: currentToken.userId,
            reason: 'expired_token',
          },
          'Refresh token validation failed.',
        );

        throw new AppError('Invalid or expired refresh token.', 401);
      }

      const user = await this.authRepository.findUserById(currentToken.userId);

      if (!user || user.status !== 'ACTIVE') {
        await this.authRepository.revokeRefreshTokenFamily(
          currentToken.tokenFamilyId,
          new Date(),
        );

        this.logger.warn(
          {
            event: 'auth.session.refresh.blocked',
            userId: currentToken.userId,
            reason: user ? 'account_suspended' : 'account_unavailable',
          },
          'Session refresh blocked.',
        );

        throw new AppError('Authentication is no longer valid.', 401);
      }

      const replacementRawToken = generateSecureToken();

      const replacementToken: ICreateRefreshToken = {
        hashedToken: hashToken(replacementRawToken),
        userId: user.id,
        tokenFamilyId: currentToken.tokenFamilyId,
        expiresAt: new Date(
          Date.now() + env.REFRESH_TOKEN_EXPIRES_IN_DAYS * 24 * 60 * 60 * 1000,
        ),
        ip: metadata.ipAddress,
        userAgent: metadata.userAgent,
      };

      const rotatedToken = await this.authRepository.rotateRefreshToken({
        currentTokenHash,
        replacementToken,
        rotatedAt: new Date(),
      });

      if (!rotatedToken) {
        const latestToken =
          await this.authRepository.findRefreshTokenByHash(currentTokenHash);

        if (latestToken?.revokedAt && latestToken.replacedBy) {
          await this.authRepository.revokeRefreshTokenFamily(
            latestToken.tokenFamilyId,
            new Date(),
          );

          this.logger.warn(
            {
              event: 'auth.session.refresh.reuse_detected',
              userId: latestToken.userId,
              tokenFamilyId: latestToken.tokenFamilyId,
            },
            'Concurrent refresh token reuse detected; token family revoked.',
          );
        }

        throw new AppError('Invalid or expired refresh token.', 401);
      }

      const accessToken = await signAccessToken({
        userId: user.id,
        role: user.role,
      });

      this.logger.info(
        {
          event: 'auth.session.refreshed',
          userId: user.id,
        },
        'User session refreshed successfully.',
      );

      return {
        user: this.toAuthenticatedUser(user),
        accessToken,
        refreshToken: replacementRawToken,
        refreshTokenExpiresAt: replacementToken.expiresAt,
      };
    });
  }

  async logout(rawRefreshToken: string): Promise<void> {
    return this.executeWithLogging('auth.logout', async () => {
      const revoked = await this.authRepository.revokeRefreshToken(
        hashToken(rawRefreshToken),
        new Date(),
      );

      if (revoked) {
        this.logger.info(
          { event: 'auth.logout.completed' },
          'User session logged out successfully.',
        );
      }
    });
  }

  async changePassword(userId: string, data: ChangePasswordDto): Promise<void> {
    return this.executeWithLogging('auth.password.change', async () => {
      const user = await this.authRepository.findUserById(userId);

      if (!user) {
        throw new AppError('User account was not found.', 404);
      }

      const currentPasswordIsValid = await verifyPassword(
        data.currentPassword,
        user.passwordHash,
      );

      if (!currentPasswordIsValid) {
        this.logger.warn(
          {
            event: 'auth.password.change.failed',
            userId,
            reason: 'incorrect_current_password',
          },
          'Password change attempt failed.',
        );

        throw new AppError('Your current password is incorrect.', 400);
      }

      const newPasswordHash = await hashPassword(data.newPassword);

      await this.authRepository.updatePasswordAndRevokeSessions(
        userId,
        newPasswordHash,
        new Date(),
      );

      this.logger.info(
        {
          event: 'auth.password.changed',
          userId,
        },
        'User password changed successfully; existing refresh sessions revoked.',
      );
    });
  }
}

export default AuthService;
