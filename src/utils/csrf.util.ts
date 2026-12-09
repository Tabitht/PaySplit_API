import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

import { env } from '../config/env.js';

const generateSignature = (value: string): string => {
  return createHmac('sha256', env.CSRF_SECRET)
    .update(value, 'utf8')
    .digest('base64url');
};

export const generateCsrfToken = (): string => {
  const randomValue = randomBytes(32).toString('base64url');
  const signature = generateSignature(randomValue);

  return `${randomValue}.${signature}`;
};

export const verifyCsrfToken = (token: string): boolean => {
  const parts = token.split('.');

  if (parts.length !== 2) {
    return false;
  }

  const [randomValue, providedSignature] = parts;

  if (!randomValue || !providedSignature) {
    return false;
  }

  if (
    !/^[A-Za-z0-9_-]{43}$/.test(randomValue) ||
    !/^[A-Za-z0-9_-]{43}$/.test(providedSignature)
  ) {
    return false;
  }

  const expectedSignature = generateSignature(randomValue);

  const providedBuffer = Buffer.from(providedSignature);
  const expectedBuffer = Buffer.from(expectedSignature);

  if (providedBuffer.length !== expectedBuffer.length) {
    return false;
  }

  return timingSafeEqual(providedBuffer, expectedBuffer);
};
