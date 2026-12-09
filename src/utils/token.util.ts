import { createHash, randomBytes } from 'node:crypto';

export const generateSecureToken = (length = 32): string => {
  if (!Number.isInteger(length) || length < 32 || length > 128) {
    throw new Error('Token length must be between 32 and 128 bytes.');
  }

  return randomBytes(length).toString('base64url');
};

export const hashToken = (token: string): string => {
  return createHash('sha256').update(token, 'utf8').digest('hex');
};
