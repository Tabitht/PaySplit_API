import { createHmac, timingSafeEqual } from 'node:crypto';

import { env } from '../../config/env.js';
import { logger } from '../../config/logger.js';

class MonnifyWebhookIntegration {
  verifySignature(rawBody: Buffer, signature: string | undefined): boolean {
    if (!env.MONNIFY_SECRET_KEY) {
      logger.error(
        {
          integration: 'monnify',
          operation: 'verifyWebhookSignature',
          reason: 'missing_secret_key',
        },
        'Monnify webhook verification is not configured.',
      );

      return false;
    }

    if (!signature) {
      const isSandbox = env.MONNIFY_BASE_URL.includes('sandbox');

      if (isSandbox) {
        logger.warn(
          {
            integration: 'monnify',
            operation: 'verifyWebhookSignature',
            reason: 'sandbox_signature_omitted',
          },
          'Monnify sandbox webhook signature was omitted.',
        );

        return true;
      }

      logger.warn(
        {
          integration: 'monnify',
          operation: 'verifyWebhookSignature',
          reason: 'missing_signature',
        },
        'Monnify webhook signature is missing.',
      );

      return false;
    }

    const expected = createHmac('sha512', env.MONNIFY_SECRET_KEY)
      .update(rawBody)
      .digest('hex');

    const provided = Buffer.from(signature, 'utf8');
    const calculated = Buffer.from(expected, 'utf8');

    if (
      provided.length !== calculated.length ||
      !timingSafeEqual(provided, calculated)
    ) {
      logger.warn(
        {
          integration: 'monnify',
          operation: 'verifyWebhookSignature',
          reason: 'signature_mismatch',
        },
        'Monnify webhook signature verification failed.',
      );

      return false;
    }

    return true;
  }
}

export default MonnifyWebhookIntegration;
