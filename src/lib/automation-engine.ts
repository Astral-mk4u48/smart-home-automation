import { computeDeviceWatts, computeTotalWatts, round1 } from './power';
import type { ActivityEvent, AutomationRule, Device, HomeState, SaveState } from './types';

export interface RuleEvaluationContext {
  changedDeviceId?: string;
  previousIsOn?: boolean;
  now?: string;
}

export interface RuleExecutionResult {
  ruleId: string;
  ruleName: string;
  summary: string;
  deltaWatts: number;
}

function applySaveStateInPlace(state: HomeState, saveState: SaveState, now: string): number {
  const beforeWatts = computeTotalWatts(state.devices);

  state.devices = state.devices.map((device) => {
    const target = saveState.deviceStates[device.id];
    if (!target) {
      return device;
    }

    const updated: Device = {
      ...device,
      isOn: target.isOn,
      brightness: target.brightness ?? device.brightness,
      targetTempC: target.targetTempC ?? device.targetTempC,
      fanSpeed: target.fanSpeed ?? device.fanSpeed,
      locked: target.locked ?? device.locked,
      lastChangedAt: now,
      currentWatts: device.currentWatts,
    };
    updated.currentWatts = computeDeviceWatts(updated);
    return updated;
  });

  return round1(computeTotalWatts(state.devices) - beforeWatts);
}

export function executeRuleAction(
  state: HomeState,
  rule: AutomationRule,
  now: string,
): { changed: boolean; summary: string; deltaWatts: number } {
  const { action } = rule;

  if (action.type === 'apply_save_state') {
    const saveState = state.saveStates.find((s) => s.id === action.stateId);
    if (!saveState) {
      return { changed: false, summary: 'Save state not found', deltaWatts: 0 };
    }
    const deltaWatts = applySaveStateInPlace(state, saveState, now);
    return {
      changed: true,
      summary: `Applied save state "${saveState.name}"`,
      deltaWatts,
    };
  }

  const index = state.devices.findIndex((d) => d.id === action.deviceId);
  if (index === -1) {
    return { changed: false, summary: 'Target device not found', deltaWatts: 0 };
  }

  const current = state.devices[index]!;
  const beforeWatts = current.currentWatts;
  const next: Device = { ...current };

  if (action.type === 'set_device_power') {
    if (current.isOn === action.isOn) {
      return { changed: false, summary: `${current.name} already ${action.isOn ? 'on' : 'off'}`, deltaWatts: 0 };
    }
    next.isOn = action.isOn;
  } else if (action.type === 'set_brightness') {
    if (current.isOn && current.brightness === action.brightness) {
      return { changed: false, summary: `${current.name} already at ${action.brightness}%`, deltaWatts: 0 };
    }
    next.isOn = true;
    next.brightness = action.brightness;
  } else if (action.type === 'set_target_temp') {
    if (current.isOn && current.targetTempC === action.targetTempC) {
      return { changed: false, summary: `${current.name} already at ${action.targetTempC}°C`, deltaWatts: 0 };
    }
    next.isOn = true;
    next.targetTempC = action.targetTempC;
  }

  next.lastChangedAt = now;
  next.currentWatts = computeDeviceWatts(next);
  state.devices[index] = next;

  const deltaWatts = round1(next.currentWatts - beforeWatts);
  const detail =
    action.type === 'set_device_power'
      ? `switched ${next.name} ${action.isOn ? 'on' : 'off'}`
      : action.type === 'set_brightness'
        ? `dimmed ${next.name} to ${action.brightness}%`
        : `set ${next.name} target to ${action.targetTempC}°C`;

  return { changed: true, summary: detail, deltaWatts };
}

function matchesTrigger(
  state: HomeState,
  rule: AutomationRule,
  ctx: RuleEvaluationContext,
): boolean {
  const { trigger } = rule;

  switch (trigger.type) {
    case 'total_power_gt':
      return computeTotalWatts(state.devices) > trigger.watts;

    case 'device_turned_on': {
      if (ctx.changedDeviceId !== trigger.deviceId) {
        return false;
      }
      const dev = state.devices.find((d) => d.id === trigger.deviceId);
      return Boolean(dev && dev.isOn && ctx.previousIsOn === false);
    }

    case 'device_turned_off': {
      if (ctx.changedDeviceId !== trigger.deviceId) {
        return false;
      }
      const dev = state.devices.find((d) => d.id === trigger.deviceId);
      return Boolean(dev && !dev.isOn && ctx.previousIsOn === true);
    }

    case 'room_temp_gt': {
      const roomSensors = state.devices.filter(
        (d) => d.room === trigger.room && d.temperatureC !== undefined,
      );
      return roomSensors.some((d) => (d.temperatureC ?? 0) > trigger.celsius);
    }
  }
}

// Single-pass rule evaluation guarantees termination even if two rules reference each other's devices.
export function evaluateAutomations(
  state: HomeState,
  ctx: RuleEvaluationContext = {},
): RuleExecutionResult[] {
  const now = ctx.now ?? new Date().toISOString();
  const executed: RuleExecutionResult[] = [];

  for (const rule of state.rules) {
    if (!rule.enabled) {
      continue;
    }

    if (!matchesTrigger(state, rule, ctx)) {
      continue;
    }

    const result = executeRuleAction(state, rule, now);
    if (!result.changed) {
      continue;
    }

    rule.fireCount += 1;
    rule.lastFiredAt = now;

    const event: ActivityEvent = {
      id: `evt-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: now,
      source: 'automation',
      message: `${rule.name}: ${result.summary}`,
      deltaWatts: result.deltaWatts,
    };
    state.events = [event, ...state.events].slice(0, 40);

    executed.push({
      ruleId: rule.id,
      ruleName: rule.name,
      summary: result.summary,
      deltaWatts: result.deltaWatts,
    });
  }

  return executed;
}

export function applySaveState(
  state: HomeState,
  stateId: string,
  now = new Date().toISOString(),
): { saveState: SaveState; deltaWatts: number } | null {
  const saveState = state.saveStates.find((s) => s.id === stateId);
  if (!saveState) {
    return null;
  }

  const deltaWatts = applySaveStateInPlace(state, saveState, now);
  state.events = [
    {
      id: `evt-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: now,
      source: 'state' as const,
      message: `Loaded Slot ${saveState.slot} · ${saveState.name}`,
      deltaWatts,
    },
    ...state.events,
  ].slice(0, 40);
  state.updatedAt = now;

  return { saveState, deltaWatts };
}
