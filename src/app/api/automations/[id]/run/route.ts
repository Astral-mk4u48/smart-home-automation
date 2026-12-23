import { executeRuleAction } from '@/lib/automation-engine';
import { buildDashboardPayload, getRequestContext, guardRateLimit, jsonError, jsonOk } from '@/lib/http';
import { readHomeState, writeHomeState } from '@/lib/store';

export const dynamic = 'force-dynamic';

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const ctx = getRequestContext(request, `POST /api/automations/${id}/run`);
  const limited = await guardRateLimit(ctx);
  if (limited) return limited;

  const state = await readHomeState();
  const rule = state.rules.find((r) => r.id === id);
  if (!rule) {
    return jsonError('Automation rule not found', 404, ctx);
  }

  const now = new Date().toISOString();
  const execution = executeRuleAction(state, rule, now);
  rule.fireCount += 1;
  rule.lastFiredAt = now;

  state.events = [
    {
      id: `evt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: now,
      source: 'automation' as const,
      message: `Manual run · ${rule.name}: ${execution.summary}`,
      deltaWatts: execution.deltaWatts,
    },
    ...state.events,
  ].slice(0, 40);

  await writeHomeState(state);
  ctx.log.info({ ruleId: id, deltaWatts: execution.deltaWatts }, 'executed automation rule');

  return jsonOk(
    {
      execution,
      dashboard: buildDashboardPayload(state),
    },
    ctx,
  );
}
