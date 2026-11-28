// Fixed-window in-memory rate limiter. Good enough for a single app container;
// swap for a Postgres/Redis store if the app ever runs as several instances.

type Bucket = { count: number; resetAt: number };

export class RateLimiter {
  private buckets = new Map<string, Bucket>();

  constructor(
    private readonly limit: number,
    private readonly windowMs: number,
  ) {}

  /** Records a hit and returns whether it is allowed. */
  hit(key: string, now = Date.now()): { allowed: boolean; retryAfterMs: number } {
    let b = this.buckets.get(key);
    if (!b || b.resetAt <= now) {
      b = { count: 0, resetAt: now + this.windowMs };
      this.buckets.set(key, b);
    }
    b.count++;
    if (this.buckets.size > 10_000) this.prune(now);
    return { allowed: b.count <= this.limit, retryAfterMs: b.count <= this.limit ? 0 : b.resetAt - now };
  }

  reset(key: string) {
    this.buckets.delete(key);
  }

  private prune(now: number) {
    for (const [k, b] of this.buckets) if (b.resetAt <= now) this.buckets.delete(k);
  }
}

// Shared limiters (module singletons survive between requests in one server process).
const g = globalThis as unknown as { __limiters?: Record<string, RateLimiter> };
g.__limiters ??= {
  login: new RateLimiter(10, 15 * 60_000), // per email+IP
  register: new RateLimiter(5, 60 * 60_000), // per IP
  magicLink: new RateLimiter(5, 60 * 60_000), // per email+IP
};
export const limiters = g.__limiters;
