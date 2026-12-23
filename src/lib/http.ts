import { NextResponse } from 'next/server';
import { createRequestLogger } from './logger';
import { buildEnergySummary, ROOMS } from './power';
import { checkRateLimit } from './rate-limit';
import { getStoreMode } from './store';
import type { DashboardPayload, EnergyRange, HomeState } from './types';

export interface RequestContext {
  requestId: string;
  ip: string;
  log: ReturnType<typeof createRequestLogger>;
}

export function getRequestContext(request: Request, route: string): RequestContext {
  const requestId = request.headers.get('x-request-id') || crypto.randomUUID();
  const forwarded = request.headers.get('x-forwarded-for');
  const ip = forwarded?.split(',')[0]?.trim() || '127.0.0.1';
  const log = createRequestLogger(requestId, route);
  return { requestId, ip, log };
}

export async function guardRateLimit(ctx: RequestContext): Promise<NextResponse | null> {
  const result = await checkRateLimit(ctx.ip);
  if (!result.allowed) {
    ctx.log.warn({ ip: ctx.ip, limit: result.limit }, 'rate limit exceeded');
    return NextResponse.json(
      {
        error: 'Rate limit exceeded',
        requestId: ctx.requestId,
      },
      {
        status: 429,
        headers: {
          'X-Request-Id': ctx.requestId,
          'X-RateLimit-Limit': String(result.limit),
          'X-RateLimit-Remaining': '0',
          'X-RateLimit-Reset': String(Math.ceil(result.resetAtMs / 1000)),
        },
      },
    );
  }
  return null;
}

export function jsonOk<T>(data: T, ctx: RequestContext, status = 200): NextResponse {
  return NextResponse.json(data, {
    status,
    headers: {
      'X-Request-Id': ctx.requestId,
      'Cache-Control': 'no-store',
    },
  });
}

export function jsonError(
  message: string,
  status: number,
  ctx: RequestContext,
  details?: unknown,
): NextResponse {
  return NextResponse.json(
    {
      error: message,
      requestId: ctx.requestId,
      ...(details !== undefined ? { details } : {}),
    },
    {
      status,
      headers: {
        'X-Request-Id': ctx.requestId,
      },
    },
  );
}

export function buildDashboardPayload(
  state: HomeState,
  range: EnergyRange = '24h',
): DashboardPayload {
  return {
    rooms: ROOMS,
    devices: state.devices,
    rules: state.rules,
    saveStates: state.saveStates,
    events: state.events,
    energy: buildEnergySummary(state.devices, range, state.energyRateUsd),
    storeMode: getStoreMode(),
    updatedAt: state.updatedAt,
  };
}
