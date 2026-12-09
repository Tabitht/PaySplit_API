import { SignJWT } from 'jose';

import { env } from '../../../src/config/env.js';
import {
  signAccessToken,
  verifyAccessToken,
} from '../../../src/utils/jwt.util.js';

const JWT_SECRET = new TextEncoder().encode(env!.JWT_ACCESS_SECRET);

const createCustomToken = async (
  payload: Record<string, unknown>,
  options: {
    subject?: string;
    issuer?: string;
    audience?: string;
    expiresIn?: string;
  } = {},
): Promise<string> => {
  let token = new SignJWT(payload)
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .setIssuedAt();

  if (options.subject !== undefined) {
    token = token.setSubject(options.subject);
  }

  if (options.issuer !== undefined) {
    token = token.setIssuer(options.issuer);
  }

  if (options.audience !== undefined) {
    token = token.setAudience(options.audience);
  }

  if (options.expiresIn !== undefined) {
    token = token.setExpirationTime(options.expiresIn);
  }

  return token.sign(JWT_SECRET);
};

describe('JWT utility', () => {
  describe('signAccessToken', () => {
    it('should generate a JWT for a USER', async () => {
      const token = await signAccessToken({
        userId: 'user-123',
        role: 'USER',
      });

      expect(token).toBeDefined();
      expect(token.split('.')).toHaveLength(3);
    });

    it('should generate a JWT for an ADMIN', async () => {
      const token = await signAccessToken({
        userId: 'admin-123',
        role: 'ADMIN',
      });

      expect(token).toBeDefined();
      expect(token.split('.')).toHaveLength(3);
    });

    it('should generate valid tokens for separate signing operations', async () => {
      const payload = {
        userId: 'user-123',
        role: 'USER' as const,
      };

      const firstToken = await signAccessToken(payload);
      const secondToken = await signAccessToken(payload);

      await expect(verifyAccessToken(firstToken)).resolves.toEqual(payload);
      await expect(verifyAccessToken(secondToken)).resolves.toEqual(payload);
    });
  });

  describe('verifyAccessToken', () => {
    it('should verify a valid USER access token', async () => {
      const token = await signAccessToken({
        userId: 'user-123',
        role: 'USER',
      });

      await expect(verifyAccessToken(token)).resolves.toEqual({
        userId: 'user-123',
        role: 'USER',
      });
    });

    it('should verify a valid ADMIN access token', async () => {
      const token = await signAccessToken({
        userId: 'admin-123',
        role: 'ADMIN',
      });

      await expect(verifyAccessToken(token)).resolves.toEqual({
        userId: 'admin-123',
        role: 'ADMIN',
      });
    });

    it('should reject an empty token', async () => {
      await expect(verifyAccessToken('')).resolves.toBeNull();
    });

    it('should reject a malformed token', async () => {
      await expect(
        verifyAccessToken('this-is-not-a-valid-jwt'),
      ).resolves.toBeNull();
    });

    it('should reject a token with an invalid signature', async () => {
      const token = await signAccessToken({
        userId: 'user-123',
        role: 'USER',
      });

      const parts = token.split('.');
      const signature = parts[2];

      if (!signature) {
        throw new Error('Expected JWT signature.');
      }

      const modifiedSignature = `${signature.slice(0, -1)}${
        signature.endsWith('A') ? 'B' : 'A'
      }`;

      const modifiedToken = [parts[0], parts[1], modifiedSignature].join('.');

      await expect(verifyAccessToken(modifiedToken)).resolves.toBeNull();
    });

    it('should reject a token with an invalid signing algorithm', async () => {
      const token = new SignJWT({
        role: 'USER',
        tokenType: 'access',
      })
        .setProtectedHeader({ alg: 'HS384', typ: 'JWT' })
        .setSubject('user-123')
        .setIssuer(env.APP_URL)
        .setAudience(env.APP_URL)
        .setIssuedAt()
        .setExpirationTime('15m')
        .sign(JWT_SECRET);

      await expect(verifyAccessToken(await token)).resolves.toBeNull();
    });

    it('should reject an expired token', async () => {
      const token = await createCustomToken(
        {
          role: 'USER',
          tokenType: 'access',
        },
        {
          subject: 'user-123',
          issuer: env.APP_URL,
          audience: env.APP_URL,
          expiresIn: '1s',
        },
      );

      // Use a token with an explicitly expired timestamp.
      const expiredToken = await new SignJWT({
        role: 'USER',
        tokenType: 'access',
      })
        .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
        .setSubject('user-123')
        .setIssuer(env.APP_URL)
        .setAudience(env.APP_URL)
        .setIssuedAt()
        .setExpirationTime(1)
        .sign(JWT_SECRET);

      expect(token).toBeDefined();
      await expect(verifyAccessToken(expiredToken)).resolves.toBeNull();
    });

    it('should reject a token with an incorrect issuer', async () => {
      const token = await createCustomToken(
        {
          role: 'USER',
          tokenType: 'access',
        },
        {
          subject: 'user-123',
          issuer: 'https://wrong-issuer.example.com',
          audience: env.APP_URL,
          expiresIn: '15m',
        },
      );

      await expect(verifyAccessToken(token)).resolves.toBeNull();
    });

    it('should reject a token with an incorrect audience', async () => {
      const token = await createCustomToken(
        {
          role: 'USER',
          tokenType: 'access',
        },
        {
          subject: 'user-123',
          issuer: env.APP_URL,
          audience: 'https://wrong-audience.example.com',
          expiresIn: '15m',
        },
      );

      await expect(verifyAccessToken(token)).resolves.toBeNull();
    });

    it('should reject a token without a subject', async () => {
      const token = await createCustomToken(
        {
          role: 'USER',
          tokenType: 'access',
        },
        {
          issuer: env.APP_URL,
          audience: env.APP_URL,
          expiresIn: '15m',
        },
      );

      await expect(verifyAccessToken(token)).resolves.toBeNull();
    });

    it('should reject a token with an unsupported role', async () => {
      const token = await createCustomToken(
        {
          role: 'SUPER_ADMIN',
          tokenType: 'access',
        },
        {
          subject: 'user-123',
          issuer: env.APP_URL,
          audience: env.APP_URL,
          expiresIn: '15m',
        },
      );

      await expect(verifyAccessToken(token)).resolves.toBeNull();
    });

    it('should reject a token without a role', async () => {
      const token = await createCustomToken(
        {
          tokenType: 'access',
        },
        {
          subject: 'user-123',
          issuer: env.APP_URL,
          audience: env.APP_URL,
          expiresIn: '15m',
        },
      );

      await expect(verifyAccessToken(token)).resolves.toBeNull();
    });

    it('should reject a token with an incorrect token type', async () => {
      const token = await createCustomToken(
        {
          role: 'USER',
          tokenType: 'refresh',
        },
        {
          subject: 'user-123',
          issuer: env.APP_URL,
          audience: env.APP_URL,
          expiresIn: '15m',
        },
      );

      await expect(verifyAccessToken(token)).resolves.toBeNull();
    });
  });
});
