import type { Logger } from 'pino';

import { env } from '../../config/env.js';

import type {
  IDojahIdentityClient,
  IDojahIdentityLookupResponse,
} from './dojah.interface.js';
import DojahIntegrationError from './dojah.error.js';

const REQUEST_TIMEOUT_MS = 10_000;

type DojahIdentityParameter = 'bvn' | 'nin';

class DojahClient implements IDojahIdentityClient {
  private readonly baseUrl: string;
  private readonly appId: string;
  private readonly secretKey: string;

  constructor(private readonly logger: Logger) {
    const baseUrl = env.DOJAH_BASE_URL;
    const appId = env.DOJAH_APP_ID;
    const secretKey = env.DOJAH_SECRET_KEY;

    if (!baseUrl || !appId || !secretKey) {
      throw new Error(
        'Dojah integration configuration is incomplete. Check DOJAH_BASE_URL, DOJAH_APP_ID and DOJAH_SECRET_KEY.',
      );
    }

    this.baseUrl = baseUrl.replace(/\/+$/, '');
    this.appId = appId;
    this.secretKey = secretKey;
  }

  async verifyBvn(bvn: string): Promise<IDojahIdentityLookupResponse> {
    return this.makeRequest('/api/v1/kyc/bvn', 'bvn', bvn);
  }

  async verifyNin(nin: string): Promise<IDojahIdentityLookupResponse> {
    return this.makeRequest('/api/v1/kyc/nin', 'nin', nin);
  }

  private async makeRequest(
    endpoint: string,
    identityParameter: DojahIdentityParameter,
    identityNumber: string,
  ): Promise<IDojahIdentityLookupResponse> {
    const url = new URL(`${this.baseUrl}${endpoint}`);

    url.searchParams.set(identityParameter, identityNumber);

    this.logger.debug(
      {
        provider: 'dojah',
        endpoint,
        operation: `verify_${identityParameter}`,
      },
      'Starting identity verification request.',
    );

    let response: Response;

    try {
      response = await fetch(url, {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          AppId: this.appId,
          Authorization: this.secretKey,
        },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (error: unknown) {
      const isTimeout =
        error instanceof Error &&
        (error.name === 'TimeoutError' || error.name === 'AbortError');

      this.logger.error(
        {
          provider: 'dojah',
          endpoint,
          operation: `verify_${identityParameter}`,
          errorType: error instanceof Error ? error.name : 'UnknownError',
        },
        isTimeout
          ? 'Dojah verification request timed out.'
          : 'Unable to connect to Dojah.',
      );

      throw new DojahIntegrationError(
        isTimeout
          ? 'Dojah verification request timed out.'
          : 'Unable to connect to the Dojah verification service.',
        null,
        true,
      );
    }

    let responseBody: unknown;

    try {
      responseBody = await response.json();
    } catch {
      this.logger.error(
        {
          provider: 'dojah',
          endpoint,
          statusCode: response.status,
        },
        'Dojah returned an invalid JSON response.',
      );

      throw new DojahIntegrationError(
        'Dojah returned an invalid response.',
        response.status,
        response.status >= 500,
      );
    }

    if (!response.ok) {
      const retryable =
        response.status === 408 ||
        response.status === 429 ||
        response.status === 424 ||
        response.status >= 500;

      const logContext = {
        provider: 'dojah',
        endpoint,
        operation: `verify_${identityParameter}`,
        statusCode: response.status,
        retryable,
      };

      if (retryable) {
        this.logger.warn(
          logContext,
          'Dojah verification request failed and may be retried.',
        );
      } else {
        this.logger.warn(
          logContext,
          'Dojah rejected the verification request.',
        );
      }

      throw new DojahIntegrationError(
        `Dojah verification failed with HTTP status ${response.status}.`,
        response.status,
        retryable,
      );
    }

    if (
      typeof responseBody !== 'object' ||
      responseBody === null ||
      Array.isArray(responseBody)
    ) {
      this.logger.error(
        {
          provider: 'dojah',
          endpoint,
          statusCode: response.status,
        },
        'Dojah returned an unexpected response structure.',
      );

      throw new DojahIntegrationError(
        'Dojah returned an unexpected response format.',
        response.status,
      );
    }

    this.logger.info(
      {
        provider: 'dojah',
        endpoint,
        operation: `verify_${identityParameter}`,
        statusCode: response.status,
      },
      'Dojah verification request completed successfully.',
    );

    return responseBody as IDojahIdentityLookupResponse;
  }
}

export default DojahClient;
