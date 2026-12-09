import type { RequestHandler } from 'express';

import { env } from '../config/env.js';
import { AppError } from '../utils/appError.util.js';
import { generateCsrfToken, verifyCsrfToken } from '../utils/csrf.util.js';

export const CSRF_COOKIE_NAME = 'paysplit_csrf';
export const CSRF_HEADER_NAME = 'x-csrf-token';

const CSRF_COOKIE_PATH = `${env.API_PREFIX}/auth`;

const csrfCookieOptions = {
  httpOnly: false,
  secure: env.NODE_ENV === 'production',
  sameSite:
    env.NODE_ENV === 'production' ? ('none' as const) : ('lax' as const),
  path: CSRF_COOKIE_PATH,
  maxAge: 2 * 60 * 60 * 1000,
};

const isTrustedOrigin = (origin: string): boolean => {
  try {
    return new URL(origin).origin === new URL(env.CLIENT_URL).origin;
  } catch {
    return false;
  }
};

/**
 * Issues a signed CSRF token.
 *
 * Mount this on a GET endpoint before the frontend performs
 * cookie-authenticated state-changing operations.
 */
export const issueCsrfToken: RequestHandler = (_req, res, next): void => {
  try {
    const csrfToken = generateCsrfToken();

    res.cookie(CSRF_COOKIE_NAME, csrfToken, csrfCookieOptions);

    res.setHeader('Cache-Control', 'no-store');

    res.status(200).json({
      success: true,
      csrfToken,
    });
  } catch (error: unknown) {
    next(error);
  }
};

/**
 * Protects endpoints that authenticate using cookies.
 *
 * Requires:
 * - A trusted Origin or Referer.
 * - A valid signed CSRF cookie.
 * - An identical CSRF token in the request header.
 */
const csrfProtection: RequestHandler = (req, _res, next): void => {
  const origin = req.get('origin');
  const referer = req.get('referer');

  let requestOrigin: string | undefined;

  if (origin) {
    requestOrigin = origin;
  } else if (referer) {
    try {
      requestOrigin = new URL(referer).origin;
    } catch {
      requestOrigin = undefined;
    }
  }

  if (!requestOrigin || !isTrustedOrigin(requestOrigin)) {
    return next(new AppError('Request origin is not permitted.', 403));
  }

  const csrfCookie: unknown = req.cookies?.[CSRF_COOKIE_NAME];
  const csrfHeader = req.get(CSRF_HEADER_NAME);

  if (
    typeof csrfCookie !== 'string' ||
    typeof csrfHeader !== 'string' ||
    csrfCookie.length === 0 ||
    csrfHeader.length === 0
  ) {
    return next(new AppError('CSRF validation failed.', 403));
  }

  if (csrfCookie !== csrfHeader) {
    return next(new AppError('CSRF validation failed.', 403));
  }

  if (!verifyCsrfToken(csrfCookie)) {
    return next(new AppError('CSRF validation failed.', 403));
  }

  next();
};

export default csrfProtection;
