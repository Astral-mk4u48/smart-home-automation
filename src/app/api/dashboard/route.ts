import { buildDashboardPayload, getRequestContext, guardRateLimit, jsonError, jsonOk } from '@/lib/http';
import { energyQuerySchema } from '@/lib/schemas';
import { readHomeState } from '@/lib/store';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const ctx = getRequestContext(request, 'GET /api/dashboard');
  const limited = await guardRateLimit(ctx);
  if (limited) return limited;

  const url = new URL(request.url);
  const parsed = energyQuerySchema.safeParse({
    range: url.searchParams.get('range') || '24h',
  });

  if (!parsed.success) {
    return jsonError('Invalid range parameter', 400, ctx, parsed.error.flatten());
  }

  const state = await readHomeState();
  ctx.log.info({ devices: state.devices.length, range: parsed.data.range }, 'loaded dashboard');
  return jsonOk(buildDashboardPayload(state, parsed.data.range), ctx);
}
