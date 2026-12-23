import { buildDashboardPayload, getRequestContext, guardRateLimit, jsonError, jsonOk } from '@/lib/http';
import { automationPatchSchema } from '@/lib/schemas';
import { readHomeState, writeHomeState } from '@/lib/store';

export const dynamic = 'force-dynamic';

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const ctx = getRequestContext(request, `PATCH /api/automations/${id}`);
  const limited = await guardRateLimit(ctx);
  if (limited) return limited;

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return jsonError('Malformed JSON body', 400, ctx);
  }

  const parsed = automationPatchSchema.safeParse(raw);
  if (!parsed.success) {
    return jsonError('Invalid rule update payload', 400, ctx, parsed.error.flatten());
  }

  const state = await readHomeState();
  const index = state.rules.findIndex((r) => r.id === id);
  if (index === -1) {
    return jsonError('Automation rule not found', 404, ctx);
  }

  const updated = {
    ...state.rules[index]!,
    ...parsed.data,
  };
  state.rules[index] = updated;
  await writeHomeState(state);
  ctx.log.info({ ruleId: id, enabled: updated.enabled }, 'updated automation rule');

  return jsonOk({ rule: updated, dashboard: buildDashboardPayload(state) }, ctx);
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const ctx = getRequestContext(request, `DELETE /api/automations/${id}`);
  const limited = await guardRateLimit(ctx);
  if (limited) return limited;

  const state = await readHomeState();
  if (!state.rules.some((r) => r.id === id)) {
    return jsonError('Automation rule not found', 404, ctx);
  }

  state.rules = state.rules.filter((r) => r.id !== id);
  await writeHomeState(state);
  ctx.log.info({ ruleId: id }, 'deleted automation rule');

  return jsonOk({ dashboard: buildDashboardPayload(state) }, ctx);
}
