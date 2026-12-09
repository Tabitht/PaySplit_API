import type { PrismaClient } from '../generated/prisma/client.js';

import type {
  IAuthRepository,
  IAuthUserRecord,
  ICreatePasswordResetRequest,
  ICreateRefreshToken,
  ICreateRefreshTokenRotation,
  ICreateUserWithVerification,
  IRefreshTokenRecord,
  ICreateOneTimeToken,
  ICreateOutboxEmail,
} from '../interfaces/auth.interface.js';

class AuthRepository implements IAuthRepository {
  constructor(private readonly prisma: PrismaClient) {}

  /**
   * Creates a user, verification token and verification email
   * outbox record atomically.
   */
  async createUserWithVerification(
    data: ICreateUserWithVerification,
  ): Promise<IAuthUserRecord> {
    return this.prisma.$transaction(async (transaction) => {
      const user = await transaction.user.create({
        data: {
          ...data.user,
        },
      });

      await transaction.verificationToken.create({
        data: {
          ...data.verificationToken,
          userId: user.id,
        },
      });

      await transaction.outboxEmail.create({
        data: {
          ...data.email,
        },
      });

      return user;
    });
  }

  async findUserByEmail(email: string): Promise<IAuthUserRecord | null> {
    return this.prisma.user.findFirst({
      where: {
        email,
        deletedAt: null,
      },
    });
  }

  async findUserById(userId: string): Promise<IAuthUserRecord | null> {
    return this.prisma.user.findFirst({
      where: {
        id: userId,
        deletedAt: null,
      },
    });
  }

  /**
   * Consumes a verification token and verifies the associated user
   * in the same transaction.
   */
  async verifyEmail(hashedToken: string, verifiedAt: Date): Promise<boolean> {
    return this.prisma.$transaction(async (transaction) => {
      const token = await transaction.verificationToken.findUnique({
        where: { hashedToken },
      });

      if (!token || token.usedAt !== null || token.expiresAt <= verifiedAt) {
        return false;
      }

      const consumed = await transaction.verificationToken.updateMany({
        where: {
          id: token.id,
          usedAt: null,
          expiresAt: { gt: verifiedAt },
        },
        data: {
          usedAt: verifiedAt,
        },
      });

      if (consumed.count !== 1) {
        return false;
      }

      await transaction.user.update({
        where: { id: token.userId },
        data: {
          emailVerifiedAt: verifiedAt,
        },
      });

      return true;
    });
  }

  /**
   * Persists a password-reset token and its email outbox record
   * atomically.
   */
  async createPasswordResetRequest(
    data: ICreatePasswordResetRequest,
  ): Promise<void> {
    await this.prisma.$transaction(async (transaction) => {
      await transaction.resetToken.create({
        data: {
          ...data.resetToken,
        },
      });

      await transaction.outboxEmail.create({
        data: {
          ...data.email,
        },
      });
    });
  }

  /**
   * Consumes a password-reset token, changes the password and
   * revokes existing sessions atomically.
   */
  async resetPassword(
    hashedToken: string,
    passwordHash: string,
    resetAt: Date,
  ): Promise<boolean> {
    return this.prisma.$transaction(async (transaction) => {
      const token = await transaction.resetToken.findUnique({
        where: { hashedToken },
      });

      if (!token || token.usedAt !== null || token.expiresAt <= resetAt) {
        return false;
      }

      const consumed = await transaction.resetToken.updateMany({
        where: {
          id: token.id,
          usedAt: null,
          expiresAt: { gt: resetAt },
        },
        data: {
          usedAt: resetAt,
        },
      });

      if (consumed.count !== 1) {
        return false;
      }

      const userUpdate = await transaction.user.updateMany({
        where: {
          id: token.userId,
          deletedAt: null,
        },
        data: {
          passwordHash,
        },
      });

      if (userUpdate.count !== 1) {
        throw new Error(
          'Unable to update the password for the associated user.',
        );
      }

      await transaction.refreshToken.updateMany({
        where: {
          userId: token.userId,
          revokedAt: null,
        },
        data: {
          revokedAt: resetAt,
        },
      });

      return true;
    });
  }

  /**
   * Changes an authenticated user's password and revokes all
   * active refresh tokens atomically.
   */
  async updatePasswordAndRevokeSessions(
    userId: string,
    passwordHash: string,
    changedAt: Date,
  ): Promise<void> {
    await this.prisma.$transaction(async (transaction) => {
      const userUpdate = await transaction.user.updateMany({
        where: {
          id: userId,
          deletedAt: null,
        },
        data: {
          passwordHash,
        },
      });

      if (userUpdate.count !== 1) {
        throw new Error('Unable to update the user password.');
      }

      await transaction.refreshToken.updateMany({
        where: {
          userId,
          revokedAt: null,
        },
        data: {
          revokedAt: changedAt,
        },
      });
    });
  }

  async createVerificationRequest(
    userId: string,
    verificationToken: ICreateOneTimeToken,
    email: ICreateOutboxEmail,
  ): Promise<void> {
    await this.prisma.$transaction(async (transaction) => {
      await transaction.verificationToken.updateMany({
        where: {
          userId,
          usedAt: null,
        },
        data: {
          usedAt: new Date(),
        },
      });

      await transaction.verificationToken.create({
        data: {
          ...verificationToken,
          userId,
        },
      });

      await transaction.outboxEmail.create({
        data: email,
      });
    });
  }

  async createRefreshToken(
    data: ICreateRefreshToken,
  ): Promise<IRefreshTokenRecord> {
    return this.prisma.refreshToken.create({
      data: {
        ...data,
      },
    });
  }

  async findRefreshTokenByHash(
    hashedToken: string,
  ): Promise<IRefreshTokenRecord | null> {
    return this.prisma.refreshToken.findUnique({
      where: { hashedToken },
    });
  }

  /**
   * Rotates a refresh token atomically.
   *
   * Returns null if the current token is missing, expired or
   * already revoked.
   */
  async rotateRefreshToken(
    data: ICreateRefreshTokenRotation,
  ): Promise<IRefreshTokenRecord | null> {
    return this.prisma.$transaction(async (transaction) => {
      const currentToken = await transaction.refreshToken.findUnique({
        where: {
          hashedToken: data.currentTokenHash,
        },
      });

      if (
        !currentToken ||
        currentToken.revokedAt !== null ||
        currentToken.expiresAt <= data.rotatedAt
      ) {
        return null;
      }

      const revoked = await transaction.refreshToken.updateMany({
        where: {
          id: currentToken.id,
          revokedAt: null,
          expiresAt: { gt: data.rotatedAt },
        },
        data: {
          revokedAt: data.rotatedAt,
        },
      });

      if (revoked.count !== 1) {
        return null;
      }

      const replacement = await transaction.refreshToken.create({
        data: {
          ...data.replacementToken,
        },
      });

      await transaction.refreshToken.update({
        where: {
          id: currentToken.id,
        },
        data: {
          replacedBy: replacement.id,
        },
      });

      return replacement;
    });
  }

  async revokeRefreshToken(
    hashedToken: string,
    revokedAt: Date,
  ): Promise<boolean> {
    const result = await this.prisma.refreshToken.updateMany({
      where: {
        hashedToken,
        revokedAt: null,
      },
      data: {
        revokedAt,
      },
    });

    return result.count === 1;
  }

  async revokeAllUserRefreshTokens(
    userId: string,
    revokedAt: Date,
  ): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: {
        userId,
        revokedAt: null,
      },
      data: {
        revokedAt,
      },
    });
  }

  async revokeRefreshTokenFamily(
    tokenFamilyId: string,
    revokedAt: Date,
  ): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: {
        tokenFamilyId,
        revokedAt: null,
      },
      data: {
        revokedAt,
      },
    });
  }
}

export default AuthRepository;
