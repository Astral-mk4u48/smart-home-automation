'use client';

import { useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  Fan,
  Lamp,
  Lock,
  LockOpen,
  Minus,
  Plug,
  Plus,
  Power,
  Search,
  Thermometer,
  Trash2,
  Tv,
  X,
} from 'lucide-react';
import type {
  Device,
  DeviceCategory,
  RoomId,
  RoomMeta,
  SaveState,
} from '@/lib/types';

interface ControlDeckProps {
  rooms: RoomMeta[];
  devices: Device[];
  saveStates: SaveState[];
  busyIds: Set<string>;
  searchInputRef: React.RefObject<HTMLInputElement | null>;
  onUpdateDevice: (
    deviceId: string,
    patch: Partial<Pick<Device, 'isOn' | 'brightness' | 'targetTempC' | 'fanSpeed' | 'locked'>>,
  ) => Promise<void>;
  onAddDevice: (payload: {
    name: string;
    room: RoomId;
    category: DeviceCategory;
    ratedWatts: number;
    standbyWatts: number;
    isOn: boolean;
  }) => Promise<void>;
  onDeleteDevice: (deviceId: string) => Promise<void>;
  onApplyState: (stateId: string) => Promise<void>;
  onOpenSaveStates: () => void;
}

function CategoryGlyph({ category }: { category: DeviceCategory }) {
  const cls = 'h-4 w-4 text-muted shrink-0';
  switch (category) {
    case 'lighting':
      return <Lamp className={cls} aria-hidden="true" />;
    case 'climate':
      return <Thermometer className={cls} aria-hidden="true" />;
    case 'outlet':
      return <Plug className={cls} aria-hidden="true" />;
    case 'security':
      return <Lock className={cls} aria-hidden="true" />;
    case 'media':
      return <Tv className={cls} aria-hidden="true" />;
  }
}

export function ControlDeck({
  rooms,
  devices,
  saveStates,
  busyIds,
  searchInputRef,
  onUpdateDevice,
  onAddDevice,
  onDeleteDevice,
  onApplyState,
  onOpenSaveStates,
}: ControlDeckProps) {
  const [selectedRoom, setSelectedRoom] = useState<'all' | RoomId>('all');
  const [query, setQuery] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);

  const [newName, setNewName] = useState('');
  const [newRoom, setNewRoom] = useState<RoomId>('studio');
  const [newCategory, setNewCategory] = useState<DeviceCategory>('outlet');
  const [newWatts, setNewWatts] = useState('65');
  const [submitting, setSubmitting] = useState(false);

  // Local slider values avoid flooding PATCH calls on every pixel drag.
  const [draftBrightness, setDraftBrightness] = useState<Record<string, number>>({});
  const debounceTimers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

  const roomMap = useMemo(() => {
    const map = new Map<RoomId, string>();
    for (const r of rooms) {
      map.set(r.id, r.label);
    }
    return map;
  }, [rooms]);

  const filteredDevices = useMemo(() => {
    const q = query.trim().toLowerCase();
    return devices.filter((device) => {
      if (selectedRoom !== 'all' && device.room !== selectedRoom) {
        return false;
      }
      if (!q) {
        return true;
      }
      const roomLabel = roomMap.get(device.room)?.toLowerCase() ?? '';
      return (
        device.name.toLowerCase().includes(q) ||
        device.category.toLowerCase().includes(q) ||
        roomLabel.includes(q)
      );
    });
  }, [devices, selectedRoom, query, roomMap]);

  function handleBrightnessInput(deviceId: string, value: number) {
    setDraftBrightness((prev) => ({ ...prev, [deviceId]: value }));
    if (debounceTimers.current[deviceId]) {
      clearTimeout(debounceTimers.current[deviceId]);
    }
    debounceTimers.current[deviceId] = setTimeout(() => {
      void onUpdateDevice(deviceId, { brightness: value, isOn: true }).finally(() => {
        setDraftBrightness((prev) => {
          const copy = { ...prev };
          delete copy[deviceId];
          return copy;
        });
      });
    }, 180);
  }

  async function handleCreateSubmit(event: React.FormEvent) {
    event.preventDefault();
    const rated = Number(newWatts);
    if (!newName.trim() || !Number.isFinite(rated) || rated < 1) {
      return;
    }
    setSubmitting(true);
    try {
      await onAddDevice({
        name: newName.trim(),
        room: newRoom,
        category: newCategory,
        ratedWatts: rated,
        standbyWatts: 1.0,
        isOn: false,
      });
      setNewName('');
      setNewWatts('65');
      setShowAddForm(false);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Quick-load save state strip */}
      <section
        aria-label="Quick save states"
        className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4 sm:flex-row sm:items-center sm:justify-between"
      >
        <div className="flex items-center gap-2 text-sm text-muted">
          <Bookmark className="h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
          <span className="font-medium text-ink">Quick Save States</span>
          <span className="hidden text-muted md:inline">· Instant whole-home restore</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {saveStates.slice(0, 4).map((slot) => {
            const busy = busyIds.has(slot.id);
            return (
              <button
                key={slot.id}
                type="button"
                disabled={busy}
                onClick={() => void onApplyState(slot.id)}
                className="inline-flex min-h-10 items-center gap-2 whitespace-nowrap rounded-md border border-border bg-canvas px-3 text-sm font-medium text-ink transition-colors hover:border-accent hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 disabled:opacity-50"
              >
                <span className="font-mono text-xs text-muted">S{slot.slot}</span>
                <span>{slot.name}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={onOpenSaveStates}
            className="inline-flex min-h-10 items-center whitespace-nowrap rounded-md px-3 text-sm font-medium text-accent hover:bg-accent-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
          >
            Manage Slots
          </button>
        </div>
      </section>

      {/* Filter bar */}
      <section className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div
          role="tablist"
          aria-label="Filter devices by room"
          className="flex items-center gap-1.5 overflow-x-auto pb-1 lg:pb-0"
        >
          <button
            type="button"
            role="tab"
            aria-selected={selectedRoom === 'all'}
            onClick={() => setSelectedRoom('all')}
            className={`inline-flex min-h-10 items-center gap-2 whitespace-nowrap rounded-md border px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 ${
              selectedRoom === 'all'
                ? 'border-accent bg-accent text-white'
                : 'border-border bg-surface text-muted hover:text-ink'
            }`}
          >
            <span>All Rooms</span>
            <span
              className={`font-mono text-xs ${
                selectedRoom === 'all' ? 'text-blue-100' : 'text-muted'
              }`}
            >
              {devices.length}
            </span>
          </button>

          {rooms.map((room) => {
            const count = devices.filter((d) => d.room === room.id).length;
            const active = selectedRoom === room.id;
            return (
              <button
                key={room.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedRoom(room.id)}
                className={`inline-flex min-h-10 items-center gap-2 whitespace-nowrap rounded-md border px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 ${
                  active
                    ? 'border-accent bg-accent text-white'
                    : 'border-border bg-surface text-muted hover:text-ink'
                }`}
              >
                <span>{room.label}</span>
                <span className={`font-mono text-xs ${active ? 'text-blue-100' : 'text-muted'}`}>
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <div className="relative flex-1 sm:w-64 sm:flex-none">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
              aria-hidden="true"
            />
            <input
              ref={searchInputRef}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter devices (press /)"
              aria-label="Filter devices"
              className="min-h-10 w-full rounded-md border border-border bg-surface pl-9 pr-3 text-sm text-ink placeholder:text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
            />
          </div>
          <button
            type="button"
            onClick={() => setShowAddForm((open) => !open)}
            className="inline-flex min-h-10 items-center gap-1.5 whitespace-nowrap rounded-md border border-accent bg-accent px-3.5 text-sm font-medium text-white transition-colors hover:bg-accent-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
          >
            {showAddForm ? (
              <>
                <X className="h-4 w-4" aria-hidden="true" />
                <span>Close</span>
              </>
            ) : (
              <>
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Add Device</span>
              </>
            )}
          </button>
        </div>
      </section>

      {/* Inline Add Device panel */}
      {showAddForm && (
        <form
          onSubmit={handleCreateSubmit}
          className="grid grid-cols-1 gap-3 rounded-lg border border-border bg-surface p-4 sm:grid-cols-2 lg:grid-cols-5"
        >
          <div className="flex flex-col gap-1 lg:col-span-2">
            <label htmlFor="new-device-name" className="text-xs font-medium text-muted">
              Device Name
            </label>
            <input
              id="new-device-name"
              type="text"
              required
              minLength={2}
              maxLength={48}
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="e.g. Bench Soldering Outlet"
              className="min-h-10 rounded-md border border-border bg-canvas px-3 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            />
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="new-device-room" className="text-xs font-medium text-muted">
              Room
            </label>
            <select
              id="new-device-room"
              value={newRoom}
              onChange={(e) => setNewRoom(e.target.value as RoomId)}
              className="min-h-10 rounded-md border border-border bg-canvas px-3 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              {rooms.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="new-device-cat" className="text-xs font-medium text-muted">
              Category
            </label>
            <select
              id="new-device-cat"
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value as DeviceCategory)}
              className="min-h-10 rounded-md border border-border bg-canvas px-3 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <option value="lighting">Lighting</option>
              <option value="climate">Climate</option>
              <option value="outlet">Smart Outlet</option>
              <option value="media">Media & Audio</option>
              <option value="security">Security</option>
            </select>
          </div>

          <div className="flex items-end gap-2">
            <div className="flex flex-1 flex-col gap-1">
              <label htmlFor="new-device-watts" className="text-xs font-medium text-muted">
                Rated (W)
              </label>
              <input
                id="new-device-watts"
                type="number"
                required
                min={1}
                max={3500}
                value={newWatts}
                onChange={(e) => setNewWatts(e.target.value)}
                className="min-h-10 w-full rounded-md border border-border bg-canvas px-3 font-mono text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              />
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex min-h-10 items-center whitespace-nowrap rounded-md bg-accent px-4 text-sm font-medium text-white hover:bg-accent-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 disabled:opacity-50"
            >
              {submitting ? 'Saving...' : 'Save'}
            </button>
          </div>
        </form>
      )}

      {/* Device grid */}
      {filteredDevices.length === 0 ? (
        <div className="rounded-lg border border-border bg-surface p-8 text-center text-sm text-muted">
          No devices match the current room or filter.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filteredDevices.map((device) => {
            const busy = busyIds.has(device.id);
            const brightnessVal = draftBrightness[device.id] ?? device.brightness ?? 80;

            return (
              <article
                key={device.id}
                className={`flex flex-col justify-between rounded-lg border bg-surface p-4 transition-colors ${
                  device.isOn
                    ? 'border-border border-l-4 border-l-accent'
                    : 'border-border'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2">
                      <CategoryGlyph category={device.category} />
                      <h2 className="truncate text-base font-semibold text-ink">{device.name}</h2>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted">
                      <span>{roomMap.get(device.room) ?? device.room}</span>
                      <span>·</span>
                      <span className="font-mono">{device.currentWatts.toFixed(1)} W</span>
                      {device.category === 'climate' && device.temperatureC !== undefined && (
                        <>
                          <span>·</span>
                          <span className="font-mono">{device.temperatureC.toFixed(1)}°C</span>
                        </>
                      )}
                    </div>
                  </div>

                  {device.category === 'security' ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void onUpdateDevice(device.id, { locked: !device.locked })}
                      aria-label={device.locked ? `Unlock ${device.name}` : `Lock ${device.name}`}
                      className={`inline-flex min-h-10 min-w-10 items-center gap-1.5 whitespace-nowrap rounded-md border px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 disabled:opacity-50 ${
                        device.locked
                          ? 'border-accent bg-accent text-white hover:bg-accent-hover'
                          : 'border-amber-600 bg-amber-50 text-amber-800 hover:bg-amber-100'
                      }`}
                    >
                      {device.locked ? (
                        <>
                          <Lock className="h-4 w-4" aria-hidden="true" />
                          <span>Locked</span>
                        </>
                      ) : (
                        <>
                          <LockOpen className="h-4 w-4" aria-hidden="true" />
                          <span>Unlocked</span>
                        </>
                      )}
                    </button>
                  ) : (
                    <button
                      type="button"
                      role="switch"
                      aria-checked={device.isOn}
                      aria-label={`Toggle ${device.name}`}
                      disabled={busy}
                      onClick={() => void onUpdateDevice(device.id, { isOn: !device.isOn })}
                      className={`inline-flex min-h-10 min-w-[74px] items-center justify-center gap-1.5 whitespace-nowrap rounded-md border px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 disabled:opacity-50 ${
                        device.isOn
                          ? 'border-accent bg-accent text-white hover:bg-accent-hover'
                          : 'border-border bg-canvas text-muted hover:border-ink/30 hover:text-ink'
                      }`}
                    >
                      <Power className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{device.isOn ? 'On' : 'Off'}</span>
                    </button>
                  )}
                </div>

                {/* Direct inline control body */}
                <div className="mt-4 border-t border-border pt-3">
                  {device.category === 'lighting' && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-xs">
                        <label htmlFor={`bright-${device.id}`} className="text-muted">
                          Brightness
                        </label>
                        <span className="font-mono text-ink">
                          {device.isOn ? `${brightnessVal}%` : 'Standby'}
                        </span>
                      </div>
                      <input
                        id={`bright-${device.id}`}
                        type="range"
                        min={5}
                        max={100}
                        step={5}
                        value={brightnessVal}
                        onChange={(e) => handleBrightnessInput(device.id, Number(e.target.value))}
                        className="deck-slider w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
                      />
                    </div>
                  )}

                  {device.category === 'climate' && (
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={busy || (device.targetTempC ?? 21) <= 16}
                          aria-label={`Decrease ${device.name} setpoint`}
                          onClick={() =>
                            void onUpdateDevice(device.id, {
                              targetTempC: Math.max(16, (device.targetTempC ?? 21) - 0.5),
                              isOn: true,
                            })
                          }
                          className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-border bg-canvas text-ink hover:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-40"
                        >
                          <Minus className="h-4 w-4" aria-hidden="true" />
                        </button>
                        <div className="min-w-[64px] text-center">
                          <div className="font-mono text-sm font-semibold text-ink">
                            {(device.targetTempC ?? 21).toFixed(1)}°C
                          </div>
                          <div className="text-[11px] text-muted">Target</div>
                        </div>
                        <button
                          type="button"
                          disabled={busy || (device.targetTempC ?? 21) >= 30}
                          aria-label={`Increase ${device.name} setpoint`}
                          onClick={() =>
                            void onUpdateDevice(device.id, {
                              targetTempC: Math.min(30, (device.targetTempC ?? 21) + 0.5),
                              isOn: true,
                            })
                          }
                          className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-border bg-canvas text-ink hover:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-40"
                        >
                          <Plus className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>

                      <div className="flex items-center gap-1" role="group" aria-label="Fan speed">
                        <Fan className="mr-1 h-3.5 w-3.5 text-muted" aria-hidden="true" />
                        {([1, 2, 3] as const).map((level) => {
                          const selected = device.isOn && device.fanSpeed === level;
                          return (
                            <button
                              key={level}
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                void onUpdateDevice(device.id, { fanSpeed: level, isOn: true })
                              }
                              className={`inline-flex h-10 w-10 items-center justify-center rounded-md border font-mono text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                                selected
                                  ? 'border-accent bg-accent text-white'
                                  : 'border-border bg-canvas text-muted hover:text-ink'
                              }`}
                            >
                              {level}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {(device.category === 'outlet' ||
                    device.category === 'media' ||
                    device.category === 'security') && (
                    <div className="flex items-center justify-between text-xs text-muted">
                      <span className="font-mono">
                        Rated {device.ratedWatts} W · Idle {device.standbyWatts} W
                      </span>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void onDeleteDevice(device.id)}
                        aria-label={`Remove ${device.name}`}
                        className="inline-flex h-10 w-10 items-center justify-center rounded-md text-muted hover:bg-canvas hover:text-red-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
