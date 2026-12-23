import { describe, expect, it } from 'vitest';
import {
  automationCreateSchema,
  deviceCreateSchema,
  devicePatchSchema,
  tariffPatchSchema,
} from './schemas';

describe('boundary validation schemas', () => {
  it('rejects empty device patch payloads and out-of-range dimmers', () => {
    expect(devicePatchSchema.safeParse({}).success).toBe(false);
    expect(devicePatchSchema.safeParse({ brightness: 140 }).success).toBe(false);
    expect(devicePatchSchema.safeParse({ targetTempC: 10 }).success).toBe(false);
    expect(devicePatchSchema.safeParse({ isOn: true, brightness: 75 }).success).toBe(true);
  });

  it('validates new device specifications strictly', () => {
    expect(
      deviceCreateSchema.safeParse({
        name: 'A',
        room: 'studio',
        category: 'outlet',
        ratedWatts: 50,
      }).success,
    ).toBe(false);

    expect(
      deviceCreateSchema.safeParse({
        name: 'Bench Scope',
        room: 'garage',
        category: 'outlet',
        ratedWatts: 120,
      }).success,
    ).toBe(false);

    expect(
      deviceCreateSchema.safeParse({
        name: 'Bench Scope',
        room: 'studio',
        category: 'outlet',
        ratedWatts: 120,
      }).success,
    ).toBe(true);
  });

  it('validates discriminated automation rules and tariff bounds', () => {
    expect(
      automationCreateSchema.safeParse({
        name: 'Shed Load',
        trigger: { type: 'total_power_gt', watts: 1500 },
        action: { type: 'set_device_power', deviceId: 'dev-kitchen-espresso', isOn: false },
      }).success,
    ).toBe(true);

    expect(tariffPatchSchema.safeParse({ energyRateUsd: -0.05 }).success).toBe(false);
    expect(tariffPatchSchema.safeParse({ energyRateUsd: 0.22 }).success).toBe(true);
  });
});
