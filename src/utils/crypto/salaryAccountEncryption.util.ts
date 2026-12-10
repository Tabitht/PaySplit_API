import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  hkdfSync,
  randomBytes,
} from 'node:crypto';

import { env } from '../../config/env.js';

const ALGORITHM = 'aes-256-gcm';
const KEY_LENGTH = 32;
const IV_LENGTH = 12;
const SALT_LENGTH = 32;
const TAG_LENGTH = 16;

const ENCRYPTION_CONTEXT = 'paysplit:salary-account:encryption:v1';
const FINGERPRINT_CONTEXT = 'paysplit:salary-account:fingerprint:v1';

const getMasterKey = (): Buffer => {
  const encodedKey = env.SALARY_ACCOUNT_ENCRYPTION_KEY;

  if (!encodedKey) {
    throw new Error('Salary account encryption is not configured.');
  }

  const key = Buffer.from(encodedKey, 'base64');

  if (key.length !== KEY_LENGTH) {
    throw new Error('Invalid salary account encryption key.');
  }

  return key;
};

const deriveKey = (context: string, salt: Buffer): Buffer => {
  return Buffer.from(
    hkdfSync('sha256', getMasterKey(), salt, Buffer.from(context), KEY_LENGTH),
  );
};

export const encryptSalaryAccountNumber = (accountNumber: string): string => {
  const normalizedAccountNumber = accountNumber.trim();

  if (!/^\d{10}$/.test(normalizedAccountNumber)) {
    throw new Error('Invalid salary account number.');
  }

  const salt = randomBytes(SALT_LENGTH);
  const iv = randomBytes(IV_LENGTH);
  const key = deriveKey(ENCRYPTION_CONTEXT, salt);

  const cipher = createCipheriv(ALGORITHM, key, iv);

  cipher.setAAD(Buffer.from(ENCRYPTION_CONTEXT));

  const encrypted = Buffer.concat([
    cipher.update(normalizedAccountNumber, 'utf8'),
    cipher.final(),
  ]);

  const authTag = cipher.getAuthTag();

  return [
    'v1',
    salt.toString('base64url'),
    iv.toString('base64url'),
    authTag.toString('base64url'),
    encrypted.toString('base64url'),
  ].join('.');
};

export const decryptSalaryAccountNumber = (encryptedValue: string): string => {
  const parts = encryptedValue.split('.');

  if (parts.length !== 5 || parts[0] !== 'v1') {
    throw new Error('Invalid encrypted salary account data.');
  }

  const [, encodedSalt, encodedIv, encodedTag, encodedCiphertext] = parts;

  if (!encodedSalt || !encodedIv || !encodedTag || !encodedCiphertext) {
    throw new Error('Invalid encrypted salary account data.');
  }

  const salt = Buffer.from(encodedSalt, 'base64url');
  const iv = Buffer.from(encodedIv, 'base64url');
  const authTag = Buffer.from(encodedTag, 'base64url');
  const ciphertext = Buffer.from(encodedCiphertext, 'base64url');

  if (
    salt.length !== SALT_LENGTH ||
    iv.length !== IV_LENGTH ||
    authTag.length !== TAG_LENGTH ||
    ciphertext.length === 0
  ) {
    throw new Error('Invalid encrypted salary account data.');
  }

  const key = deriveKey(ENCRYPTION_CONTEXT, salt);

  const decipher = createDecipheriv(ALGORITHM, key, iv);

  decipher.setAAD(Buffer.from(ENCRYPTION_CONTEXT));
  decipher.setAuthTag(authTag);

  const decrypted = Buffer.concat([
    decipher.update(ciphertext),
    decipher.final(),
  ]).toString('utf8');

  if (!/^\d{10}$/.test(decrypted)) {
    throw new Error('Invalid decrypted salary account data.');
  }

  return decrypted;
};

export const fingerprintSalaryAccountNumber = (
  accountNumber: string,
): string => {
  const normalizedAccountNumber = accountNumber.trim();

  if (!/^\d{10}$/.test(normalizedAccountNumber)) {
    throw new Error('Invalid salary account number.');
  }

  const key = deriveKey(FINGERPRINT_CONTEXT, Buffer.alloc(0));

  return createHmac('sha256', key)
    .update(normalizedAccountNumber)
    .digest('hex');
};
