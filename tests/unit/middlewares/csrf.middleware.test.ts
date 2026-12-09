import type { NextFunction, Request, Response } from 'express';
import { jest } from '@jest/globals';
import {
  CSRF_COOKIE_NAME,
  CSRF_HEADER_NAME,
  issueCsrfToken,
} from '../../../src/middleware/csrf.middleware.js';
import csrfProtection from '../../../src/middleware/csrf.middleware.js';
import { env } from '../../../src/config/env.js';
import { generateCsrfToken } from '../../../src/utils/csrf.util.js';

interface RequestOptions {
  origin?: string;
  referer?: string;
  csrfHeader?: string;
  csrfCookie?: string;
}

const createRequest = (options: RequestOptions = {}): Request =>
  ({
    get: (headerName: string) => {
      switch (headerName.toLowerCase()) {
        case 'origin':
          return options.origin;
        case 'referer':
          return options.referer;
        case CSRF_HEADER_NAME:
          return options.csrfHeader;
        default:
          return undefined;
      }
    },
    cookies: options.csrfCookie
      ? { [CSRF_COOKIE_NAME]: options.csrfCookie }
      : {},
  }) as unknown as Request;

const response = {} as Response;

describe('CSRF middleware', () => {
  describe('issueCsrfToken', () => {
    it('should issue a CSRF token and set its cookie', () => {
      const req = createRequest();
      const cookie = jest.fn();
      const setHeader = jest.fn();
      const json = jest.fn();
      const res = {
        cookie,
        setHeader,
        status: jest.fn().mockReturnThis(),
        json,
      } as unknown as Response;
      const next = jest.fn<NextFunction>();

      issueCsrfToken(req, res, next);

      expect(cookie).toHaveBeenCalledWith(
        CSRF_COOKIE_NAME,
        expect.stringMatching(/^[A-Za-z0-9_-]{43}\.[A-Za-z0-9_-]{43}$/),
        expect.objectContaining({
          httpOnly: false,
          path: `${env.API_PREFIX}/auth`,
          maxAge: 2 * 60 * 60 * 1000,
        }),
      );

      expect(setHeader).toHaveBeenCalledWith('Cache-Control', 'no-store');
      expect(res.status).toHaveBeenCalledWith(200);

      const responseBody = json.mock.calls[0]?.[0] as
        { success: boolean; csrfToken: string } | undefined;

      expect(responseBody?.success).toBe(true);
      expect(responseBody?.csrfToken).toBeDefined();
      expect(next).not.toHaveBeenCalled();
    });

    it('should issue a token that passes CSRF verification', () => {
      const req = createRequest();
      const json = jest.fn();
      const res = {
        cookie: jest.fn(),
        setHeader: jest.fn(),
        status: jest.fn().mockReturnThis(),
        json,
      } as unknown as Response;
      const next = jest.fn<NextFunction>();

      issueCsrfToken(req, res, next);

      const responseBody = json.mock.calls[0]?.[0] as
        { csrfToken: string } | undefined;

      expect(responseBody?.csrfToken).toBeDefined();

      const token = responseBody?.csrfToken;

      expect(token).toBeDefined();

      if (token) {
        const request = createRequest({
          origin: env.CLIENT_URL,
          csrfHeader: token,
          csrfCookie: token,
        });
        const csrfNext = jest.fn<NextFunction>();

        csrfProtection(request, response, csrfNext);

        expect(csrfNext).toHaveBeenCalledWith();
      }
    });

    it('should pass unexpected errors to the error handler', () => {
      const req = createRequest();
      const next = jest.fn<NextFunction>();
      const res = {
        cookie: jest.fn(() => {
          throw new Error('Cookie operation failed.');
        }),
        setHeader: jest.fn(),
        status: jest.fn().mockReturnThis(),
        json: jest.fn(),
      } as unknown as Response;

      issueCsrfToken(req, res, next);

      expect(next).toHaveBeenCalledWith(
        expect.objectContaining({
          message: 'Cookie operation failed.',
        }),
      );
    });
  });

  describe('csrfProtection', () => {
    it('should allow a request with a valid origin, cookie, and matching header', () => {
      const token = generateCsrfToken();
      const req = createRequest({
        origin: env.CLIENT_URL,
        csrfCookie: token,
        csrfHeader: token,
      });
      const next = jest.fn<NextFunction>();

      csrfProtection(req, response, next);

      expect(next).toHaveBeenCalledWith();
    });

    it('should allow a trusted origin with a trailing path in the Referer', () => {
      const token = generateCsrfToken();
      const req = createRequest({
        referer: `${env.CLIENT_URL}/dashboard`,
        csrfCookie: token,
        csrfHeader: token,
      });
      const next = jest.fn<NextFunction>();

      csrfProtection(req, response, next);

      expect(next).toHaveBeenCalledWith();
    });

    it('should prefer Origin when both Origin and Referer are present', () => {
      const token = generateCsrfToken();
      const req = createRequest({
        origin: 'https://untrusted.example.com',
        referer: env.CLIENT_URL,
        csrfCookie: token,
        csrfHeader: token,
      });
      const next = jest.fn<NextFunction>();

      csrfProtection(req, response, next);

      expect(next).toHaveBeenCalledWith(
        expect.objectContaining({
          message: 'Request origin is not permitted.',
          statusCode: 403,
        }),
      );
    });

    it('should reject a request without Origin or Referer', () => {
      const req = createRequest();
      const next = jest.fn<NextFunction>();

      csrfProtection(req, response, next);

      expect(next).toHaveBeenCalledWith(
        expect.objectContaining({
          message: 'Request origin is not permitted.',
          statusCode: 403,
        }),
      );
    });

    it('should reject an untrusted origin', () => {
      const token = generateCsrfToken();
      const req = createRequest({
        origin: 'https://untrusted.example.com',
        csrfCookie: token,
        csrfHeader: token,
      });
      const next = jest.fn<NextFunction>();

      csrfProtection(req, response, next);

      expect(next).toHaveBeenCalledWith(
        expect.objectContaining({
          message: 'Request origin is not permitted.',
          statusCode: 403,
        }),
      );
    });

    it('should reject an invalid Referer URL', () => {
      const token = generateCsrfToken();
      const req = createRequest({
        referer: 'not-a-valid-url',
        csrfCookie: token,
        csrfHeader: token,
      });
      const next = jest.fn<NextFunction>();

      csrfProtection(req, response, next);

      expect(next).toHaveBeenCalledWith(
        expect.objectContaining({
          statusCode: 403,
        }),
      );
    });

    it('should reject a request without a CSRF cookie', () => {
      const token = generateCsrfToken();
      const req = createRequest({
        origin: env.CLIENT_URL,
        csrfHeader: token,
      });
      const next = jest.fn<NextFunction>();

      csrfProtection(req, response, next);

      expect(next).toHaveBeenCalledWith(
        expect.objectContaining({
          message: 'CSRF validation failed.',
          statusCode: 403,
        }),
      );
    });

    it('should reject a request without a CSRF header', () => {
      const token = generateCsrfToken();
      const req = createRequest({
        origin: env.CLIENT_URL,
        csrfCookie: token,
      });
      const next = jest.fn<NextFunction>();

      csrfProtection(req, response, next);

      expect(next).toHaveBeenCalledWith(
        expect.objectContaining({
          message: 'CSRF validation failed.',
          statusCode: 403,
        }),
      );
    });

    it('should reject an empty CSRF cookie', () => {
      const req = createRequest({
        origin: env.CLIENT_URL,
        csrfHeader: 'some-token',
        csrfCookie: '',
      });
      const next = jest.fn<NextFunction>();

      csrfProtection(req, response, next);

      expect(next).toHaveBeenCalledWith(
        expect.objectContaining({
          message: 'CSRF validation failed.',
          statusCode: 403,
        }),
      );
    });

    it('should reject an empty CSRF header', () => {
      const token = generateCsrfToken();
      const req = createRequest({
        origin: env.CLIENT_URL,
        csrfCookie: token,
        csrfHeader: '',
      });
      const next = jest.fn<NextFunction>();

      csrfProtection(req, response, next);

      expect(next).toHaveBeenCalledWith(
        expect.objectContaining({
          message: 'CSRF validation failed.',
          statusCode: 403,
        }),
      );
    });

    it('should reject mismatched CSRF cookie and header values', () => {
      const cookieToken = generateCsrfToken();
      const headerToken = generateCsrfToken();

      const req = createRequest({
        origin: env.CLIENT_URL,
        csrfCookie: cookieToken,
        csrfHeader: headerToken,
      });
      const next = jest.fn<NextFunction>();

      csrfProtection(req, response, next);

      expect(next).toHaveBeenCalledWith(
        expect.objectContaining({
          message: 'CSRF validation failed.',
          statusCode: 403,
        }),
      );
    });

    it('should reject a matching but invalid CSRF token', () => {
      const invalidToken = `${'a'.repeat(43)}.${'b'.repeat(43)}`;

      const req = createRequest({
        origin: env.CLIENT_URL,
        csrfCookie: invalidToken,
        csrfHeader: invalidToken,
      });
      const next = jest.fn<NextFunction>();

      csrfProtection(req, response, next);

      expect(next).toHaveBeenCalledWith(
        expect.objectContaining({
          message: 'CSRF validation failed.',
          statusCode: 403,
        }),
      );
    });
  });
});
