import { buildDashboardPayload, getRequestContext, guardRateLimit, jsonOk } from '@/lib/http';
import { resetHomeState } from '@/lib/store';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const ctx = getRequestContext(request, 'POST /api/reset');
  const limited = await guardRateLimit(ctx);
  if (limited) return limited;

  const fresh = await resetHomeState();
  ctx.log.info({ devices: fresh.devices.length }, 'reset home deck state to defaults');

  return jsonOk({ dashboard: buildDashboardPayload(fresh) }, ctx);
}
