import rateLimit from 'express-rate-limit';
import { Request, Response } from 'express';
import { config } from '../config/env';

// Custom key generator that uses user ID when authenticated, IP otherwise
const getKey = (req: Request): string => {
  // Prefer user ID for authenticated requests for fair rate limiting
  if (req.userId) {
    return `user:${req.userId}`;
  }
  // Fall back to IP address
  const forwarded = req.headers['x-forwarded-for'];
  const ip = forwarded
    ? (Array.isArray(forwarded) ? forwarded[0] : forwarded.split(',')[0])
    : req.ip;
  return `ip:${ip || 'anonymous'}`;
};

// Custom handler for rate limit exceeded
const rateLimitHandler = (req: Request, res: Response) => {
  res.status(429).json({
    success: false,
    error: 'Too many requests. Please slow down.',
    retryAfter: res.getHeader('Retry-After'),
  });
};

// General API rate limiter - generous limits for normal usage
export const rateLimiter = rateLimit({
  windowMs: config.rateLimitWindowMs || 60000, // 1 minute default
  max: config.rateLimitMaxRequests || 100, // 100 requests per minute
  message: {
    success: false,
    error: 'Too many requests. Please try again later.',
  },
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: getKey,
  handler: rateLimitHandler,
  skip: (req) => {
    // Skip rate limiting for health check endpoints
    return req.path === '/health' || req.path === '/api/health';
  },
});

// Stricter rate limiter for LLM endpoints (expensive operations)
export const llmRateLimiter = rateLimit({
  windowMs: 60000, // 1 minute
  max: config.llmRateLimitPerMinute || 10, // 10 LLM requests per minute
  message: {
    success: false,
    error: 'LLM rate limit exceeded. Please wait before making more requests.',
    suggestion: 'Consider batching your requests or waiting a moment.',
  },
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: getKey,
  handler: (req, res) => {
    res.status(429).json({
      success: false,
      error: 'LLM rate limit exceeded. Please wait before making more requests.',
      retryAfter: res.getHeader('Retry-After'),
      suggestion: 'LLM requests are expensive. Try again in a minute.',
    });
  },
});

// Very strict limiter for expensive generation operations (Anki, Micro-CRN, E1P)
export const expensiveOperationLimiter = rateLimit({
  windowMs: 300000, // 5 minutes
  max: 10, // 10 expensive operations per 5 minutes
  message: {
    success: false,
    error: 'Rate limit for generation operations exceeded. Please wait.',
  },
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: getKey,
  handler: (req, res) => {
    res.status(429).json({
      success: false,
      error: 'Rate limit for generation operations exceeded.',
      retryAfter: res.getHeader('Retry-After'),
      suggestion: 'These operations are resource-intensive. Please wait before generating more content.',
    });
  },
});

// Auth endpoint rate limiter (prevent brute force)
export const authRateLimiter = rateLimit({
  windowMs: 900000, // 15 minutes
  max: 5, // 5 auth attempts per 15 minutes
  message: {
    success: false,
    error: 'Too many authentication attempts. Please try again later.',
  },
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => {
    // Always use IP for auth endpoints to prevent account enumeration
    const forwarded = req.headers['x-forwarded-for'];
    const ip = forwarded
      ? (Array.isArray(forwarded) ? forwarded[0] : forwarded.split(',')[0])
      : req.ip;
    return `auth:${ip || 'anonymous'}`;
  },
  skipSuccessfulRequests: true, // Don't count successful auth
});

// Burst limiter for very short time windows (anti-spam)
export const burstLimiter = rateLimit({
  windowMs: 1000, // 1 second
  max: 10, // 10 requests per second maximum
  message: {
    success: false,
    error: 'Too many requests in a short time. Please slow down.',
  },
  standardHeaders: false,
  legacyHeaders: false,
  keyGenerator: getKey,
});

// Create a combined middleware that applies multiple limiters
export function createRateLimitMiddleware(type: 'general' | 'llm' | 'expensive' | 'auth') {
  switch (type) {
    case 'llm':
      return llmRateLimiter;
    case 'expensive':
      return expensiveOperationLimiter;
    case 'auth':
      return authRateLimiter;
    default:
      return rateLimiter;
  }
}

export default rateLimiter;
