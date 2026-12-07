import rateLimit from 'express-rate-limit';
import type { Request } from 'express';

function keyGenerator(req: Request): string {
  if (req.authUser?.uid) {
    return `uid:${req.authUser.uid}`;
  }
  return req.ip || 'unknown';
}

export const apiRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 240,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests. Please slow down and try again shortly.' },
});

export const chatRateLimiter = rateLimit({
  windowMs: 5 * 60 * 1000,
  max: 45,
  keyGenerator,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'AI generation rate limit reached. Please wait a moment before sending another prompt.' },
});

export const uploadRateLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 30,
  keyGenerator,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'File upload limit reached. Please wait a few minutes before uploading more files.' },
});
