import { createHmac, timingSafeEqual } from 'node:crypto';

import { env } from '../../config/env.js';
import { logger } from '../../config/logger.js';

class PaystackWebhookIntegration {
  verifySignature(rawBody: Buffer, signature: string | undefined): boolean {
    if (!env.PAYSTACK_SECRET_KEY) {
      logger.error(
        {
          integration: 'paystack',
          operation: 'verifyWebhookSignature',
          reason: 'missing_api_secret_key',
        },
        'Cannot verify Paystack webhook signature.',
      );

      return false;
    }

    if (!signature) {
      logger.warn(
        {
          integration: 'paystack',
          operation: 'verifyWebhookSignature',
          reason: 'missing_signature_header',
        },
        'Paystack webhook signature verification failed.',
      );

      return false;
    }

    if (!Buffer.isBuffer(rawBody)) {
      logger.warn(
        {
          integration: 'paystack',
          operation: 'verifyWebhookSignature',
          reason: 'missing_or_invalid_raw_body',
        },
        'Paystack webhook signature verification failed.',
      );

      return false;
    }

    if (!/^[a-fA-F0-9]{128}$/.test(signature)) {
      logger.warn(
        {
          integration: 'paystack',
          operation: 'verifyWebhookSignature',
          reason: 'invalid_signature_format',
        },
        'Paystack webhook signature verification failed.',
      );

      return false;
    }

    const expected = createHmac('sha512', env.PAYSTACK_SECRET_KEY)
      .update(rawBody)
      .digest();

    const received = Buffer.from(signature, 'hex');

    const isValid =
      received.length === expected.length &&
      timingSafeEqual(received, expected);

    if (!isValid) {
      logger.warn(
        {
          integration: 'paystack',
          operation: 'verifyWebhookSignature',
          reason: 'signature_mismatch',
        },
        'Paystack webhook signature verification failed.',
      );
    }

    return isValid;
  }
}

export default PaystackWebhookIntegration;
