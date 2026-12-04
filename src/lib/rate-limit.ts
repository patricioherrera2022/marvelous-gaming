interface Bucket {
  count: number;
  resetAt: number;
}

const WINDOW_MS = 15 * 60 * 1000; // 15 minutos
const MAX_ATTEMPTS_PER_ACCOUNT = 5;
const MAX_ATTEMPTS_PER_IP = 20;

const buckets = new Map<string, Bucket>();

function pruneExpired(now: number) {
  if (buckets.size < 200) return;
  for (const [key, bucket] of buckets.entries()) {
    if (bucket.resetAt <= now) buckets.delete(key);
  }
}

function getLimitForKey(key: string): number {
  return key.startsWith("login-ip:")
    ? MAX_ATTEMPTS_PER_IP
    : MAX_ATTEMPTS_PER_ACCOUNT;
}

export function checkLoginRateLimit(keys: string[]): {
  allowed: boolean;
  retryAfterSec: number;
} {
  const now = Date.now();
  pruneExpired(now);

  let maxRetrySec = 0;
  for (const key of keys) {
    const entry = buckets.get(key);
    if (!entry) continue;
    if (entry.resetAt <= now) {
      buckets.delete(key);
      continue;
    }
    if (entry.count >= getLimitForKey(key)) {
      const retrySec = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
      if (retrySec > maxRetrySec) maxRetrySec = retrySec;
    }
  }

  return {
    allowed: maxRetrySec === 0,
    retryAfterSec: maxRetrySec,
  };
}

export function recordLoginFailure(keys: string[]): void {
  const now = Date.now();
  for (const key of keys) {
    const entry = buckets.get(key);
    if (!entry || entry.resetAt <= now) {
      buckets.set(key, { count: 1, resetAt: now + WINDOW_MS });
    } else {
      entry.count += 1;
    }
  }
}

export function clearLoginFailures(keys: string[]): void {
  for (const key of keys) {
    buckets.delete(key);
  }
}
