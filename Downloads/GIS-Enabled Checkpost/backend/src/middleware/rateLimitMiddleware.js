import { rateLimit } from 'express-rate-limit';
import { env } from '../config/environment.js';

const createLimiterHandler = (message) => (_req, res) => {
  return res.status(429).json({
    success: false,
    message,
    errors: [{ field: 'rateLimit', message }],
  });
};

export const authRateLimiter = rateLimit({
  windowMs: env.authRateLimitWindowMs,
  max: env.isTest ? 1000 : env.authRateLimitMaxRequests,
  // Count only failed/non-2xx authentication attempts so valid logins do not consume the lockout budget
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  handler: createLimiterHandler(
    'Too many authentication attempts. Please try again later.'
  ),
});

export const apiRateLimiter = rateLimit({
  windowMs: env.apiRateLimitWindowMs,
  max: env.isTest ? 5000 : env.apiRateLimitMaxRequests,
  standardHeaders: true,
  legacyHeaders: false,
  handler: createLimiterHandler(
    'Too many requests. Please slow down and try again shortly.'
  ),
});
