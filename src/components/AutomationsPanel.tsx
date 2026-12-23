'use client';

import { useState } from 'react';
import { Play, Plus, Trash2 } from 'lucide-react';
import type {
  ActivityEvent,
  AutomationAction,
  AutomationRule,
  AutomationTrigger,
  Device,
  RoomId,
  RoomMeta,
  SaveState,
} from '@/lib/types';

interface AutomationsPanelProps {
  rules: AutomationRule[];
  devices: Device[];
  rooms: RoomMeta[];
  saveStates: SaveState[];
  events: ActivityEvent[];
  busyIds: Set<string>;
  onCreateRule: (payload: {
    name: string;
    enabled: boolean;
    trigger: AutomationTrigger;
    action: AutomationAction;
  }) => Promise<void>;
  onToggleRule: (ruleId: string, enabled: boolean) => Promise<void>;
  onRunRule: (ruleId: string) => Promise<void>;
  onDeleteRule: (ruleId: string) => Promise<void>;
}

function formatRuleExpression(
  rule: AutomationRule,
  devices: Device[],
  rooms: RoomMeta[],
  saveStates: SaveState[],
): string {
  const devName = (id: string) => devices.find((d) => d.id === id)?.name ?? id;
  const roomName = (id: RoomId) => rooms.find((r) => r.id === id)?.label ?? id;
  const stateName = (id: string) => saveStates.find((s) => s.id === id)?.name ?? id;

  let whenText = '';
  switch (rule.trigger.type) {
    case 'total_power_gt':
      whenText = `total_load > ${rule.trigger.watts}W`;
      break;
    case 'device_turned_on':
      whenText = `${devName(rule.trigger.deviceId)} == ON`;
      break;
    case 'device_turned_off':
      whenText = `${devName(rule.trigger.deviceId)} == OFF`;
      break;
    case 'room_temp_gt':
      whenText = `${roomName(rule.trigger.room)}.temp > ${rule.trigger.celsius}°C`;
      break;
  }

  let thenText = '';
  switch (rule.action.type) {
    case 'set_device_power':
      thenText = `set(${devName(rule.action.deviceId)}, ${rule.action.isOn ? 'ON' : 'OFF'})`;
      break;
    case 'set_brightness':
      thenText = `dim(${devName(rule.action.deviceId)}, ${rule.action.brightness}%)`;
      break;
    case 'set_target_temp':
      thenText = `setpoint(${devName(rule.action.deviceId)}, ${rule.action.targetTempC}°C)`;
      break;
    case 'apply_save_state':
      thenText = `load_slot("${stateName(rule.action.stateId)}")`;
      break;
  }

  return `IF ${whenText} THEN ${thenText}`;
}

export function AutomationsPanel({
  rules,
  devices,
  rooms,
  saveStates,
  events,
  busyIds,
  onCreateRule,
  onToggleRule,
  onRunRule,
  onDeleteRule,
}: AutomationsPanelProps) {
  const firstDeviceId = devices[0]?.id ?? '';
  const secondDeviceId = devices[1]?.id ?? firstDeviceId;
  const firstStateId = saveStates[0]?.id ?? '';

  const [name, setName] = useState('');
  const [triggerType, setTriggerType] = useState<AutomationTrigger['type']>('total_power_gt');
  const [triggerWatts, setTriggerWatts] = useState('1200');
  const [triggerDeviceId, setTriggerDeviceId] = useState(firstDeviceId);
  const [triggerRoom, setTriggerRoom] = useState<RoomId>('living-room');
  const [triggerTemp, setTriggerTemp] = useState('25');

  const [actionType, setActionType] = useState<AutomationAction['type']>('set_device_power');
  const [actionDeviceId, setActionDeviceId] = useState(secondDeviceId);
  const [actionPower, setActionPower] = useState<'off' | 'on'>('off');
  const [actionBrightness, setActionBrightness] = useState('30');
  const [actionTemp, setActionTemp] = useState('21');
  const [actionStateId, setActionStateId] = useState(firstStateId);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;

    let trigger: AutomationTrigger;
    if (triggerType === 'total_power_gt') {
      trigger = { type: 'total_power_gt', watts: Number(triggerWatts) || 1200 };
    } else if (triggerType === 'device_turned_on') {
      trigger = { type: 'device_turned_on', deviceId: triggerDeviceId };
    } else if (triggerType === 'device_turned_off') {
      trigger = { type: 'device_turned_off', deviceId: triggerDeviceId };
    } else {
      trigger = { type: 'room_temp_gt', room: triggerRoom, celsius: Number(triggerTemp) || 25 };
    }

    let action: AutomationAction;
    if (actionType === 'set_device_power') {
      action = {
        type: 'set_device_power',
        deviceId: actionDeviceId,
        isOn: actionPower === 'on',
      };
    } else if (actionType === 'set_brightness') {
      action = {
        type: 'set_brightness',
        deviceId: actionDeviceId,
        brightness: Number(actionBrightness) || 30,
      };
    } else if (actionType === 'set_target_temp') {
      action = {
        type: 'set_target_temp',
        deviceId: actionDeviceId,
        targetTempC: Number(actionTemp) || 21,
      };
    } else {
      action = { type: 'apply_save_state', stateId: actionStateId };
    }

    setSubmitting(true);
    try {
      await onCreateRule({ name: name.trim(), enabled: true, trigger, action });
      setName('');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
      <div className="space-y-6 lg:col-span-2">
        {/* Inline Rule Composer */}
        <form
          onSubmit={handleSubmit}
          className="space-y-4 rounded-lg border border-border bg-surface p-4 sm:p-5"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-ink">New Automation Rule</h2>
            <span className="font-mono text-xs text-muted">Single-pass deterministic</span>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1 sm:col-span-2">
              <label htmlFor="rule-name" className="text-xs font-medium text-muted">
                Rule Name
              </label>
              <input
                id="rule-name"
                type="text"
                required
                minLength={2}
                maxLength={64}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Drop studio lights when workstation powers off"
                className="min-h-10 rounded-md border border-border bg-canvas px-3 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              />
            </div>

            {/* Trigger */}
            <div className="flex flex-col gap-1">
              <label htmlFor="rule-trigger-type" className="text-xs font-medium text-muted">
                When (Condition)
              </label>
              <select
                id="rule-trigger-type"
                value={triggerType}
                onChange={(e) => setTriggerType(e.target.value as AutomationTrigger['type'])}
                className="min-h-10 rounded-md border border-border bg-canvas px-3 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                <option value="total_power_gt">Total Home Load Exceeds (W)</option>
                <option value="device_turned_on">Device Switches On</option>
                <option value="device_turned_off">Device Switches Off</option>
                <option value="room_temp_gt">Room Temperature Exceeds (°C)</option>
              </select>
            </div>

            <div className="flex flex-col gap-1">
              <label htmlFor="rule-trigger-param" className="text-xs font-medium text-muted">
                Condition Target
              </label>
              {triggerType === 'total_power_gt' && (
                <input
                  id="rule-trigger-param"
                  type="number"
                  min={50}
                  max={12000}
                  value={triggerWatts}
                  onChange={(e) => setTriggerWatts(e.target.value)}
                  className="min-h-10 rounded-md border border-border bg-canvas px-3 font-mono text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                />
              )}
              {(triggerType === 'device_turned_on' || triggerType === 'device_turned_off') && (
                <select
                  id="rule-trigger-param"
                  value={triggerDeviceId}
                  onChange={(e) => setTriggerDeviceId(e.target.value)}
                  className="min-h-10 rounded-md border border-border bg-canvas px-3 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  {devices.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              )}
              {triggerType === 'room_temp_gt' && (
                <div className="flex gap-2">
                  <select
                    aria-label="Trigger room"
                    value={triggerRoom}
                    onChange={(e) => setTriggerRoom(e.target.value as RoomId)}
                    className="min-h-10 flex-1 rounded-md border border-border bg-canvas px-2 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                  >
                    {rooms.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                  <input
                    id="rule-trigger-param"
                    type="number"
                    min={18}
                    max={38}
                    value={triggerTemp}
                    onChange={(e) => setTriggerTemp(e.target.value)}
                    className="min-h-10 w-20 rounded-md border border-border bg-canvas px-2 font-mono text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                  />
                </div>
              )}
            </div>

            {/* Action */}
            <div className="flex flex-col gap-1">
              <label htmlFor="rule-action-type" className="text-xs font-medium text-muted">
                Then (Action)
              </label>
              <select
                id="rule-action-type"
                value={actionType}
                onChange={(e) => setActionType(e.target.value as AutomationAction['type'])}
                className="min-h-10 rounded-md border border-border bg-canvas px-3 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                <option value="set_device_power">Switch Device Power</option>
                <option value="set_brightness">Set Light Brightness (%)</option>
                <option value="set_target_temp">Set Climate Setpoint (°C)</option>
                <option value="apply_save_state">Apply Save State Slot</option>
              </select>
            </div>

            <div className="flex flex-col gap-1">
              <label htmlFor="rule-action-param" className="text-xs font-medium text-muted">
                Action Target
              </label>
              {actionType === 'apply_save_state' ? (
                <select
                  id="rule-action-param"
                  value={actionStateId}
                  onChange={(e) => setActionStateId(e.target.value)}
                  className="min-h-10 rounded-md border border-border bg-canvas px-3 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  {saveStates.map((s) => (
                    <option key={s.id} value={s.id}>
                      Slot {s.slot} · {s.name}
                    </option>
                  ))}
                </select>
              ) : (
                <div className="flex gap-2">
                  <select
                    id="rule-action-param"
                    value={actionDeviceId}
                    onChange={(e) => setActionDeviceId(e.target.value)}
                    className="min-h-10 flex-1 rounded-md border border-border bg-canvas px-2 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                  >
                    {devices.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>

                  {actionType === 'set_device_power' && (
                    <select
                      aria-label="Target power state"
                      value={actionPower}
                      onChange={(e) => setActionPower(e.target.value as 'on' | 'off')}
                      className="min-h-10 w-20 rounded-md border border-border bg-canvas px-2 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                    >
                      <option value="off">Off</option>
                      <option value="on">On</option>
                    </select>
                  )}

                  {actionType === 'set_brightness' && (
                    <input
                      aria-label="Target brightness percentage"
                      type="number"
                      min={5}
                      max={100}
                      value={actionBrightness}
                      onChange={(e) => setActionBrightness(e.target.value)}
                      className="min-h-10 w-20 rounded-md border border-border bg-canvas px-2 font-mono text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                    />
                  )}

                  {actionType === 'set_target_temp' && (
                    <input
                      aria-label="Target temperature Celsius"
                      type="number"
                      min={16}
                      max={30}
                      value={actionTemp}
                      onChange={(e) => setActionTemp(e.target.value)}
                      className="min-h-10 w-20 rounded-md border border-border bg-canvas px-2 font-mono text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                    />
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex min-h-10 items-center gap-1.5 whitespace-nowrap rounded-md bg-accent px-4 text-sm font-medium text-white hover:bg-accent-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 disabled:opacity-50"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>{submitting ? 'Creating...' : 'Create Rule'}</span>
            </button>
          </div>
        </form>

        {/* Active Rules list */}
        <section className="space-y-3">
          {rules.map((rule) => {
            const busy = busyIds.has(rule.id);
            const expr = formatRuleExpression(rule, devices, rooms, saveStates);
            return (
              <article
                key={rule.id}
                className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2">
                    <span
                      className={`h-2 w-2 shrink-0 rounded-full ${
                        rule.enabled ? 'bg-emerald-600' : 'bg-gray-300'
                      }`}
                    />
                    <h3 className="truncate text-sm font-semibold text-ink">{rule.name}</h3>
                  </div>
                  <p className="break-words font-mono text-xs text-muted">{expr}</p>
                  <div className="font-mono text-[11px] text-muted">
                    Fired {rule.fireCount}x
                    {rule.lastFiredAt
                      ? ` · Last ${new Date(rule.lastFiredAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}`
                      : ' · Never triggered'}
                  </div>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void onRunRule(rule.id)}
                    className="inline-flex min-h-10 items-center gap-1.5 whitespace-nowrap rounded-md border border-border bg-canvas px-3 text-xs font-medium text-ink hover:border-accent hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-50"
                  >
                    <Play className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Run Now</span>
                  </button>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={rule.enabled}
                    disabled={busy}
                    onClick={() => void onToggleRule(rule.id, !rule.enabled)}
                    className={`inline-flex min-h-10 items-center whitespace-nowrap rounded-md border px-3 text-xs font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-50 ${
                      rule.enabled
                        ? 'border-accent bg-accent text-white hover:bg-accent-hover'
                        : 'border-border bg-canvas text-muted hover:text-ink'
                    }`}
                  >
                    {rule.enabled ? 'Enabled' : 'Paused'}
                  </button>

                  <button
                    type="button"
                    disabled={busy}
                    aria-label={`Delete rule ${rule.name}`}
                    onClick={() => void onDeleteRule(rule.id)}
                    className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-border bg-canvas text-muted hover:border-red-300 hover:text-red-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-50"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </article>
            );
          })}
        </section>
      </div>

      {/* Execution & Event Log */}
      <aside className="rounded-lg border border-border bg-surface p-4 sm:p-5">
        <div className="flex items-center justify-between border-b border-border pb-3">
          <h2 className="text-base font-semibold text-ink">Execution Log</h2>
          <span className="font-mono text-xs text-muted">{events.length} events</span>
        </div>

        <ul className="mt-3 divide-y divide-border">
          {events.slice(0, 14).map((evt) => (
            <li key={evt.id} className="py-2.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[11px] text-muted">
                  {new Date(evt.timestamp).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                    second: '2-digit',
                  })}{' '}
                  · {evt.source}
                </span>
                {evt.deltaWatts !== 0 && (
                  <span
                    className={`font-mono text-[11px] font-medium ${
                      evt.deltaWatts < 0 ? 'text-emerald-700' : 'text-amber-700'
                    }`}
                  >
                    {evt.deltaWatts > 0 ? `+${evt.deltaWatts}` : evt.deltaWatts} W
                  </span>
                )}
              </div>
              <p className="mt-1 text-ink">{evt.message}</p>
            </li>
          ))}
        </ul>
      </aside>
    </div>
  );
}
