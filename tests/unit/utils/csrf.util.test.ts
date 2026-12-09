import {
  generateCsrfToken,
  verifyCsrfToken,
} from '../../../src/utils/csrf.util.js';

describe('CSRF utility', () => {
  describe('generateCsrfToken', () => {
    it('should generate a CSRF token containing two parts', () => {
      const token = generateCsrfToken();
      const parts = token.split('.');

      expect(parts).toHaveLength(2);
    });

    it('should generate a 43-character random value', () => {
      const token = generateCsrfToken();
      const [randomValue] = token.split('.');

      expect(randomValue).toMatch(/^[A-Za-z0-9_-]{43}$/);
    });

    it('should generate a 43-character signature', () => {
      const token = generateCsrfToken();
      const [, signature] = token.split('.');

      expect(signature).toMatch(/^[A-Za-z0-9_-]{43}$/);
    });

    it('should generate unique tokens on successive calls', () => {
      const firstToken = generateCsrfToken();
      const secondToken = generateCsrfToken();

      expect(firstToken).not.toBe(secondToken);
    });

    it('should generate tokens that pass verification', () => {
      const token = generateCsrfToken();

      expect(verifyCsrfToken(token)).toBe(true);
    });
  });

  describe('verifyCsrfToken', () => {
    it('should accept a valid generated token', () => {
      expect(verifyCsrfToken(generateCsrfToken())).toBe(true);
    });

    it('should reject an empty token', () => {
      expect(verifyCsrfToken('')).toBe(false);
    });

    it('should reject a token without a separator', () => {
      expect(verifyCsrfToken('invalidtoken')).toBe(false);
    });

    it('should reject a token containing multiple separators', () => {
      expect(verifyCsrfToken('first.second.third')).toBe(false);
    });

    it('should reject a token with an empty random value', () => {
      expect(verifyCsrfToken('.validsignature')).toBe(false);
    });

    it('should reject a token with an empty signature', () => {
      expect(verifyCsrfToken('validrandomvalue.')).toBe(false);
    });

    it('should reject a random value with an invalid length', () => {
      const token = generateCsrfToken();
      const [, signature] = token.split('.');

      expect(verifyCsrfToken(`short.${signature}`)).toBe(false);
    });

    it('should reject a signature with an invalid length', () => {
      const token = generateCsrfToken();
      const [randomValue] = token.split('.');

      expect(verifyCsrfToken(`${randomValue}.short`)).toBe(false);
    });

    it('should reject a random value containing invalid characters', () => {
      const token = generateCsrfToken();
      const [, signature] = token.split('.');

      expect(verifyCsrfToken(`${'!'.repeat(43)}.${signature}`)).toBe(false);
    });

    it('should reject a signature containing invalid characters', () => {
      const token = generateCsrfToken();
      const [randomValue] = token.split('.');

      expect(verifyCsrfToken(`${randomValue}.${'!'.repeat(43)}`)).toBe(false);
    });

    it('should reject a token whose random value has been modified', () => {
      const token = generateCsrfToken();
      const [randomValue, signature] = token.split('.');

      const modifiedValue = `${randomValue?.slice(0, -1)}A`;

      expect(verifyCsrfToken(`${modifiedValue}.${signature}`)).toBe(false);
    });

    it('should reject a token whose signature has been modified', () => {
      const token = generateCsrfToken();
      const [randomValue, signature] = token.split('.');

      const modifiedSignature = `${signature?.slice(0, -1)}A`;

      expect(verifyCsrfToken(`${randomValue}.${modifiedSignature}`)).toBe(
        false,
      );
    });

    it('should reject a token signed with a different random value', () => {
      const firstToken = generateCsrfToken();
      const secondToken = generateCsrfToken();

      const [, firstSignature] = firstToken.split('.');
      const [secondRandomValue] = secondToken.split('.');

      expect(verifyCsrfToken(`${secondRandomValue}.${firstSignature}`)).toBe(
        false,
      );
    });
  });
});
