import { createHmac, timingSafeEqual } from 'node:crypto';

import { env } from '../../config/env.js';

class PaystackWebhookIntegration {
  verifySignature(rawBody: Buffer, signature: string | undefined): boolean {
    if (!env.PAYSTACK_SECRET_KEY || !signature) {
      return false;
    }

    const expected = createHmac('sha512', env.PAYSTACK_SECRET_KEY)
      .update(rawBody)
      .digest();

    let received: Buffer;
    try {
      received = Buffer.from(signature, 'hex');
    } catch {
      return false;
    }

    return (
      received.length === expected.length &&
      timingSafeEqual(received, expected)
    );
  }
}

export default PaystackWebhookIntegration;
