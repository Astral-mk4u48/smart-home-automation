import { Redis } from '@upstash/redis';
import { getEnv, isRedisConfigured } from './env';

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAtMs: number;
}

interface MemoryBucket {
  count: number;
  resetAtMs: number;
}

const memoryBuckets = new Map<string, MemoryBucket>();
let redisClient: Redis | null = null;

function getRedis(): Redis | null {
  if (!isRedisConfigured()) {
    return null;
  }
  if (!redisClient) {
    const env = getEnv();
    redisClient = new Redis({
      url: env.UPSTASH_REDIS_REST_URL!,
      token: env.UPSTASH_REDIS_REST_TOKEN!,
    });
  }
  return redisClient;
}

export async function checkRateLimit(
  identifier: string,
  options?: { maxRequests?: number; windowMs?: number; nowMs?: number },
): Promise<RateLimitResult> {
  const limit = options?.maxRequests ?? getEnv().RATE_LIMIT_MAX_RPM;
  const windowMs = options?.windowMs ?? 60_000;
  const nowMs = options?.nowMs ?? Date.now();
  const windowKey = Math.floor(nowMs / windowMs);
  const resetAtMs = (windowKey + 1) * windowMs;

  const redis = getRedis();
  if (redis) {
    const key = `sha:rl:${identifier}:${windowKey}`;
    const count = await redis.incr(key);
    if (count === 1) {
      await redis.pexpire(key, windowMs);
    }
    return {
      allowed: count <= limit,
      limit,
      remaining: Math.max(0, limit - count),
      resetAtMs,
    };
  }

  // Prune expired buckets opportunistically to keep memory bounded in long-lived dev servers.
  if (memoryBuckets.size > 500) {
    for (const [k, bucket] of memoryBuckets.entries()) {
      if (bucket.resetAtMs <= nowMs) {
        memoryBuckets.delete(k);
      }
    }
  }

  const key = `${identifier}:${windowKey}`;
  const existing = memoryBuckets.get(key);
  const count = existing && existing.resetAtMs > nowMs ? existing.count + 1 : 1;
  memoryBuckets.set(key, { count, resetAtMs });

  return {
    allowed: count <= limit,
    limit,
    remaining: Math.max(0, limit - count),
    resetAtMs,
  };
}

export function resetMemoryRateLimiter(): void {
  memoryBuckets.clear();
}
