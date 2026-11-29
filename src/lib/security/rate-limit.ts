interface RateBucket {
  timestamps: number[];
  expiresAt: number;
}

const buckets = new Map<string, RateBucket>();

/**
 * Default maximum number of distinct keys retained in the in-memory rate-limit store.
 */
export const DEFAULT_MAX_BUCKETS = 50_000;

let newKeyInsertionsSinceSweep = 0;

export interface RateLimitDecision {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

/**
 * Evicts all expired buckets whose own rate-limit window has elapsed (`expiresAt <= nowMs`).
 * Handles heterogeneous window durations accurately per bucket.
 */
export function evictExpiredBuckets(nowMs: number = Date.now()): number {
  let evicted = 0;
  for (const [key, bucket] of buckets) {
    if (bucket.expiresAt <= nowMs) {
      buckets.delete(key);
      evicted += 1;
    }
  }
  return evicted;
}

/**
 * Sliding-window in-memory IP rate limiter for API route protection.
 *
 * - Each bucket tracks its own `expiresAt` so routes with different `windowMs`
 *   durations expire accurately.
 * - Expired buckets are swept periodically and whenever `maxBuckets` is reached.
 * - Active (unexpired) buckets are NEVER evicted to make room for new keys, so
 *   high-cardinality floods cannot reset an attacker's active rate limit; when
 *   saturated with unexpired keys, new unseen keys are denied fail-closed until
 *   existing buckets expire.
 *
 * @param key - Caller identifier (e.g., IP + route group).
 * @param maxRequests - Maximum requests allowed inside the window.
 * @param windowMs - Window size in milliseconds.
 * @param nowMs - Optional clock override for deterministic unit testing.
 * @param maxBuckets - Optional capacity override for testing bounded memory.
 */
export function checkRateLimit(
  key: string,
  maxRequests: number,
  windowMs: number,
  nowMs: number = Date.now(),
  maxBuckets: number = DEFAULT_MAX_BUCKETS,
): RateLimitDecision {
  const cutoff = nowMs - windowMs;
  const existing = buckets.get(key);

  if (!existing) {
    newKeyInsertionsSinceSweep += 1;
    if (newKeyInsertionsSinceSweep >= 256 || buckets.size >= maxBuckets) {
      evictExpiredBuckets(nowMs);
      newKeyInsertionsSinceSweep = 0;
    }

    // If still at capacity with active unexpired buckets, fail closed for unseen keys
    // rather than evicting active buckets (which would let attackers reset limits).
    if (buckets.size >= maxBuckets) {
      return {
        allowed: false,
        remaining: 0,
        retryAfterSeconds: Math.max(1, Math.ceil(windowMs / 1000)),
      };
    }
  }

  const bucket: RateBucket = existing ?? { timestamps: [], expiresAt: nowMs + windowMs };
  bucket.timestamps = bucket.timestamps.filter((ts) => ts > cutoff);

  if (bucket.timestamps.length >= maxRequests) {
    const oldest = bucket.timestamps[0] ?? nowMs;
    const retryAfterSeconds = Math.max(1, Math.ceil((oldest + windowMs - nowMs) / 1000));
    bucket.expiresAt = Math.max(bucket.expiresAt, oldest + windowMs);
    buckets.set(key, bucket);
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds,
    };
  }

  bucket.timestamps.push(nowMs);
  bucket.expiresAt = Math.max(bucket.expiresAt, nowMs + windowMs);
  buckets.set(key, bucket);

  return {
    allowed: true,
    remaining: Math.max(0, maxRequests - bucket.timestamps.length),
    retryAfterSeconds: 0,
  };
}

/**
 * Resets all rate-limit buckets (used in automated test suites).
 */
export function resetRateLimits(): void {
  buckets.clear();
  newKeyInsertionsSinceSweep = 0;
}

/**
 * Returns the current number of tracked keys (for observability/testing).
 */
export function getRateLimitBucketCount(): number {
  return buckets.size;
}
