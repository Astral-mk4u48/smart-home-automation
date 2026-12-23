import { applySaveState } from '@/lib/automation-engine';
import { buildDashboardPayload, getRequestContext, guardRateLimit, jsonError, jsonOk } from '@/lib/http';
import { readHomeState, writeHomeState } from '@/lib/store';

export const dynamic = 'force-dynamic';

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const ctx = getRequestContext(request, `POST /api/states/${id}/apply`);
  const limited = await guardRateLimit(ctx);
  if (limited) return limited;

  const state = await readHomeState();
  const applied = applySaveState(state, id);
  if (!applied) {
    return jsonError('Save state not found', 404, ctx);
  }

  await writeHomeState(state);
  ctx.log.info(
    { stateId: id, deltaWatts: applied.deltaWatts },
    'applied home save state',
  );

  return jsonOk(
    {
      applied: applied.saveState,
      deltaWatts: applied.deltaWatts,
      dashboard: buildDashboardPayload(state),
    },
    ctx,
  );
}
