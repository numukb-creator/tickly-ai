/**
 * @fileoverview In-memory rate limiter. Limits users to 10 requests per minute.
 * Uses a sliding window approach with automatic cleanup of expired entries.
 */

/** Maximum requests allowed per window */
const MAX_REQUESTS = 10;

/** Window duration in milliseconds (1 minute) */
const WINDOW_MS = 60 * 1000;

/** Cleanup interval — remove stale entries every 5 minutes */
const CLEANUP_INTERVAL_MS = 5 * 60 * 1000;

/** Map of user ID to their request timestamps */
const requestLog = new Map<string, number[]>();

/**
 * Periodically clean up expired entries to prevent memory leaks.
 */
setInterval(() => {
  const now = Date.now();
  for (const [userId, timestamps] of requestLog.entries()) {
    const valid = timestamps.filter((t) => now - t < WINDOW_MS);
    if (valid.length === 0) {
      requestLog.delete(userId);
    } else {
      requestLog.set(userId, valid);
    }
  }
}, CLEANUP_INTERVAL_MS);

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetInMs: number;
}

/**
 * Checks if a request from the given user should be rate-limited.
 * If allowed, records the request timestamp.
 *
 * @param userId - The user's Firebase UID
 * @returns Whether the request is allowed and remaining quota info
 */
export function checkRateLimit(userId: string): RateLimitResult {
  const now = Date.now();
  const timestamps = requestLog.get(userId) ?? [];

  // Filter to only timestamps within the current window
  const recentTimestamps = timestamps.filter((t) => now - t < WINDOW_MS);

  if (recentTimestamps.length >= MAX_REQUESTS) {
    const oldestInWindow = recentTimestamps[0];
    const resetInMs = WINDOW_MS - (now - oldestInWindow);

    return {
      allowed: false,
      remaining: 0,
      resetInMs,
    };
  }

  // Record this request
  recentTimestamps.push(now);
  requestLog.set(userId, recentTimestamps);

  return {
    allowed: true,
    remaining: MAX_REQUESTS - recentTimestamps.length,
    resetInMs: recentTimestamps.length > 0 ? WINDOW_MS - (now - recentTimestamps[0]) : WINDOW_MS,
  };
}
