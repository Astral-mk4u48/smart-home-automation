import { evaluateAutomations } from '@/lib/automation-engine';
import { buildDashboardPayload, getRequestContext, guardRateLimit, jsonError, jsonOk } from '@/lib/http';
import { computeDeviceWatts, round1 } from '@/lib/power';
import { devicePatchSchema } from '@/lib/schemas';
import { readHomeState, writeHomeState } from '@/lib/store';

export const dynamic = 'force-dynamic';

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const ctx = getRequestContext(request, `PATCH /api/devices/${id}`);
  const limited = await guardRateLimit(ctx);
  if (limited) return limited;

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return jsonError('Malformed JSON body', 400, ctx);
  }

  const parsed = devicePatchSchema.safeParse(raw);
  if (!parsed.success) {
    return jsonError('Invalid device update payload', 400, ctx, parsed.error.flatten());
  }

  const state = await readHomeState();
  const index = state.devices.findIndex((d) => d.id === id);
  if (index === -1) {
    return jsonError('Device not found', 404, ctx);
  }

  const current = state.devices[index]!;
  const previousIsOn = current.isOn;
  const beforeWatts = current.currentWatts;
  const now = new Date().toISOString();

  const updated = {
    ...current,
    ...(parsed.data.isOn !== undefined ? { isOn: parsed.data.isOn } : {}),
    ...(parsed.data.brightness !== undefined
      ? { brightness: parsed.data.brightness, isOn: parsed.data.isOn ?? true }
      : {}),
    ...(parsed.data.targetTempC !== undefined
      ? { targetTempC: parsed.data.targetTempC, isOn: parsed.data.isOn ?? true }
      : {}),
    ...(parsed.data.fanSpeed !== undefined
      ? { fanSpeed: parsed.data.fanSpeed, isOn: parsed.data.isOn ?? true }
      : {}),
    ...(parsed.data.locked !== undefined ? { locked: parsed.data.locked } : {}),
    lastChangedAt: now,
  };

  updated.currentWatts = computeDeviceWatts(updated);
  state.devices[index] = updated;

  const deltaWatts = round1(updated.currentWatts - beforeWatts);
  const summaryParts: string[] = [];
  if (parsed.data.isOn !== undefined) {
    summaryParts.push(parsed.data.isOn ? 'turned on' : 'turned off');
  }
  if (parsed.data.brightness !== undefined) {
    summaryParts.push(`brightness ${parsed.data.brightness}%`);
  }
  if (parsed.data.targetTempC !== undefined) {
    summaryParts.push(`setpoint ${parsed.data.targetTempC.toFixed(1)}°C`);
  }
  if (parsed.data.fanSpeed !== undefined) {
    summaryParts.push(`fan level ${parsed.data.fanSpeed}`);
  }
  if (parsed.data.locked !== undefined) {
    summaryParts.push(parsed.data.locked ? 'locked' : 'unlocked');
  }

  state.events = [
    {
      id: `evt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: now,
      source: 'user' as const,
      message: `${updated.name}: ${summaryParts.join(', ')}`,
      deltaWatts,
    },
    ...state.events,
  ].slice(0, 40);

  const triggered = evaluateAutomations(state, {
    changedDeviceId: updated.id,
    previousIsOn,
    now,
  });

  await writeHomeState(state);
  ctx.log.info(
    { deviceId: updated.id, deltaWatts, triggeredCount: triggered.length },
    'updated device',
  );

  return jsonOk(
    {
      device: state.devices[index],
      triggeredAutomations: triggered,
      dashboard: buildDashboardPayload(state),
    },
    ctx,
  );
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const ctx = getRequestContext(request, `DELETE /api/devices/${id}`);
  const limited = await guardRateLimit(ctx);
  if (limited) return limited;

  const state = await readHomeState();
  const target = state.devices.find((d) => d.id === id);
  if (!target) {
    return jsonError('Device not found', 404, ctx);
  }

  state.devices = state.devices.filter((d) => d.id !== id);
  state.events = [
    {
      id: `evt-${Date.now()}`,
      timestamp: new Date().toISOString(),
      source: 'user' as const,
      message: `Removed ${target.name}`,
      deltaWatts: round1(-target.currentWatts),
    },
    ...state.events,
  ].slice(0, 40);

  await writeHomeState(state);
  ctx.log.info({ deviceId: id }, 'removed device');
  return jsonOk({ dashboard: buildDashboardPayload(state) }, ctx);
}
