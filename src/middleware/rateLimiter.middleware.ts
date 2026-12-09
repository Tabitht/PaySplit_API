import { rateLimit } from 'express-rate-limit';

type RateLimitOptions = Parameters<typeof rateLimit>[0];

export const createRateLimiter = (options: Partial<RateLimitOptions> = {}) => {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 100,
    standardHeaders: 'draft-8',
    legacyHeaders: false,

    message: {
      success: false,
      message: 'Too many requests. Please try again later.',
    },

    ...options,
  });
};

// General API protection
export const globalApiRateLimiter = createRateLimiter({
  limit: 100,
});

// Authentication endpoints
export const authenticationRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  limit: 10,
});

// Email verification and password recovery
export const emailActionRateLimiter = createRateLimiter({
  windowMs: 60 * 60 * 1000,
  limit: 5,
});

// Identity verification requests
export const kycRateLimiter = createRateLimiter({
  windowMs: 60 * 60 * 1000,
  limit: 5,
});

// Sensitive financial operations
export const financialOperationRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  limit: 20,
});
