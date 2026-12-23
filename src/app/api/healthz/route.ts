import { NextResponse } from 'next/server';
import { getRequestContext } from '@/lib/http';
import { checkStoreHealth } from '@/lib/store';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const ctx = getRequestContext(request, 'GET /api/healthz');
  const health = await checkStoreHealth();

  const body = {
    status: health.healthy ? 'ok' : 'degraded',
    store: health.store,
    latencyMs: health.latencyMs,
    uptimeSec: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
    ...(health.error ? { error: health.error } : {}),
  };

  if (!health.healthy) {
    ctx.log.error({ health }, 'health check failed');
    return NextResponse.json(body, {
      status: 503,
      headers: { 'X-Request-Id': ctx.requestId, 'Cache-Control': 'no-store' },
    });
  }

  return NextResponse.json(body, {
    status: 200,
    headers: { 'X-Request-Id': ctx.requestId, 'Cache-Control': 'no-store' },
  });
}
