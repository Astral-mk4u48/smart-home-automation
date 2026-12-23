'use client';

import { useState } from 'react';
import { BookmarkPlus, RotateCcw, Trash2 } from 'lucide-react';
import { computeDeviceWatts, computeTotalWatts, round1 } from '@/lib/power';
import type { Device, SaveState } from '@/lib/types';

interface SaveStatesPanelProps {
  saveStates: SaveState[];
  devices: Device[];
  busyIds: Set<string>;
  onApplyState: (stateId: string) => Promise<void>;
  onCaptureState: (payload: { name: string; description: string }) => Promise<void>;
  onDeleteState: (stateId: string) => Promise<void>;
  onResetDeck: () => Promise<void>;
}

function previewStateDiff(devices: Device[], slot: SaveState) {
  const currentTotal = computeTotalWatts(devices);
  let changedDevices = 0;
  let projectedTotal = 0;

  for (const device of devices) {
    const target = slot.deviceStates[device.id];
    if (!target) {
      projectedTotal += device.currentWatts;
      continue;
    }

    const differs =
      target.isOn !== device.isOn ||
      (target.brightness !== undefined && target.brightness !== device.brightness) ||
      (target.targetTempC !== undefined && target.targetTempC !== device.targetTempC) ||
      (target.fanSpeed !== undefined && target.fanSpeed !== device.fanSpeed) ||
      (target.locked !== undefined && target.locked !== device.locked);

    if (differs) {
      changedDevices += 1;
    }

    projectedTotal += computeDeviceWatts({
      ...device,
      isOn: target.isOn,
      brightness: target.brightness ?? device.brightness,
      targetTempC: target.targetTempC ?? device.targetTempC,
      fanSpeed: target.fanSpeed ?? device.fanSpeed,
      locked: target.locked ?? device.locked,
    });
  }

  return {
    changedDevices,
    projectedWatts: round1(projectedTotal),
    deltaWatts: round1(projectedTotal - currentTotal),
  };
}

export function SaveStatesPanel({
  saveStates,
  devices,
  busyIds,
  onApplyState,
  onCaptureState,
  onDeleteState,
  onResetDeck,
}: SaveStatesPanelProps) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [capturing, setCapturing] = useState(false);

  async function handleCapture(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || !description.trim()) return;
    setCapturing(true);
    try {
      await onCaptureState({ name: name.trim(), description: description.trim() });
      setName('');
      setDescription('');
    } finally {
      setCapturing(false);
    }
  }

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleCapture}
        className="grid grid-cols-1 gap-3 rounded-lg border border-border bg-surface p-4 sm:grid-cols-6 sm:p-5"
      >
        <div className="flex flex-col gap-3 sm:col-span-6 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-ink">Capture Current Home State</h2>
            <p className="mt-0.5 text-sm text-muted">
              Freeze every device power level, dimmer setting, thermostat setpoint, and deadbolt into
              a numbered slot you can restore in one click.
            </p>
          </div>
          <button
            type="button"
            disabled={busyIds.has('reset-deck')}
            onClick={() => void onResetDeck()}
            className="inline-flex min-h-10 shrink-0 items-center whitespace-nowrap rounded-md border border-border bg-canvas px-3 text-xs font-medium text-muted hover:border-accent hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-50"
          >
            {busyIds.has('reset-deck') ? 'Resetting...' : 'Reset Defaults'}
          </button>
        </div>

        <div className="flex flex-col gap-1 sm:col-span-2">
          <label htmlFor="slot-name" className="text-xs font-medium text-muted">
            Slot Name
          </label>
          <input
            id="slot-name"
            type="text"
            required
            minLength={2}
            maxLength={40}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Late Night Reading"
            className="min-h-10 rounded-md border border-border bg-canvas px-3 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          />
        </div>

        <div className="flex flex-col gap-1 sm:col-span-3">
          <label htmlFor="slot-desc" className="text-xs font-medium text-muted">
            Description
          </label>
          <input
            id="slot-desc"
            type="text"
            required
            minLength={2}
            maxLength={120}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Brief note on what this snapshot sets"
            className="min-h-10 rounded-md border border-border bg-canvas px-3 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          />
        </div>

        <div className="flex items-end sm:col-span-1">
          <button
            type="submit"
            disabled={capturing}
            className="inline-flex min-h-10 w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-md bg-accent px-3 text-sm font-medium text-white hover:bg-accent-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 disabled:opacity-50"
          >
            <BookmarkPlus className="h-4 w-4" aria-hidden="true" />
            <span>{capturing ? 'Saving...' : 'Capture'}</span>
          </button>
        </div>
      </form>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {saveStates.map((slot) => {
          const diff = previewStateDiff(devices, slot);
          const busy = busyIds.has(slot.id);
          const activeCount = Object.values(slot.deviceStates).filter((s) => s.isOn).length;

          return (
            <article
              key={slot.id}
              className="flex flex-col justify-between rounded-lg border border-border bg-surface p-4 sm:p-5"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="rounded border border-border bg-canvas px-2 py-0.5 font-mono text-xs font-semibold text-accent">
                      Slot {slot.slot}
                    </span>
                    <h3 className="text-base font-semibold text-ink">{slot.name}</h3>
                  </div>
                  <span className="font-mono text-xs text-muted">
                    {diff.projectedWatts.toFixed(0)} W
                  </span>
                </div>

                <p className="mt-2 text-sm text-muted">{slot.description}</p>

                <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-xs text-muted">
                  <span>{activeCount} active nodes</span>
                  <span>·</span>
                  <span>
                    {diff.changedDevices === 0
                      ? 'Matches live state'
                      : `${diff.changedDevices} device${diff.changedDevices === 1 ? '' : 's'} will change`}
                  </span>
                  {diff.deltaWatts !== 0 && (
                    <>
                      <span>·</span>
                      <span
                        className={
                          diff.deltaWatts < 0
                            ? 'font-medium text-emerald-700'
                            : 'font-medium text-amber-700'
                        }
                      >
                        {diff.deltaWatts > 0 ? `+${diff.deltaWatts}` : diff.deltaWatts} W
                      </span>
                    </>
                  )}
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-border pt-3">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void onApplyState(slot.id)}
                  className="inline-flex min-h-10 items-center gap-1.5 whitespace-nowrap rounded-md bg-accent px-4 text-sm font-medium text-white hover:bg-accent-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 disabled:opacity-50"
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  <span>{busy ? 'Loading...' : 'Load Slot'}</span>
                </button>

                {slot.slot > 3 && (
                  <button
                    type="button"
                    disabled={busy}
                    aria-label={`Delete slot ${slot.name}`}
                    onClick={() => void onDeleteState(slot.id)}
                    className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-border bg-canvas text-muted hover:border-red-300 hover:text-red-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-50"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
