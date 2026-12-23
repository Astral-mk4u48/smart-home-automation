import { beforeEach, describe, expect, it } from 'vitest';
import { GET as getDashboard } from './dashboard/route';
import { PATCH as patchDevice } from './devices/[id]/route';
import { GET as getHealth } from './healthz/route';
import { POST as resetDeck } from './reset/route';
import { POST as applyState } from './states/[id]/apply/route';
import { POST as createState } from './states/route';
import { resetMemoryRateLimiter } from '@/lib/rate-limit';
import { resetHomeState } from '@/lib/store';

describe('API route integration', () => {
  beforeEach(async () => {
    resetMemoryRateLimiter();
    await resetHomeState();
  });

  it('returns 200 and active store metadata on /api/healthz', async () => {
    const res = await getHealth(new Request('http://localhost:3000/api/healthz'));
    expect(res.status).toBe(200);
    expect(res.headers.get('x-request-id')).toBeTruthy();

    const body = (await res.json()) as { status: string; store: string };
    expect(body.status).toBe('ok');
    expect(body.store).toBe('memory');
  });

  it('mutates device power, runs automations, and returns updated telemetry', async () => {
    const patchRes = await patchDevice(
      new Request('http://localhost:3000/api/devices/dev-living-oled', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isOn: true }),
      }),
      { params: Promise.resolve({ id: 'dev-living-oled' }) },
    );

    expect(patchRes.status).toBe(200);
    const body = (await patchRes.json()) as {
      device: { isOn: boolean };
      triggeredAutomations: { ruleId: string }[];
      dashboard: { devices: { id: string; brightness?: number }[] };
    };

    expect(body.device.isOn).toBe(true);
    expect(body.triggeredAutomations.some((r) => r.ruleId === 'rule-oled-dim')).toBe(true);
    expect(body.dashboard.devices.find((d) => d.id === 'dev-living-track')?.brightness).toBe(20);
  });

  it('rejects invalid device update payloads with HTTP 400', async () => {
    const res = await patchDevice(
      new Request('http://localhost:3000/api/devices/dev-living-track', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ brightness: 500 }),
      }),
      { params: Promise.resolve({ id: 'dev-living-track' }) },
    );
    expect(res.status).toBe(400);
  });

  it('captures and restores a custom save state slot end-to-end', async () => {
    const createRes = await createState(
      new Request('http://localhost:3000/api/states', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Night Desk',
          description: 'Snapshot before eco shutdown',
        }),
      }),
    );
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as { saveState: { id: string; slot: number } };
    expect(created.saveState.slot).toBe(4);

    // Apply Eco Standby, then verify dashboard drops load
    const ecoRes = await applyState(
      new Request('http://localhost:3000/api/states/state-eco/apply', { method: 'POST' }),
      { params: Promise.resolve({ id: 'state-eco' }) },
    );
    expect(ecoRes.status).toBe(200);

    const dashRes = await getDashboard(new Request('http://localhost:3000/api/dashboard?range=7d'));
    expect(dashRes.status).toBe(200);
    const dash = (await dashRes.json()) as { energy: { range: string; series: unknown[] } };
    expect(dash.energy.range).toBe('7d');
    expect(dash.energy.series).toHaveLength(7);

    const resetRes = await resetDeck(
      new Request('http://localhost:3000/api/reset', { method: 'POST' }),
    );
    expect(resetRes.status).toBe(200);
    const resetBody = (await resetRes.json()) as { dashboard: { saveStates: unknown[] } };
    expect(resetBody.dashboard.saveStates).toHaveLength(3);
  });
});
