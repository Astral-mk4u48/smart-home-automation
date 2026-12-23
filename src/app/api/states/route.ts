import { buildDashboardPayload, getRequestContext, guardRateLimit, jsonError, jsonOk } from '@/lib/http';
import { saveStateCreateSchema } from '@/lib/schemas';
import { readHomeState, writeHomeState } from '@/lib/store';
import type { DeviceStateCapture, SaveState } from '@/lib/types';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const ctx = getRequestContext(request, 'GET /api/states');
  const limited = await guardRateLimit(ctx);
  if (limited) return limited;

  const state = await readHomeState();
  return jsonOk({ saveStates: state.saveStates }, ctx);
}

export async function POST(request: Request) {
  const ctx = getRequestContext(request, 'POST /api/states');
  const limited = await guardRateLimit(ctx);
  if (limited) return limited;

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return jsonError('Malformed JSON body', 400, ctx);
  }

  const parsed = saveStateCreateSchema.safeParse(raw);
  if (!parsed.success) {
    return jsonError('Invalid save state payload', 400, ctx, parsed.error.flatten());
  }

  const state = await readHomeState();
  const nextSlot =
    state.saveStates.reduce((max, item) => Math.max(max, item.slot), 0) + 1;

  const deviceStates: Record<string, DeviceStateCapture> = {};
  for (const device of state.devices) {
    deviceStates[device.id] = {
      isOn: device.isOn,
      ...(device.brightness !== undefined ? { brightness: device.brightness } : {}),
      ...(device.targetTempC !== undefined ? { targetTempC: device.targetTempC } : {}),
      ...(device.fanSpeed !== undefined ? { fanSpeed: device.fanSpeed } : {}),
      ...(device.locked !== undefined ? { locked: device.locked } : {}),
    };
  }

  const now = new Date().toISOString();
  const saveState: SaveState = {
    id: `state-${Date.now().toString(36)}`,
    slot: nextSlot,
    name: parsed.data.name,
    description: parsed.data.description,
    createdAt: now,
    deviceStates,
  };

  state.saveStates.push(saveState);
  state.events = [
    {
      id: `evt-${Date.now()}`,
      timestamp: now,
      source: 'state' as const,
      message: `Captured Slot ${saveState.slot} · ${saveState.name}`,
      deltaWatts: 0,
    },
    ...state.events,
  ].slice(0, 40);

  await writeHomeState(state);
  ctx.log.info({ stateId: saveState.id, slot: saveState.slot }, 'captured home save state');

  return jsonOk({ saveState, dashboard: buildDashboardPayload(state) }, ctx, 201);
}
