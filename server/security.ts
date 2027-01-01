import type { NextFunction, Request, Response } from 'express';

/**
 * Security headers for a local-first deployment.
 *
 * The policy is strict same-origin: the interface and its font are served by
 * the application itself, so nothing is loaded from the internet and the app
 * keeps working with no network connection. Inline styles are allowed because
 * the React components set style attributes; scripts are not, which is the
 * part that matters.
 */
export function securityHeaders(_req: Request, res: Response, next: NextFunction) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader(
    'Content-Security-Policy',
    [
      "default-src 'self'",
      "script-src 'self'",
      "style-src 'self' 'unsafe-inline'",
      "font-src 'self'",
      "img-src 'self' data:",
      "connect-src 'self'",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      "frame-ancestors 'none'",
    ].join('; '),
  );
  next();
}

interface Bucket {
  count: number;
  resetAt: number;
}

export interface RateLimitOptions {
  windowMs: number;
  max: number;
  message?: string;
  key?: (req: Request) => string;
}

/**
 * Small in-memory fixed-window rate limiter, used on the authentication
 * endpoints. It is per-process, which is exactly right for a single school
 * server, and it keys by IP plus, when present, the submitted email so that one
 * shared school connection cannot lock every account at once.
 */
export function rateLimit(options: RateLimitOptions) {
  const buckets = new Map<string, Bucket>();
  const windowMs = options.windowMs;
  const max = options.max;

  return (req: Request, res: Response, next: NextFunction) => {
    const key = options.key ? options.key(req) : (req.ip ?? 'unknown');
    const now = Date.now();
    const bucket = buckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      buckets.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }
    bucket.count += 1;
    if (bucket.count > max) {
      const retryAfter = Math.ceil((bucket.resetAt - now) / 1000);
      res.setHeader('Retry-After', String(retryAfter));
      return res.status(429).json({ error: options.message ?? 'Too many attempts. Please wait and try again.' });
    }
    next();
  };
}

/** Clears one limiter key, called after a successful sign-in. */
export function makeRateLimiterKey(prefix: string, req: Request): string {
  const email = typeof req.body?.email === 'string' ? req.body.email.toLowerCase() : '';
  return `${prefix}:${req.ip ?? 'unknown'}:${email}`;
}
