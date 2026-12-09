import {
  generateSecureToken,
  hashToken,
} from '../../../src/utils/token.util.js';

describe('Token utility', () => {
  describe('generateSecureToken', () => {
    it('should generate a token using the default length', () => {
      const token = generateSecureToken();

      expect(token).toBeDefined();
      expect(token).toHaveLength(43);
    });

    it('should generate a token using a custom valid length', () => {
      const token = generateSecureToken(64);

      expect(token).toHaveLength(86);
    });

    it('should generate a token with the minimum allowed length', () => {
      const token = generateSecureToken(32);

      expect(token).toHaveLength(43);
    });

    it('should generate a token with the maximum allowed length', () => {
      const token = generateSecureToken(128);

      expect(token).toHaveLength(171);
    });

    it('should generate URL-safe tokens', () => {
      const token = generateSecureToken();

      expect(token).toMatch(/^[A-Za-z0-9_-]+$/);
    });

    it('should generate unique tokens on successive calls', () => {
      const firstToken = generateSecureToken();
      const secondToken = generateSecureToken();

      expect(firstToken).not.toBe(secondToken);
    });

    it('should reject a length below 32 bytes', () => {
      expect(() => generateSecureToken(31)).toThrow(
        'Token length must be between 32 and 128 bytes.',
      );
    });

    it('should reject a length above 128 bytes', () => {
      expect(() => generateSecureToken(129)).toThrow(
        'Token length must be between 32 and 128 bytes.',
      );
    });

    it('should reject a fractional length', () => {
      expect(() => generateSecureToken(32.5)).toThrow(
        'Token length must be between 32 and 128 bytes.',
      );
    });

    it('should reject zero', () => {
      expect(() => generateSecureToken(0)).toThrow(
        'Token length must be between 32 and 128 bytes.',
      );
    });

    it('should reject a negative length', () => {
      expect(() => generateSecureToken(-32)).toThrow(
        'Token length must be between 32 and 128 bytes.',
      );
    });

    it('should reject NaN', () => {
      expect(() => generateSecureToken(Number.NaN)).toThrow(
        'Token length must be between 32 and 128 bytes.',
      );
    });
  });

  describe('hashToken', () => {
    it('should generate a SHA-256 hash', () => {
      const hash = hashToken('sample-token');

      expect(hash).toMatch(/^[a-f0-9]{64}$/);
    });

    it('should generate the same hash for the same input', () => {
      const token = 'sample-token';

      expect(hashToken(token)).toBe(hashToken(token));
    });

    it('should generate different hashes for different inputs', () => {
      expect(hashToken('token-one')).not.toBe(hashToken('token-two'));
    });

    it('should not return the original token', () => {
      const token = 'sensitive-refresh-token';

      expect(hashToken(token)).not.toBe(token);
    });

    it('should hash an empty string consistently', () => {
      const firstHash = hashToken('');
      const secondHash = hashToken('');

      expect(firstHash).toBe(secondHash);
      expect(firstHash).toMatch(/^[a-f0-9]{64}$/);
    });

    it('should handle Unicode input', () => {
      const hash = hashToken('PaySplit-₦-日本語');

      expect(hash).toMatch(/^[a-f0-9]{64}$/);
    });
  });
});
