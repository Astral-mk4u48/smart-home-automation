import { describe, expect, it } from 'vitest';
import { applySaveState, evaluateAutomations } from './automation-engine';
import { computeDeviceWatts, computeTotalWatts } from './power';
import { createInitialHomeState } from './seed';

describe('automation-engine', () => {
  it('dims living track lights when OLED console bay turns on', () => {
    const state = createInitialHomeState();
    const oled = state.devices.find((d) => d.id === 'dev-living-oled')!;
    oled.isOn = true;
    oled.currentWatts = computeDeviceWatts(oled);

    const results = evaluateAutomations(state, {
      changedDeviceId: 'dev-living-oled',
      previousIsOn: false,
      now: '2026-12-22T20:00:00.000Z',
    });

    expect(results).toHaveLength(1);
    expect(results[0]?.ruleId).toBe('rule-oled-dim');

    const track = state.devices.find((d) => d.id === 'dev-living-track')!;
    expect(track.brightness).toBe(20);
  });

  it('sheds espresso boiler load when total home load exceeds 1400W', () => {
    const state = createInitialHomeState();
    const espresso = state.devices.find((d) => d.id === 'dev-kitchen-espresso')!;
    espresso.isOn = true;
    espresso.currentWatts = computeDeviceWatts(espresso);

    expect(computeTotalWatts(state.devices)).toBeGreaterThan(1400);

    const results = evaluateAutomations(state, {
      changedDeviceId: 'dev-kitchen-espresso',
      previousIsOn: false,
      now: '2026-12-22T20:05:00.000Z',
    });

    expect(results.some((r) => r.ruleId === 'rule-peak-shed')).toBe(true);
    const updatedEspresso = state.devices.find((d) => d.id === 'dev-kitchen-espresso')!;
    expect(updatedEspresso.isOn).toBe(false);
    expect(computeTotalWatts(state.devices)).toBeLessThan(1400);
  });

  it('terminates in a single pass even when rules reference each other', () => {
    const state = createInitialHomeState();
    state.rules = [
      {
        id: 'loop-a',
        name: 'Loop A',
        enabled: true,
        trigger: { type: 'device_turned_on', deviceId: 'dev-living-oled' },
        action: { type: 'set_device_power', deviceId: 'dev-kitchen-pendant', isOn: true },
        fireCount: 0,
        lastFiredAt: null,
        createdAt: '2026-12-22T18:00:00.000Z',
      },
      {
        id: 'loop-b',
        name: 'Loop B',
        enabled: true,
        trigger: { type: 'device_turned_on', deviceId: 'dev-kitchen-pendant' },
        action: { type: 'set_device_power', deviceId: 'dev-living-oled', isOn: false },
        fireCount: 0,
        lastFiredAt: null,
        createdAt: '2026-12-22T18:00:00.000Z',
      },
    ];

    const oled = state.devices.find((d) => d.id === 'dev-living-oled')!;
    oled.isOn = true;
    oled.currentWatts = computeDeviceWatts(oled);

    const results = evaluateAutomations(state, {
      changedDeviceId: 'dev-living-oled',
      previousIsOn: false,
    });

    expect(results).toHaveLength(1);
    expect(results[0]?.ruleId).toBe('loop-a');
  });

  it('atomically restores save states and computes accurate wattage deltas', () => {
    const state = createInitialHomeState();
    const before = computeTotalWatts(state.devices);

    const applied = applySaveState(state, 'state-eco', '2026-12-22T21:00:00.000Z');
    expect(applied).not.toBeNull();
    expect(applied!.deltaWatts).toBeLessThan(0);

    const after = computeTotalWatts(state.devices);
    expect(after).toBeLessThan(before);
    expect(state.devices.find((d) => d.id === 'dev-studio-rack')?.isOn).toBe(false);
    expect(state.devices.find((d) => d.id === 'dev-entry-lock')?.locked).toBe(true);
  });
});
