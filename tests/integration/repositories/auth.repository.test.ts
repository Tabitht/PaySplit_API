import { randomUUID } from 'node:crypto';

import AuthRepository from '../../../src/repositories/auth.repository.js';
import {
  cleanTestDatabase,
  connectTestDatabase,
  disconnectTestDatabase,
  testPrisma,
} from '../../setup/testDatabase.js';

import type {
  ICreateOneTimeToken,
  ICreateOutboxEmail,
  ICreateRefreshToken,
  ICreateUserWithVerification,
} from '../../../src/interfaces/auth.interface.js';

import { hashToken } from '../../../src/utils/token.util.js';

const repository = new AuthRepository(testPrisma);

const createUserData = (
  overrides: Partial<ICreateUserWithVerification['user']> = {},
): ICreateUserWithVerification['user'] => ({
  firstName: 'Tabitha',
  lastName: 'Imafidon',
  email: `tabitha-${randomUUID()}@example.com`,
  passwordHash: 'test-password-hash',
  countryCode: 'NG',
  phoneNumber: `+234${Date.now().toString().slice(-10)}`,
  ...overrides,
});

const createOneTimeToken = (
  userId: string,
  token: string,
  expiresAt = new Date(Date.now() + 60 * 60 * 1000),
): ICreateOneTimeToken => ({
  userId,
  hashedToken: hashToken(token),
  expiresAt,
});

const createOutboxEmail = (
  recipient: string,
  overrides: Partial<ICreateOutboxEmail> = {},
): ICreateOutboxEmail => ({
  deduplicationKey: randomUUID(),
  recipient,
  type: 'VERIFY_EMAIL',
  encryptedPayload: 'encrypted-test-payload',
  ...overrides,
});

const createRefreshTokenData = (
  userId: string,
  token: string,
  tokenFamilyId = randomUUID(),
): ICreateRefreshToken => ({
  hashedToken: hashToken(token),
  userId,
  tokenFamilyId,
  expiresAt: new Date(Date.now() + 60 * 60 * 1000),
  ip: '127.0.0.1',
  userAgent: 'Integration Test',
});

describe('AuthRepository integration tests', () => {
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

  describe('createUserWithVerification', () => {
    it('should create a user, verification token and outbox email atomically', async () => {
      const userData = createUserData();
      const rawToken = randomUUID();

      const data: ICreateUserWithVerification = {
        user: userData,
        verificationToken: createOneTimeToken('', rawToken),
        email: createOutboxEmail(userData.email),
      };

      const user = await repository.createUserWithVerification(data);

      const verificationToken = await testPrisma.verificationToken.findUnique({
        where: { hashedToken: hashToken(rawToken) },
      });

      const outboxEmail = await testPrisma.outboxEmail.findUnique({
        where: {
          deduplicationKey: data.email.deduplicationKey,
        },
      });

      expect(user).toMatchObject({
        firstName: userData.firstName,
        lastName: userData.lastName,
        email: userData.email,
      });

      expect(verificationToken).toMatchObject({
        userId: user.id,
        hashedToken: hashToken(rawToken),
      });

      expect(outboxEmail).toMatchObject({
        recipient: userData.email,
        type: 'VERIFY_EMAIL',
        status: 'PENDING',
      });
    });

    it('should roll back user and verification token creation if outbox creation fails', async () => {
      const userData = createUserData();
      const duplicateKey = randomUUID();

      await testPrisma.outboxEmail.create({
        data: {
          ...createOutboxEmail(userData.email),
          deduplicationKey: duplicateKey,
        },
      });

      const rawToken = randomUUID();

      const data: ICreateUserWithVerification = {
        user: userData,
        verificationToken: createOneTimeToken('', rawToken),
        email: createOutboxEmail(userData.email, {
          deduplicationKey: duplicateKey,
        }),
      };

      await expect(
        repository.createUserWithVerification(data),
      ).rejects.toBeDefined();

      expect(
        await testPrisma.user.findUnique({
          where: { email: userData.email },
        }),
      ).toBeNull();

      expect(
        await testPrisma.verificationToken.findUnique({
          where: { hashedToken: hashToken(rawToken) },
        }),
      ).toBeNull();
    });
  });

  describe('findUserByEmail and findUserById', () => {
    it('should find an existing user by email and ID', async () => {
      const userData = createUserData();

      const user = await testPrisma.user.create({
        data: userData,
      });

      await expect(
        repository.findUserByEmail(user.email),
      ).resolves.toMatchObject({ id: user.id });

      await expect(repository.findUserById(user.id)).resolves.toMatchObject({
        email: user.email,
      });
    });

    it('should not return a soft-deleted user', async () => {
      const user = await testPrisma.user.create({
        data: {
          ...createUserData(),
          deletedAt: new Date(),
        },
      });

      await expect(repository.findUserByEmail(user.email)).resolves.toBeNull();

      await expect(repository.findUserById(user.id)).resolves.toBeNull();
    });
  });

  describe('verifyEmail', () => {
    it('should consume a valid token and verify the user', async () => {
      const user = await testPrisma.user.create({
        data: createUserData(),
      });

      const rawToken = randomUUID();
      const token = createOneTimeToken(user.id, rawToken);

      await testPrisma.verificationToken.create({ data: token });

      const verifiedAt = new Date();

      const result = await repository.verifyEmail(
        hashToken(rawToken),
        verifiedAt,
      );

      const updatedUser = await testPrisma.user.findUnique({
        where: { id: user.id },
      });

      const updatedToken = await testPrisma.verificationToken.findUnique({
        where: { hashedToken: hashToken(rawToken) },
      });

      expect(result).toBe(true);
      expect(updatedUser?.emailVerifiedAt?.getTime()).toBe(
        verifiedAt.getTime(),
      );
      expect(updatedToken?.usedAt?.getTime()).toBe(verifiedAt.getTime());
    });

    it('should reject a token that has already been consumed', async () => {
      const user = await testPrisma.user.create({
        data: createUserData(),
      });

      const rawToken = randomUUID();

      await testPrisma.verificationToken.create({
        data: {
          ...createOneTimeToken(user.id, rawToken),
          usedAt: new Date(),
        },
      });

      await expect(
        repository.verifyEmail(hashToken(rawToken), new Date()),
      ).resolves.toBe(false);
    });

    it('should reject an expired verification token', async () => {
      const user = await testPrisma.user.create({
        data: createUserData(),
      });

      const rawToken = randomUUID();

      await testPrisma.verificationToken.create({
        data: createOneTimeToken(
          user.id,
          rawToken,
          new Date(Date.now() - 1000),
        ),
      });

      await expect(
        repository.verifyEmail(hashToken(rawToken), new Date()),
      ).resolves.toBe(false);
    });
  });

  describe('resetPassword', () => {
    it('should update the password and revoke all active refresh tokens atomically', async () => {
      const user = await testPrisma.user.create({
        data: createUserData(),
      });

      const rawResetToken = randomUUID();

      await testPrisma.resetToken.create({
        data: createOneTimeToken(user.id, rawResetToken),
      });

      await testPrisma.refreshToken.create({
        data: createRefreshTokenData(user.id, randomUUID()),
      });

      const resetAt = new Date();
      const newPasswordHash = 'new-test-password-hash';

      const result = await repository.resetPassword(
        hashToken(rawResetToken),
        newPasswordHash,
        resetAt,
      );

      const updatedUser = await testPrisma.user.findUnique({
        where: { id: user.id },
      });

      const refreshTokens = await testPrisma.refreshToken.findMany({
        where: { userId: user.id },
      });

      const resetToken = await testPrisma.resetToken.findUnique({
        where: { hashedToken: hashToken(rawResetToken) },
      });

      expect(result).toBe(true);
      expect(updatedUser?.passwordHash).toBe(newPasswordHash);
      expect(resetToken?.usedAt).not.toBeNull();
      expect(refreshTokens).toHaveLength(1);
      expect(refreshTokens[0]?.revokedAt).not.toBeNull();
    });

    it('should reject an expired reset token without changing the password', async () => {
      const user = await testPrisma.user.create({
        data: createUserData(),
      });

      const rawToken = randomUUID();

      await testPrisma.resetToken.create({
        data: createOneTimeToken(
          user.id,
          rawToken,
          new Date(Date.now() - 1000),
        ),
      });

      const result = await repository.resetPassword(
        hashToken(rawToken),
        'new-password-hash',
        new Date(),
      );

      const unchangedUser = await testPrisma.user.findUnique({
        where: { id: user.id },
      });

      expect(result).toBe(false);
      expect(unchangedUser?.passwordHash).toBe(user.passwordHash);
    });
  });

  describe('createVerificationRequest', () => {
    it('should invalidate previous unused verification tokens before creating a new one', async () => {
      const user = await testPrisma.user.create({
        data: createUserData(),
      });

      const oldRawToken = randomUUID();
      const newRawToken = randomUUID();

      await testPrisma.verificationToken.create({
        data: createOneTimeToken(user.id, oldRawToken),
      });

      const newToken = createOneTimeToken(user.id, newRawToken);
      const email = createOutboxEmail(user.email);

      await repository.createVerificationRequest(user.id, newToken, email);

      const oldToken = await testPrisma.verificationToken.findUnique({
        where: { hashedToken: hashToken(oldRawToken) },
      });

      const newTokenRecord = await testPrisma.verificationToken.findUnique({
        where: { hashedToken: hashToken(newRawToken) },
      });

      expect(oldToken?.usedAt).not.toBeNull();
      expect(newTokenRecord?.usedAt).toBeNull();

      expect(
        await testPrisma.outboxEmail.findUnique({
          where: { deduplicationKey: email.deduplicationKey },
        }),
      ).not.toBeNull();
    });
  });

  describe('refresh tokens', () => {
    it('should create and retrieve a refresh token by its hash', async () => {
      const user = await testPrisma.user.create({
        data: createUserData(),
      });

      const rawToken = randomUUID();
      const tokenData = createRefreshTokenData(user.id, rawToken);

      const created = await repository.createRefreshToken(tokenData);

      const retrieved = await repository.findRefreshTokenByHash(
        hashToken(rawToken),
      );

      expect(created.userId).toBe(user.id);
      expect(retrieved?.id).toBe(created.id);
      expect(retrieved?.hashedToken).toBe(hashToken(rawToken));
    });

    it('should rotate a valid refresh token and link the replacement', async () => {
      const user = await testPrisma.user.create({
        data: createUserData(),
      });

      const familyId = randomUUID();
      const oldRawToken = randomUUID();
      const newRawToken = randomUUID();

      const oldToken = await repository.createRefreshToken(
        createRefreshTokenData(user.id, oldRawToken, familyId),
      );

      const rotatedAt = new Date();

      const replacement = await repository.rotateRefreshToken({
        currentTokenHash: hashToken(oldRawToken),
        replacementToken: createRefreshTokenData(
          user.id,
          newRawToken,
          familyId,
        ),
        rotatedAt,
      });

      const updatedOldToken = await testPrisma.refreshToken.findUnique({
        where: { id: oldToken.id },
      });

      expect(replacement).not.toBeNull();
      expect(replacement?.hashedToken).toBe(hashToken(newRawToken));
      expect(updatedOldToken?.revokedAt).not.toBeNull();
      expect(updatedOldToken?.replacedBy).toBe(replacement?.id);
    });

    it('should reject rotation of an already revoked token', async () => {
      const user = await testPrisma.user.create({
        data: createUserData(),
      });

      const rawToken = randomUUID();

      await repository.createRefreshToken({
        ...createRefreshTokenData(user.id, rawToken),
        // This token is revoked before rotation is attempted.
      });

      await testPrisma.refreshToken.update({
        where: { hashedToken: hashToken(rawToken) },
        data: { revokedAt: new Date() },
      });

      const result = await repository.rotateRefreshToken({
        currentTokenHash: hashToken(rawToken),
        replacementToken: createRefreshTokenData(user.id, randomUUID()),
        rotatedAt: new Date(),
      });

      expect(result).toBeNull();
    });
  });

  describe('session revocation', () => {
    it('should revoke all active refresh tokens belonging to a user', async () => {
      const user = await testPrisma.user.create({
        data: createUserData(),
      });

      await testPrisma.refreshToken.createMany({
        data: [
          createRefreshTokenData(user.id, randomUUID()),
          createRefreshTokenData(user.id, randomUUID()),
        ],
      });

      await repository.revokeAllUserRefreshTokens(user.id, new Date());

      const tokens = await testPrisma.refreshToken.findMany({
        where: { userId: user.id },
      });

      expect(tokens).toHaveLength(2);
      expect(tokens.every((token) => token.revokedAt !== null)).toBe(true);
    });

    it('should revoke only active tokens belonging to the specified token family', async () => {
      const user = await testPrisma.user.create({
        data: createUserData(),
      });

      const targetFamily = randomUUID();
      const otherFamily = randomUUID();

      await testPrisma.refreshToken.createMany({
        data: [
          createRefreshTokenData(user.id, randomUUID(), targetFamily),
          createRefreshTokenData(user.id, randomUUID(), targetFamily),
          createRefreshTokenData(user.id, randomUUID(), otherFamily),
        ],
      });

      await repository.revokeRefreshTokenFamily(targetFamily, new Date());

      const tokens = await testPrisma.refreshToken.findMany({
        orderBy: { tokenFamilyId: 'asc' },
      });

      const targetTokens = tokens.filter(
        (token) => token.tokenFamilyId === targetFamily,
      );

      const otherTokens = tokens.filter(
        (token) => token.tokenFamilyId === otherFamily,
      );

      expect(targetTokens.every((token) => token.revokedAt !== null)).toBe(
        true,
      );

      expect(otherTokens.every((token) => token.revokedAt === null)).toBe(true);
    });
  });
});
