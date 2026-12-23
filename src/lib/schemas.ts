import { z } from 'zod';

export const roomIdSchema = z.enum(['living-room', 'studio', 'kitchen', 'bedroom', 'entryway']);

export const deviceCategorySchema = z.enum([
  'lighting',
  'climate',
  'outlet',
  'security',
  'media',
]);

export const devicePatchSchema = z
  .object({
    isOn: z.boolean().optional(),
    brightness: z.number().int().min(5).max(100).optional(),
    targetTempC: z.number().min(16).max(30).optional(),
    fanSpeed: z.union([z.literal(1), z.literal(2), z.literal(3)]).optional(),
    locked: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one mutable device field is required',
  });

export const deviceCreateSchema = z.object({
  name: z.string().trim().min(2).max(48),
  room: roomIdSchema,
  category: deviceCategorySchema,
  ratedWatts: z.number().min(1).max(3500),
  standbyWatts: z.number().min(0).max(50).default(1.2),
  isOn: z.boolean().default(false),
});

export const automationTriggerSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('total_power_gt'),
    watts: z.number().min(50).max(12000),
  }),
  z.object({
    type: z.literal('device_turned_on'),
    deviceId: z.string().min(1),
  }),
  z.object({
    type: z.literal('device_turned_off'),
    deviceId: z.string().min(1),
  }),
  z.object({
    type: z.literal('room_temp_gt'),
    room: roomIdSchema,
    celsius: z.number().min(18).max(38),
  }),
]);

export const automationActionSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('set_device_power'),
    deviceId: z.string().min(1),
    isOn: z.boolean(),
  }),
  z.object({
    type: z.literal('set_brightness'),
    deviceId: z.string().min(1),
    brightness: z.number().int().min(5).max(100),
  }),
  z.object({
    type: z.literal('set_target_temp'),
    deviceId: z.string().min(1),
    targetTempC: z.number().min(16).max(30),
  }),
  z.object({
    type: z.literal('apply_save_state'),
    stateId: z.string().min(1),
  }),
]);

export const automationCreateSchema = z.object({
  name: z.string().trim().min(2).max(64),
  enabled: z.boolean().default(true),
  trigger: automationTriggerSchema,
  action: automationActionSchema,
});

export const automationPatchSchema = z
  .object({
    name: z.string().trim().min(2).max(64).optional(),
    enabled: z.boolean().optional(),
    trigger: automationTriggerSchema.optional(),
    action: automationActionSchema.optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one automation field must be provided',
  });

export const saveStateCreateSchema = z.object({
  name: z.string().trim().min(2).max(40),
  description: z.string().trim().min(2).max(120),
});

export const energyQuerySchema = z.object({
  range: z.enum(['24h', '7d', '30d']).default('24h'),
});

export const tariffPatchSchema = z.object({
  energyRateUsd: z.number().min(0.02).max(1.5),
});
