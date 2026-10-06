import type { RequestHandler } from 'express';

/** IP protection supplements persistent per-email reset and per-challenge OTP limits.
 * Configure a trusted reverse proxy explicitly before relying on forwarded client IPs.
 */
export function authRateLimit(max: number, windowMs = 600000): RequestHandler {
  const buckets = new Map<string, { count: number; until: number }>();
  return (req, res, next) => {
    const now = Date.now();
    const key = req.ip ?? 'unknown';
    let bucket = buckets.get(key);
    if (!bucket || bucket.until <= now) {
      if (buckets.size >= 10000) {
        for (const [id, value] of buckets) if (value.until <= now) buckets.delete(id);
        if (buckets.size >= 10000)
          return res
            .status(429)
            .json({ code: 'AUTH_RATE_LIMIT', message: 'Please try again later.' });
      }
      bucket = { count: 0, until: now + windowMs };
      buckets.set(key, bucket);
    }
    if (++bucket.count > max) {
      res.setHeader('Retry-After', Math.ceil((bucket.until - now) / 1000));
      return res
        .status(429)
        .json({ code: 'AUTH_RATE_LIMIT', message: 'Too many requests. Please try again later.' });
    }
    next();
  };
}
