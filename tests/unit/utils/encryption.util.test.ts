import {
  decryptPayload,
  encryptPayload,
} from '../../../src/utils/encryption.util.js';

describe('Encryption utility', () => {
  describe('encryptPayload', () => {
    it('should encrypt a plaintext value', () => {
      const plaintext = 'user@example.com';

      const encrypted = encryptPayload(plaintext);

      expect(encrypted).not.toBe(plaintext);
      expect(encrypted.startsWith('v1.')).toBe(true);
    });

    it('should produce a payload with four parts', () => {
      const encrypted = encryptPayload('sensitive information');

      expect(encrypted.split('.')).toHaveLength(4);
    });

    it('should generate different encrypted payloads for the same plaintext', () => {
      const plaintext = 'sensitive information';

      const firstEncryption = encryptPayload(plaintext);
      const secondEncryption = encryptPayload(plaintext);

      expect(firstEncryption).not.toBe(secondEncryption);
    });

    it('should encrypt an empty string', () => {
      const encrypted = encryptPayload('');

      expect(encrypted).toBeDefined();
      expect(decryptPayload(encrypted)).toBe('');
    });

    it('should encrypt JSON payloads', () => {
      const payload = JSON.stringify({
        email: 'user@example.com',
        token: 'verification-token',
      });

      const encrypted = encryptPayload(payload);

      expect(encrypted).not.toContain('user@example.com');
      expect(encrypted).not.toContain('verification-token');
    });

    it('should encrypt Unicode characters correctly', () => {
      const plaintext = 'PaySplit – ₦100,000 – 日本語';

      const encrypted = encryptPayload(plaintext);

      expect(decryptPayload(encrypted)).toBe(plaintext);
    });
  });

  describe('decryptPayload', () => {
    it('should decrypt an encrypted plaintext value', () => {
      const plaintext = 'user@example.com';
      const encrypted = encryptPayload(plaintext);

      expect(decryptPayload(encrypted)).toBe(plaintext);
    });

    it('should decrypt JSON payloads correctly', () => {
      const payload = JSON.stringify({
        email: 'user@example.com',
        token: 'verification-token',
        purpose: 'VERIFY_EMAIL',
      });

      const encrypted = encryptPayload(payload);
      const decrypted = decryptPayload(encrypted);

      expect(JSON.parse(decrypted)).toEqual(JSON.parse(payload));
    });

    it('should reject an empty encrypted payload', () => {
      expect(() => decryptPayload('')).toThrow(
        'Invalid encrypted payload format.',
      );
    });

    it('should reject an unsupported encryption version', () => {
      expect(() => decryptPayload('v2.iv.authTag.ciphertext')).toThrow(
        'Invalid encrypted payload format.',
      );
    });

    it('should reject a payload with an incorrect number of parts', () => {
      expect(() => decryptPayload('v1.iv.authTag')).toThrow(
        'Invalid encrypted payload format.',
      );

      expect(() => decryptPayload('v1.iv.authTag.ciphertext.extra')).toThrow(
        'Invalid encrypted payload format.',
      );
    });

    it('should reject a payload with a missing IV', () => {
      expect(() => decryptPayload('v1..validAuthTag.validCiphertext')).toThrow(
        'Incomplete encrypted payload.',
      );
    });

    it('should reject a payload with a missing authentication tag', () => {
      expect(() => decryptPayload('v1.validIV..validCiphertext')).toThrow(
        'Incomplete encrypted payload.',
      );
    });

    it('should reject a payload with an invalid IV length', () => {
      expect(() => decryptPayload('v1.aQ.YWJjZGVmZ2hpamtsbW5vcA.YWJj')).toThrow(
        'Invalid encrypted payload parameters.',
      );
    });

    it('should reject a payload with an invalid authentication tag length', () => {
      expect(() => decryptPayload('v1.YWJjZGVmZ2hpamts.YWJj.YWJj')).toThrow(
        'Invalid encrypted payload parameters.',
      );
    });

    it('should reject ciphertext that has been modified', () => {
      const encrypted = encryptPayload('sensitive information');
      const parts = encrypted.split('.');

      const ciphertext = parts[3];

      if (!ciphertext) {
        throw new Error('Expected encrypted ciphertext.');
      }

      const modifiedCiphertext = `${ciphertext.slice(0, -1)}${
        ciphertext.endsWith('A') ? 'B' : 'A'
      }`;

      const modifiedPayload = [
        parts[0],
        parts[1],
        parts[2],
        modifiedCiphertext,
      ].join('.');

      expect(() => decryptPayload(modifiedPayload)).toThrow();
    });

    it('should reject an authentication tag that has been modified', () => {
      const encrypted = encryptPayload('sensitive information');
      const parts = encrypted.split('.');

      const authTag = parts[2];

      if (!authTag) {
        throw new Error('Expected an authentication tag.');
      }

      const modifiedAuthTag = `${authTag.slice(0, -1)}${
        authTag.endsWith('A') ? 'B' : 'A'
      }`;

      const modifiedPayload = [
        parts[0],
        parts[1],
        modifiedAuthTag,
        parts[3],
      ].join('.');

      expect(() => decryptPayload(modifiedPayload)).toThrow();
    });
  });
});
