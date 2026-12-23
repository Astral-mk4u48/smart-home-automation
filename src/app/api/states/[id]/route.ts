import { buildDashboardPayload, getRequestContext, guardRateLimit, jsonError, jsonOk } from '@/lib/http';
import { readHomeState, writeHomeState } from '@/lib/store';

export const dynamic = 'force-dynamic';

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const ctx = getRequestContext(request, `DELETE /api/states/${id}`);
  const limited = await guardRateLimit(ctx);
  if (limited) return limited;

  const state = await readHomeState();
  if (!state.saveStates.some((s) => s.id === id)) {
    return jsonError('Save state not found', 404, ctx);
  }

  state.saveStates = state.saveStates.filter((s) => s.id !== id);
  await writeHomeState(state);
  ctx.log.info({ stateId: id }, 'deleted save state');

  return jsonOk({ dashboard: buildDashboardPayload(state) }, ctx);
}
