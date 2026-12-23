'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Activity, Bookmark, Keyboard, SlidersHorizontal, X, Zap } from 'lucide-react';
import type {
  AutomationAction,
  AutomationTrigger,
  DashboardPayload,
  Device,
  DeviceCategory,
  EnergyRange,
  RoomId,
} from '@/lib/types';
import { AutomationsPanel } from './AutomationsPanel';
import { ControlDeck } from './ControlDeck';
import { EnergyMonitor } from './EnergyMonitor';
import { SaveStatesPanel } from './SaveStatesPanel';

type ViewId = 'deck' | 'energy' | 'automations' | 'states';

const NAV_ITEMS: { id: ViewId; label: string; keyHint: string }[] = [
  { id: 'deck', label: 'Control Deck', keyHint: '1' },
  { id: 'energy', label: 'Energy', keyHint: '2' },
  { id: 'automations', label: 'Automations', keyHint: '3' },
  { id: 'states', label: 'Save States', keyHint: '4' },
];

export function HomeDashboard({ initialData }: { initialData: DashboardPayload }) {
  const [data, setData] = useState<DashboardPayload>(initialData);
  const [view, setView] = useState<ViewId>('deck');
  const [energyRange, setEnergyRange] = useState<EnergyRange>('24h');
  const [busyIds, setBusyIds] = useState<Set<string>>(new Set());
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'info' | 'error'; text: string } | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const flashNotice = useCallback((kind: 'info' | 'error', text: string) => {
    setNotice({ kind, text });
  }, []);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 4200);
    return () => clearTimeout(timer);
  }, [notice]);

  // Direct keyboard navigation mirrors console frontends: 1-4 switch views, / focuses filter.
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if (event.key === 'Escape') {
        setShowShortcuts(false);
        return;
      }

      if (isTyping || event.metaKey || event.ctrlKey || event.altKey) {
        return;
      }

      if (event.key === '1') setView('deck');
      else if (event.key === '2') setView('energy');
      else if (event.key === '3') setView('automations');
      else if (event.key === '4') setView('states');
      else if (event.key === '?') {
        event.preventDefault();
        setShowShortcuts((open) => !open);
      } else if (event.key === '/') {
        event.preventDefault();
        setView('deck');
        setTimeout(() => searchInputRef.current?.focus(), 0);
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const withBusy = useCallback(async (id: string, work: () => Promise<void>) => {
    setBusyIds((prev) => {
      const next = new Set(prev);
      next.add(id);
      return next;
    });
    try {
      await work();
    } finally {
      setBusyIds((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
  }, []);

  async function refreshRange(range: EnergyRange) {
    setEnergyRange(range);
    const res = await fetch(`/api/dashboard?range=${range}`);
    if (!res.ok) {
      flashNotice('error', 'Failed to refresh energy telemetry.');
      return;
    }
    const payload = (await res.json()) as DashboardPayload;
    setData(payload);
  }

  async function handleUpdateDevice(
    deviceId: string,
    patch: Partial<Pick<Device, 'isOn' | 'brightness' | 'targetTempC' | 'fanSpeed' | 'locked'>>,
  ) {
    await withBusy(deviceId, async () => {
      const res = await fetch(`/api/devices/${deviceId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      if (!res.ok) {
        flashNotice('error', 'Could not update device state.');
        return;
      }
      const body = (await res.json()) as {
        dashboard: DashboardPayload;
        triggeredAutomations?: { ruleName: string; summary: string }[];
      };
      setData(body.dashboard);
      if (body.triggeredAutomations && body.triggeredAutomations.length > 0) {
        const first = body.triggeredAutomations[0]!;
        flashNotice('info', `Rule fired · ${first.ruleName} (${first.summary})`);
      }
    });
  }

  async function handleAddDevice(payload: {
    name: string;
    room: RoomId;
    category: DeviceCategory;
    ratedWatts: number;
    standbyWatts: number;
    isOn: boolean;
  }) {
    const res = await fetch('/api/devices', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      flashNotice('error', 'Invalid device specification.');
      return;
    }
    const body = (await res.json()) as { device: Device; dashboard: DashboardPayload };
    setData(body.dashboard);
    flashNotice('info', `Added ${body.device.name} to control deck.`);
  }

  async function handleDeleteDevice(deviceId: string) {
    await withBusy(deviceId, async () => {
      const res = await fetch(`/api/devices/${deviceId}`, { method: 'DELETE' });
      if (!res.ok) {
        flashNotice('error', 'Could not remove device.');
        return;
      }
      const body = (await res.json()) as { dashboard: DashboardPayload };
      setData(body.dashboard);
      flashNotice('info', 'Removed device from deck.');
    });
  }

  async function handleApplyState(stateId: string) {
    await withBusy(stateId, async () => {
      const res = await fetch(`/api/states/${stateId}/apply`, { method: 'POST' });
      if (!res.ok) {
        flashNotice('error', 'Could not load save state.');
        return;
      }
      const body = (await res.json()) as {
        applied: { name: string; slot: number };
        deltaWatts: number;
        dashboard: DashboardPayload;
      };
      setData(body.dashboard);
      const deltaLabel =
        body.deltaWatts === 0
          ? 'no load delta'
          : `${body.deltaWatts > 0 ? `+${body.deltaWatts}` : body.deltaWatts} W`;
      flashNotice('info', `Loaded Slot ${body.applied.slot} · ${body.applied.name} (${deltaLabel})`);
    });
  }

  async function handleCaptureState(payload: { name: string; description: string }) {
    const res = await fetch('/api/states', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      flashNotice('error', 'Could not capture save state.');
      return;
    }
    const body = (await res.json()) as {
      saveState: { slot: number; name: string };
      dashboard: DashboardPayload;
    };
    setData(body.dashboard);
    flashNotice('info', `Captured Slot ${body.saveState.slot} · ${body.saveState.name}`);
  }

  async function handleDeleteState(stateId: string) {
    await withBusy(stateId, async () => {
      const res = await fetch(`/api/states/${stateId}`, { method: 'DELETE' });
      if (!res.ok) {
        flashNotice('error', 'Could not delete save state.');
        return;
      }
      const body = (await res.json()) as { dashboard: DashboardPayload };
      setData(body.dashboard);
      flashNotice('info', 'Removed save state slot.');
    });
  }

  async function handleUpdateTariff(energyRateUsd: number) {
    const res = await fetch('/api/energy', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ energyRateUsd }),
    });
    if (!res.ok) {
      flashNotice('error', 'Invalid electricity tariff.');
      return;
    }
    const body = (await res.json()) as { dashboard: DashboardPayload };
    setData(body.dashboard);
    flashNotice('info', `Updated tariff to $${energyRateUsd.toFixed(2)}/kWh.`);
  }

  async function handleCreateRule(payload: {
    name: string;
    enabled: boolean;
    trigger: AutomationTrigger;
    action: AutomationAction;
  }) {
    const res = await fetch('/api/automations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      flashNotice('error', 'Could not create automation rule.');
      return;
    }
    const body = (await res.json()) as { dashboard: DashboardPayload };
    setData(body.dashboard);
    flashNotice('info', `Added rule "${payload.name}".`);
  }

  async function handleToggleRule(ruleId: string, enabled: boolean) {
    await withBusy(ruleId, async () => {
      const res = await fetch(`/api/automations/${ruleId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled }),
      });
      if (!res.ok) {
        flashNotice('error', 'Could not update rule.');
        return;
      }
      const body = (await res.json()) as { dashboard: DashboardPayload };
      setData(body.dashboard);
    });
  }

  async function handleRunRule(ruleId: string) {
    await withBusy(ruleId, async () => {
      const res = await fetch(`/api/automations/${ruleId}/run`, { method: 'POST' });
      if (!res.ok) {
        flashNotice('error', 'Rule execution failed.');
        return;
      }
      const body = (await res.json()) as {
        execution: { summary: string };
        dashboard: DashboardPayload;
      };
      setData(body.dashboard);
      flashNotice('info', `Executed rule: ${body.execution.summary}`);
    });
  }

  async function handleResetDeck() {
    await withBusy('reset-deck', async () => {
      const res = await fetch('/api/reset', { method: 'POST' });
      if (!res.ok) {
        flashNotice('error', 'Could not reset home deck state.');
        return;
      }
      const body = (await res.json()) as { dashboard: DashboardPayload };
      setData(body.dashboard);
      flashNotice('info', 'Restored default 12-node deck configuration.');
    });
  }

  async function handleDeleteRule(ruleId: string) {
    await withBusy(ruleId, async () => {
      const res = await fetch(`/api/automations/${ruleId}`, { method: 'DELETE' });
      if (!res.ok) {
        flashNotice('error', 'Could not delete rule.');
        return;
      }
      const body = (await res.json()) as { dashboard: DashboardPayload };
      setData(body.dashboard);
      flashNotice('info', 'Removed automation rule.');
    });
  }

  const activeDevices = data.devices.filter((d) => d.isOn).length;
  const activeRules = data.rules.filter((r) => r.enabled).length;

  function renderNavIcon(id: ViewId) {
    const cls = 'h-4 w-4 shrink-0';
    switch (id) {
      case 'deck':
        return <SlidersHorizontal className={cls} aria-hidden="true" />;
      case 'energy':
        return <Zap className={cls} aria-hidden="true" />;
      case 'automations':
        return <Activity className={cls} aria-hidden="true" />;
      case 'states':
        return <Bookmark className={cls} aria-hidden="true" />;
    }
  }

  return (
    <div className="min-h-[100svh] bg-canvas text-ink">
      <header className="sticky top-0 z-20 border-b border-border bg-surface">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-3 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <span className="h-3 w-3 rounded-sm bg-accent" aria-hidden="true" />
              <h1 className="text-lg font-bold tracking-tight text-ink">HomeDeck</h1>
              <span className="hidden rounded border border-border bg-canvas px-2 py-0.5 font-mono text-xs text-muted sm:inline">
                {data.storeMode === 'redis' ? 'redis' : 'local'}
              </span>
            </div>

            <div className="flex items-center gap-3 font-mono text-xs text-muted lg:hidden">
              <span className="font-semibold text-ink">
                {data.energy.currentWatts.toFixed(0)} W
              </span>
              <span>
                {activeDevices}/{data.devices.length} on
              </span>
            </div>
          </div>

          <nav aria-label="Primary sections" className="flex items-center gap-1 overflow-x-auto">
            {NAV_ITEMS.map((item) => {
              const selected = view === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setView(item.id)}
                  className={`inline-flex min-h-10 items-center gap-2 whitespace-nowrap rounded-md px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 ${
                    selected
                      ? 'bg-accent text-white'
                      : 'text-muted hover:bg-canvas hover:text-ink'
                  }`}
                >
                  {renderNavIcon(item.id)}
                  <span>{item.label}</span>
                  <kbd
                    className={`hidden rounded border px-1 font-mono text-[10px] sm:inline ${
                      selected
                        ? 'border-blue-300/40 text-blue-100'
                        : 'border-border bg-canvas text-muted'
                    }`}
                  >
                    {item.keyHint}
                  </kbd>
                </button>
              );
            })}
          </nav>

          <div className="hidden items-center gap-4 font-mono text-xs text-muted lg:flex">
            <div>
              <span className="text-ink font-semibold">
                {data.energy.currentWatts.toFixed(1)} W
              </span>{' '}
              live
            </div>
            <span aria-hidden="true">·</span>
            <div>
              <span className="text-ink font-semibold">{activeDevices}</span>/{data.devices.length}{' '}
              on
            </div>
            <span aria-hidden="true">·</span>
            <div>
              <span className="text-ink font-semibold">{activeRules}</span> rules
            </div>
            <button
              type="button"
              onClick={() => setShowShortcuts(true)}
              aria-label="Open keyboard shortcuts"
              className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-border bg-canvas text-muted hover:border-accent hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <Keyboard className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {notice && (
          <div
            role="status"
            aria-live="polite"
            className={`mb-5 flex items-center justify-between rounded-md border px-4 py-2.5 text-sm ${
              notice.kind === 'error'
                ? 'border-red-300 bg-red-50 text-red-800'
                : 'border-accent/30 bg-accent-subtle text-accent'
            }`}
          >
            <span>{notice.text}</span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="ml-4 font-mono text-xs underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              Dismiss
            </button>
          </div>
        )}

        {view === 'deck' && (
          <ControlDeck
            rooms={data.rooms}
            devices={data.devices}
            saveStates={data.saveStates}
            busyIds={busyIds}
            searchInputRef={searchInputRef}
            onUpdateDevice={handleUpdateDevice}
            onAddDevice={handleAddDevice}
            onDeleteDevice={handleDeleteDevice}
            onApplyState={handleApplyState}
            onOpenSaveStates={() => setView('states')}
          />
        )}

        {view === 'energy' && (
          <EnergyMonitor
            energy={data.energy}
            devices={data.devices}
            range={energyRange}
            busyIds={busyIds}
            onChangeRange={refreshRange}
            onUpdateTariff={handleUpdateTariff}
            onToggleDevice={(id, isOn) => handleUpdateDevice(id, { isOn })}
          />
        )}

        {view === 'automations' && (
          <AutomationsPanel
            rules={data.rules}
            devices={data.devices}
            rooms={data.rooms}
            saveStates={data.saveStates}
            events={data.events}
            busyIds={busyIds}
            onCreateRule={handleCreateRule}
            onToggleRule={handleToggleRule}
            onRunRule={handleRunRule}
            onDeleteRule={handleDeleteRule}
          />
        )}

        {view === 'states' && (
          <SaveStatesPanel
            saveStates={data.saveStates}
            devices={data.devices}
            busyIds={busyIds}
            onApplyState={handleApplyState}
            onCaptureState={handleCaptureState}
            onDeleteState={handleDeleteState}
            onResetDeck={handleResetDeck}
          />
        )}
      </main>

      {showShortcuts && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Keyboard shortcuts"
          className="fixed inset-0 z-30 flex items-center justify-center bg-ink/30 p-4"
          onClick={() => setShowShortcuts(false)}
        >
          <div
            className="w-full max-w-md rounded-lg border border-border bg-surface p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h2 className="text-base font-semibold text-ink">Keyboard Navigation</h2>
              <button
                type="button"
                onClick={() => setShowShortcuts(false)}
                aria-label="Close shortcuts dialog"
                className="inline-flex h-10 w-10 items-center justify-center rounded-md text-muted hover:bg-canvas hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <dl className="mt-4 divide-y divide-border text-sm">
              {[
                ['1', 'Switch to Control Deck'],
                ['2', 'Switch to Energy Monitor'],
                ['3', 'Switch to Automations'],
                ['4', 'Switch to Save States'],
                ['/', 'Focus device filter'],
                ['?', 'Toggle this shortcut reference'],
                ['Esc', 'Close dialog'],
              ].map(([key, desc]) => (
                <div key={key} className="flex items-center justify-between py-2">
                  <dt className="text-muted">{desc}</dt>
                  <dd>
                    <kbd className="rounded border border-border bg-canvas px-2 py-0.5 font-mono text-xs text-ink">
                      {key}
                    </kbd>
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      )}
    </div>
  );
}
