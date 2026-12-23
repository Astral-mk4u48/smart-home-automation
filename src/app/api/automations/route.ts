import { buildDashboardPayload, getRequestContext, guardRateLimit, jsonError, jsonOk } from '@/lib/http';
import { automationCreateSchema } from '@/lib/schemas';
import { readHomeState, writeHomeState } from '@/lib/store';
import type { AutomationRule } from '@/lib/types';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const ctx = getRequestContext(request, 'GET /api/automations');
  const limited = await guardRateLimit(ctx);
  if (limited) return limited;

  const state = await readHomeState();
  return jsonOk({ rules: state.rules }, ctx);
}

export async function POST(request: Request) {
  const ctx = getRequestContext(request, 'POST /api/automations');
  const limited = await guardRateLimit(ctx);
  if (limited) return limited;

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return jsonError('Malformed JSON body', 400, ctx);
  }

  const parsed = automationCreateSchema.safeParse(raw);
  if (!parsed.success) {
    return jsonError('Invalid automation rule', 400, ctx, parsed.error.flatten());
  }

  const state = await readHomeState();
  const { action } = parsed.data;

  if (action.type === 'apply_save_state') {
    if (!state.saveStates.some((s) => s.id === action.stateId)) {
      return jsonError('Referenced save state does not exist', 400, ctx);
    }
  } else if (!state.devices.some((d) => d.id === action.deviceId)) {
    return jsonError('Referenced target device does not exist', 400, ctx);
  }

  const now = new Date().toISOString();
  const rule: AutomationRule = {
    id: `rule-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
    name: parsed.data.name,
    enabled: parsed.data.enabled,
    trigger: parsed.data.trigger,
    action: parsed.data.action,
    fireCount: 0,
    lastFiredAt: null,
    createdAt: now,
  };

  state.rules.unshift(rule);
  await writeHomeState(state);
  ctx.log.info({ ruleId: rule.id, trigger: rule.trigger.type }, 'created automation rule');

  return jsonOk({ rule, dashboard: buildDashboardPayload(state) }, ctx, 201);
}
