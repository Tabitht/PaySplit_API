import {
  hashPassword,
  verifyPassword,
} from '../../../src/utils/password.util.js';

describe('Password utility', () => {
  const password = 'StrongPassword123!';

  describe('hashPassword', () => {
    it('should hash a password', async () => {
      const passwordHash = await hashPassword(password);

      expect(passwordHash).toBeDefined();
      expect(passwordHash).not.toBe(password);
    });

    it('should generate an Argon2id hash', async () => {
      const passwordHash = await hashPassword(password);

      expect(passwordHash).toContain('$argon2id$');
    });

    it('should generate different hashes for the same password', async () => {
      const firstHash = await hashPassword(password);
      const secondHash = await hashPassword(password);

      expect(firstHash).not.toBe(secondHash);
    });
  });

  describe('verifyPassword', () => {
    it('should verify the correct password', async () => {
      const passwordHash = await hashPassword(password);

      await expect(verifyPassword(password, passwordHash)).resolves.toBe(true);
    });

    it('should reject an incorrect password', async () => {
      const passwordHash = await hashPassword(password);

      await expect(
        verifyPassword('WrongPassword123!', passwordHash),
      ).resolves.toBe(false);
    });

    it('should return false for an empty password', async () => {
      const passwordHash = await hashPassword(password);

      await expect(verifyPassword('', passwordHash)).resolves.toBe(false);
    });

    it('should return false for an invalid password hash', async () => {
      await expect(
        verifyPassword(password, 'not-a-valid-argon2-hash'),
      ).resolves.toBe(false);
    });

    it('should return false for an empty password hash', async () => {
      await expect(verifyPassword(password, '')).resolves.toBe(false);
    });
  });
});
