import { z } from 'zod';

import type { Logger } from 'pino';

import { env } from '../../config/env.js';

import LuxandIntegrationError from './luxand.error.js';
import type {
  ILuxandLivenessClient,
  ILuxandLivenessResult,
} from './luxand.interface.js';

const REQUEST_TIMEOUT_MS = 15_000;

const luxandResponseSchema = z
  .object({
    liveness: z.union([z.boolean(), z.string(), z.number()]).optional(),
    live: z.union([z.boolean(), z.string(), z.number()]).optional(),
    isLive: z.union([z.boolean(), z.string(), z.number()]).optional(),
    is_live: z.union([z.boolean(), z.string(), z.number()]).optional(),
    result: z.union([z.boolean(), z.string(), z.number()]).optional(),
    status: z.union([z.string(), z.number()]).optional(),
    score: z.union([z.number(), z.string()]).optional(),
    confidence: z.union([z.number(), z.string()]).optional(),
    confidenceScore: z.union([z.number(), z.string()]).optional(),
    confidence_score: z.union([z.number(), z.string()]).optional(),
    livenessScore: z.union([z.number(), z.string()]).optional(),
    liveness_score: z.union([z.number(), z.string()]).optional(),
  })
  .passthrough();

type LuxandResponse = z.infer<typeof luxandResponseSchema>;

const normalizeBoolean = (value: unknown): boolean | null => {
  if (typeof value === 'boolean') {
    return value;
  }

  if (typeof value === 'number') {
    if (value === 0 || value === 1) {
      return value === 1;
    }

    return value >= 0.5;
  }

  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();

    if (
      ['live', 'real', 'genuine', 'true', 'passed', 'success'].includes(
        normalized,
      )
    ) {
      return true;
    }

    if (
      ['spoof', 'fake', 'false', 'failed', 'not_live', 'not-live'].includes(
        normalized,
      )
    ) {
      return false;
    }
  }

  return null;
};

const parseConfidenceScore = (payload: LuxandResponse): number | null => {
  const value =
    payload.confidenceScore ??
    payload.confidence_score ??
    payload.livenessScore ??
    payload.liveness_score ??
    payload.confidence ??
    payload.score;

  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null;
  }

  if (typeof value === 'string') {
    const parsed = Number(value);

    return Number.isFinite(parsed) ? parsed : null;
  }

  return null;
};

const parseLiveness = (payload: LuxandResponse): boolean | null => {
  for (const value of [
    payload.liveness,
    payload.live,
    payload.isLive,
    payload.is_live,
    payload.result,
  ]) {
    const normalized = normalizeBoolean(value);

    if (normalized !== null) {
      return normalized;
    }
  }

  if (typeof payload.status === 'string') {
    return normalizeBoolean(payload.status);
  }

  return null;
};

class LuxandClient implements ILuxandLivenessClient {
  private readonly baseUrl: string;

  constructor(private readonly logger: Logger) {
    this.baseUrl = env.LUXAND_BASE_URL.replace(/\/+$/, '');
  }

  async detectLiveness(
    photo: Buffer,
    contentType: string,
  ): Promise<ILuxandLivenessResult> {
    if (!env.LUXAND_API_TOKEN) {
      this.logger.error(
        {
          provider: 'luxand',
          operation: 'detect_liveness',
          reason: 'missing_api_token',
        },
        'Luxand liveness integration is not configured.',
      );

      throw new LuxandIntegrationError(
        'Luxand API token is not configured.',
        503,
        false,
      );
    }

    const formData = new FormData();
    const photoBlob = new Blob([new Uint8Array(photo)], {
      type: contentType,
    });

    formData.append('photo', photoBlob, 'selfie');

    this.logger.debug(
      {
        provider: 'luxand',
        operation: 'detect_liveness',
        contentType,
        photoSizeBytes: photo.byteLength,
      },
      'Starting Luxand liveness request.',
    );

    let response: Response;

    try {
      response = await fetch(`${this.baseUrl}/photo/liveness/v2`, {
        method: 'POST',
        headers: {
          token: env.LUXAND_API_TOKEN,
          Accept: 'application/json',
        },
        body: formData,
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (error: unknown) {
      const isTimeout =
        error instanceof Error &&
        (error.name === 'TimeoutError' || error.name === 'AbortError');

      this.logger.error(
        {
          provider: 'luxand',
          operation: 'detect_liveness',
          errorType: error instanceof Error ? error.name : 'UnknownError',
          isTimeout,
        },
        isTimeout
          ? 'Luxand liveness request timed out.'
          : 'Unable to connect to Luxand.',
      );

      throw new LuxandIntegrationError(
        isTimeout
          ? 'Luxand liveness request timed out.'
          : 'Unable to connect to the Luxand liveness service.',
        null,
        true,
      );
    }

    let responseText: string;

    try {
      responseText = await response.text();
    } catch (error: unknown) {
      this.logger.error(
        {
          provider: 'luxand',
          operation: 'detect_liveness',
          statusCode: response.status,
          errorType: error instanceof Error ? error.name : 'UnknownError',
          errorMessage:
            error instanceof Error ? error.message.slice(0, 300) : undefined,
          responseContentType: response.headers.get('content-type'),
        },
        'Failed to read Luxand response body.',
      );

      throw new LuxandIntegrationError(
        'Unable to read the Luxand response.',
        response.status,
        false,
      );
    }

    let responseBody: unknown;

    try {
      responseBody = JSON.parse(responseText);
    } catch {
      responseBody = undefined;
    }

    if (!response.ok) {
      const retryable =
        response.status === 408 ||
        response.status === 429 ||
        response.status >= 500;

      this.logger.warn(
        {
          provider: 'luxand',
          operation: 'detect_liveness',
          statusCode: response.status,
          retryable,
          responseContentType: response.headers.get('content-type'),
          providerResponse: responseText.slice(0, 300),
        },
        'Luxand rejected the liveness request.',
      );

      throw new LuxandIntegrationError(
        `Luxand liveness request failed with HTTP status ${response.status}.`,
        response.status,
        retryable,
      );
    }

    if (responseBody === undefined) {
      this.logger.error(
        {
          provider: 'luxand',
          operation: 'detect_liveness',
          statusCode: response.status,
          responseContentType: response.headers.get('content-type'),
        },
        'Luxand returned an invalid JSON response.',
      );

      throw new LuxandIntegrationError(
        'Luxand returned an invalid response.',
        response.status,
        false,
      );
    }

    const parsed = luxandResponseSchema.safeParse(responseBody);

    if (!parsed.success) {
      this.logger.error(
        {
          provider: 'luxand',
          operation: 'detect_liveness',
          statusCode: response.status,
          validationIssues: parsed.error.issues.map((issue) =>
            issue.path.join('.'),
          ),
        },
        'Luxand returned an unexpected liveness response.',
      );

      throw new LuxandIntegrationError(
        'Luxand returned an unexpected liveness response.',
        502,
        false,
      );
    }

    const isLive = parseLiveness(parsed.data);

    if (isLive === null) {
      this.logger.error(
        {
          provider: 'luxand',
          operation: 'detect_liveness',
          statusCode: response.status,
        },
        'Luxand liveness response did not contain a recognized result.',
      );

      throw new LuxandIntegrationError(
        'Luxand liveness response did not contain a recognized result.',
        502,
        false,
      );
    }

    const confidenceScore = parseConfidenceScore(parsed.data);

    this.logger.info(
      {
        provider: 'luxand',
        operation: 'detect_liveness',
        statusCode: response.status,
        isLive,
        confidenceScore,
      },
      'Luxand liveness request completed.',
    );

    return { isLive, confidenceScore };
  }
}

export default LuxandClient;
