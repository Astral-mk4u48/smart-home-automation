import { buildDashboardPayload, getRequestContext, guardRateLimit, jsonError, jsonOk } from '@/lib/http';
import { buildEnergySummary } from '@/lib/power';
import { energyQuerySchema, tariffPatchSchema } from '@/lib/schemas';
import { readHomeState, writeHomeState } from '@/lib/store';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const ctx = getRequestContext(request, 'GET /api/energy');
  const limited = await guardRateLimit(ctx);
  if (limited) return limited;

  const url = new URL(request.url);
  const parsed = energyQuerySchema.safeParse({
    range: url.searchParams.get('range') || '24h',
  });
  if (!parsed.success) {
    return jsonError('Invalid energy range', 400, ctx, parsed.error.flatten());
  }

  const state = await readHomeState();
  const energy = buildEnergySummary(state.devices, parsed.data.range, state.energyRateUsd);
  return jsonOk({ energy }, ctx);
}

export async function PATCH(request: Request) {
  const ctx = getRequestContext(request, 'PATCH /api/energy');
  const limited = await guardRateLimit(ctx);
  if (limited) return limited;

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return jsonError('Malformed JSON body', 400, ctx);
  }

  const parsed = tariffPatchSchema.safeParse(raw);
  if (!parsed.success) {
    return jsonError('Invalid tariff rate', 400, ctx, parsed.error.flatten());
  }

  const state = await readHomeState();
  state.energyRateUsd = parsed.data.energyRateUsd;
  await writeHomeState(state);
  ctx.log.info({ energyRateUsd: state.energyRateUsd }, 'updated energy tariff');

  return jsonOk({ dashboard: buildDashboardPayload(state) }, ctx);
}
