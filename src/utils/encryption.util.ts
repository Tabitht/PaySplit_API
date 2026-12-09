import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

import { env } from '../config/env.js';

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12;
const AUTH_TAG_LENGTH = 16;
const AAD = Buffer.from('paysplit-outbox:v1', 'utf8');

const getEncryptionKey = (): Buffer => {
  const key = Buffer.from(env.OUTBOX_ENCRYPTION_KEY, 'base64');

  if (key.length !== 32) {
    throw new Error('OUTBOX_ENCRYPTION_KEY must decode to exactly 32 bytes.');
  }

  return key;
};

export const encryptPayload = (plaintext: string): string => {
  const iv = randomBytes(IV_LENGTH);
  const cipher = createCipheriv(ALGORITHM, getEncryptionKey(), iv);

  cipher.setAAD(AAD);

  const encrypted = Buffer.concat([
    cipher.update(plaintext, 'utf8'),
    cipher.final(),
  ]);

  return [
    'v1',
    iv.toString('base64url'),
    cipher.getAuthTag().toString('base64url'),
    encrypted.toString('base64url'),
  ].join('.');
};

export const decryptPayload = (encryptedPayload: string): string => {
  const parts = encryptedPayload.split('.');

  if (parts.length !== 4 || parts[0] !== 'v1') {
    throw new Error('Invalid encrypted payload format.');
  }

  const [, encodedIv, encodedAuthTag, encodedCiphertext] = parts;

  if (!encodedIv || !encodedAuthTag || encodedCiphertext === undefined) {
    throw new Error('Incomplete encrypted payload.');
  }

  const iv = Buffer.from(encodedIv, 'base64url');
  const authTag = Buffer.from(encodedAuthTag, 'base64url');
  const ciphertext = Buffer.from(encodedCiphertext, 'base64url');

  if (iv.length !== IV_LENGTH || authTag.length !== AUTH_TAG_LENGTH) {
    throw new Error('Invalid encrypted payload parameters.');
  }

  const decipher = createDecipheriv(ALGORITHM, getEncryptionKey(), iv);

  decipher.setAAD(AAD);
  decipher.setAuthTag(authTag);

  return Buffer.concat([
    decipher.update(ciphertext),
    decipher.final(),
  ]).toString('utf8');
};
