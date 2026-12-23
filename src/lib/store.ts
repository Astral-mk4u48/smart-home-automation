import { Redis } from '@upstash/redis';
import { getEnv, isRedisConfigured } from './env';
import { logger } from './logger';
import { createInitialHomeState } from './seed';
import type { HomeState } from './types';

const STATE_KEY = 'smart-home:state:v1';

// Persist in-memory state across Next.js HMR reloads in local development.
const globalStore = globalThis as typeof globalThis & {
  __smartHomeState?: HomeState;
  __smartHomeRedis?: Redis;
};

function getRedisClient(): Redis | null {
  if (!isRedisConfigured()) {
    return null;
  }
  if (!globalStore.__smartHomeRedis) {
    const env = getEnv();
    globalStore.__smartHomeRedis = new Redis({
      url: env.UPSTASH_REDIS_REST_URL!,
      token: env.UPSTASH_REDIS_REST_TOKEN!,
    });
  }
  return globalStore.__smartHomeRedis;
}

export function getStoreMode(): 'redis' | 'memory' {
  return isRedisConfigured() ? 'redis' : 'memory';
}

export async function readHomeState(): Promise<HomeState> {
  const redis = getRedisClient();
  if (redis) {
    try {
      const stored = await redis.get<HomeState>(STATE_KEY);
      if (stored && Array.isArray(stored.devices)) {
        return stored;
      }
      const seeded = createInitialHomeState();
      await redis.set(STATE_KEY, seeded);
      return seeded;
    } catch (err) {
      logger.error({ err }, 'failed reading state from Upstash Redis, falling back to memory');
    }
  }

  if (!globalStore.__smartHomeState) {
    globalStore.__smartHomeState = createInitialHomeState();
  }
  return structuredClone(globalStore.__smartHomeState);
}

export async function writeHomeState(nextState: HomeState): Promise<HomeState> {
  nextState.updatedAt = new Date().toISOString();
  const redis = getRedisClient();

  if (redis) {
    try {
      await redis.set(STATE_KEY, nextState);
      return nextState;
    } catch (err) {
      logger.error({ err }, 'failed persisting state to Upstash Redis, mirroring to memory');
    }
  }

  globalStore.__smartHomeState = structuredClone(nextState);
  return nextState;
}

export async function resetHomeState(): Promise<HomeState> {
  const fresh = createInitialHomeState();
  return writeHomeState(fresh);
}

export async function checkStoreHealth(): Promise<{
  healthy: boolean;
  store: 'redis' | 'memory';
  latencyMs: number;
  error?: string;
}> {
  const start = performance.now();
  const redis = getRedisClient();

  if (!redis) {
    return {
      healthy: true,
      store: 'memory',
      latencyMs: Math.round((performance.now() - start) * 100) / 100,
    };
  }

  try {
    const pong = await redis.ping();
    return {
      healthy: pong === 'PONG',
      store: 'redis',
      latencyMs: Math.round((performance.now() - start) * 100) / 100,
    };
  } catch (err) {
    return {
      healthy: false,
      store: 'redis',
      latencyMs: Math.round((performance.now() - start) * 100) / 100,
      error: err instanceof Error ? err.message : 'Redis ping failed',
    };
  }
}
