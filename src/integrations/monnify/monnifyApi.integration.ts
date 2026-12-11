import { z } from 'zod';

import { env } from '../../config/env.js';
import { logger } from '../../config/logger.js';

const authResponseSchema = z.object({
  requestSuccessful: z.literal(true),
  responseBody: z.object({
    accessToken: z.string().min(1),
    expiresIn: z.number().int().positive(),
  }),
});

export class MonnifyIntegrationError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number | null,
    public readonly retryable: boolean,
    public readonly outcomeUnknown: boolean,
    public readonly providerCode?: string,
  ) {
    super(message);
    this.name = 'MonnifyIntegrationError';
  }
}

class MonnifyApiIntegration {
  private accessToken: string | null = null;
  private accessTokenExpiresAt = 0;

  private getCredentials(): { apiKey: string; secretKey: string } {
    if (!env.MONNIFY_API_KEY || !env.MONNIFY_SECRET_KEY) {
      throw new MonnifyIntegrationError(
        'Monnify API credentials are not configured.',
        503,
        false,
        false,
      );
    }

    return {
      apiKey: env.MONNIFY_API_KEY,
      secretKey: env.MONNIFY_SECRET_KEY,
    };
  }

  private async authenticate(): Promise<string> {
    if (
      this.accessToken &&
      this.accessTokenExpiresAt > Date.now() + 60_000
    ) {
      return this.accessToken;
    }

    const { apiKey, secretKey } = this.getCredentials();
    const credentials = Buffer.from(`${apiKey}:${secretKey}`).toString(
      'base64',
    );

    let response: Response;

    try {
      response = await fetch(
        `${env.MONNIFY_BASE_URL.replace(/\/+$/, '')}/api/v1/auth/login`,
        {
          method: 'POST',
          headers: {
            Authorization: `Basic ${credentials}`,
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          signal: AbortSignal.timeout(15_000),
        },
      );
    } catch (error: unknown) {
      logger.error(
        {
          integration: 'monnify',
          operation: 'authenticate',
          errorName: error instanceof Error ? error.name : 'UnknownError',
          errorMessage:
            error instanceof Error ? error.message : 'Unknown network error.',
        },
        'Monnify authentication request failed.',
      );

      throw new MonnifyIntegrationError(
        'Unable to authenticate with Monnify.',
        null,
        true,
        true,
      );
    }

    let payload: unknown;

    try {
      payload = await response.json();
    } catch (error: unknown) {
      logger.error(
        {
          integration: 'monnify',
          operation: 'authenticate',
          statusCode: response.status,
          errorName: error instanceof Error ? error.name : 'InvalidResponse',
        },
        'Monnify returned an invalid authentication response.',
      );

      throw new MonnifyIntegrationError(
        'Monnify returned an invalid authentication response.',
        response.status,
        response.status >= 500,
        true,
      );
    }

    if (!response.ok) {
      logger.error(
        {
          integration: 'monnify',
          operation: 'authenticate',
          statusCode: response.status,
          retryable:
            response.status === 408 ||
            response.status === 429 ||
            response.status >= 500,
        },
        'Monnify authentication was rejected.',
      );

      throw new MonnifyIntegrationError(
        'Monnify authentication failed.',
        response.status,
        response.status === 408 ||
          response.status === 429 ||
          response.status >= 500,
        false,
      );
    }

    const parsed = authResponseSchema.safeParse(payload);

    if (!parsed.success) {
      logger.error(
        {
          integration: 'monnify',
          operation: 'authenticate',
          validationIssues: parsed.error.issues.map((issue) =>
            issue.path.join('.'),
          ),
        },
        'Monnify returned an unexpected authentication response.',
      );

      throw new MonnifyIntegrationError(
        'Monnify returned an unexpected authentication response.',
        response.status,
        false,
        true,
      );
    }

    this.accessToken = parsed.data.responseBody.accessToken;
    this.accessTokenExpiresAt =
      Date.now() + parsed.data.responseBody.expiresIn * 1_000;

    return this.accessToken;
  }

  async request<T>(
    operation: string,
    path: string,
    method: 'GET' | 'POST',
    schema: z.ZodType<T>,
    body?: Record<string, unknown>,
  ): Promise<T> {
    const accessToken = await this.authenticate();
    let response: Response;

    try {
      response = await fetch(
        `${env.MONNIFY_BASE_URL.replace(/\/+$/, '')}${path}`,
        {
          method,
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          ...(body ? { body: JSON.stringify(body) } : {}),
          signal: AbortSignal.timeout(15_000),
        },
      );
    } catch (error: unknown) {
      logger.error(
        {
          integration: 'monnify',
          operation,
          errorName: error instanceof Error ? error.name : 'UnknownError',
          errorMessage:
            error instanceof Error ? error.message : 'Unknown network error.',
        },
        'Monnify API request failed.',
      );

      throw new MonnifyIntegrationError(
        'Unable to determine the outcome of the Monnify request.',
        null,
        true,
        method === 'POST',
      );
    }

    let payload: unknown;

    try {
      payload = await response.json();
    } catch (error: unknown) {
      logger.error(
        {
          integration: 'monnify',
          operation,
          statusCode: response.status,
          errorName: error instanceof Error ? error.name : 'InvalidResponse',
        },
        'Monnify returned an invalid API response.',
      );

      throw new MonnifyIntegrationError(
        'Monnify returned an invalid response.',
        response.status,
        response.status >= 500,
        method === 'POST',
      );
    }

    if (!response.ok) {
      logger.error(
        {
          integration: 'monnify',
          operation,
          statusCode: response.status,
          retryable:
            response.status === 408 ||
            response.status === 429 ||
            response.status >= 500,
        },
        'Monnify rejected the API request.',
      );

      throw new MonnifyIntegrationError(
        'Monnify rejected the API request.',
        response.status,
        response.status === 408 ||
          response.status === 429 ||
          response.status >= 500,
        method === 'POST' &&
          (response.status === 408 || response.status >= 500),
      );
    }

    const parsed = schema.safeParse(payload);

    if (!parsed.success) {
      logger.error(
        {
          integration: 'monnify',
          operation,
          statusCode: response.status,
          validationIssues: parsed.error.issues.map((issue) =>
            issue.path.join('.'),
          ),
        },
        'Monnify returned an unexpected API response.',
      );

      throw new MonnifyIntegrationError(
        'Monnify returned an unexpected response.',
        response.status,
        false,
        method === 'POST',
      );
    }

    return parsed.data;
  }
}

export default MonnifyApiIntegration;
