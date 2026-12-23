import { buildDashboardPayload, getRequestContext, guardRateLimit, jsonError, jsonOk } from '@/lib/http';
import { computeDeviceWatts } from '@/lib/power';
import { deviceCreateSchema } from '@/lib/schemas';
import { readHomeState, writeHomeState } from '@/lib/store';
import type { Device } from '@/lib/types';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const ctx = getRequestContext(request, 'GET /api/devices');
  const limited = await guardRateLimit(ctx);
  if (limited) return limited;

  const state = await readHomeState();
  return jsonOk({ devices: state.devices, updatedAt: state.updatedAt }, ctx);
}

export async function POST(request: Request) {
  const ctx = getRequestContext(request, 'POST /api/devices');
  const limited = await guardRateLimit(ctx);
  if (limited) return limited;

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return jsonError('Malformed JSON body', 400, ctx);
  }

  const parsed = deviceCreateSchema.safeParse(raw);
  if (!parsed.success) {
    return jsonError('Invalid device payload', 400, ctx, parsed.error.flatten());
  }

  const state = await readHomeState();
  const now = new Date().toISOString();
  const slug = parsed.data.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 20);
  const id = `dev-${slug || 'node'}-${Math.random().toString(36).slice(2, 6)}`;

  const baseDevice: Omit<Device, 'currentWatts'> = {
    id,
    name: parsed.data.name,
    room: parsed.data.room,
    category: parsed.data.category,
    online: true,
    isOn: parsed.data.isOn,
    ratedWatts: parsed.data.ratedWatts,
    standbyWatts: parsed.data.standbyWatts,
    ...(parsed.data.category === 'lighting' ? { brightness: 80 } : {}),
    ...(parsed.data.category === 'climate'
      ? { temperatureC: 22.0, targetTempC: 21.0, fanSpeed: 1 as const }
      : {}),
    ...(parsed.data.category === 'security' ? { locked: true } : {}),
    lastChangedAt: now,
  };

  const device: Device = {
    ...baseDevice,
    currentWatts: computeDeviceWatts(baseDevice),
  };

  state.devices.push(device);
  state.events = [
    {
      id: `evt-${Date.now()}`,
      timestamp: now,
      source: 'user' as const,
      message: `Added ${device.name} (${device.ratedWatts} W rated)`,
      deltaWatts: device.currentWatts,
    },
    ...state.events,
  ].slice(0, 40);

  await writeHomeState(state);
  ctx.log.info({ deviceId: device.id, room: device.room }, 'added device');

  return jsonOk(
    {
      device,
      dashboard: buildDashboardPayload(state),
    },
    ctx,
    201,
  );
}
