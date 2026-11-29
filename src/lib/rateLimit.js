import { DomainError } from '../domain/errors.js';

export function createRateLimiter({ maxAttempts = 20, windowMs = 60_000 } = {}) {
  const hits = new Map();

  return {
    check(key) {
      const now = Date.now();
      const record = hits.get(key);
      if (!record || now - record.start >= windowMs) {
        hits.set(key, { start: now, count: 1 });
        return;
      }
      record.count += 1;
      if (record.count > maxAttempts) {
        throw new DomainError('RATE_LIMITED', 'Too many attempts. Please wait a minute and try again.');
      }
    },
    reset() {
      hits.clear();
    },
  };
}
