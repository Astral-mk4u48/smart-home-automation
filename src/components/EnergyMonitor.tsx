'use client';

import { useState } from 'react';
import { Power } from 'lucide-react';
import type { Device, EnergyRange, EnergySummary } from '@/lib/types';

interface EnergyMonitorProps {
  energy: EnergySummary;
  devices: Device[];
  range: EnergyRange;
  busyIds: Set<string>;
  onChangeRange: (range: EnergyRange) => Promise<void>;
  onUpdateTariff: (rateUsd: number) => Promise<void>;
  onToggleDevice: (deviceId: string, isOn: boolean) => Promise<void>;
}

const RANGES: { id: EnergyRange; label: string }[] = [
  { id: '24h', label: '24 Hours' },
  { id: '7d', label: '7 Days' },
  { id: '30d', label: '30 Days' },
];

export function EnergyMonitor({
  energy,
  devices,
  range,
  busyIds,
  onChangeRange,
  onUpdateTariff,
  onToggleDevice,
}: EnergyMonitorProps) {
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const [tariffInput, setTariffInput] = useState(energy.energyRateUsd.toFixed(2));
  const [savingTariff, setSavingTariff] = useState(false);

  const maxKwh = Math.max(0.1, ...energy.series.map((p) => p.kwh));
  const activePoint =
    hoveredIndex !== null && energy.series[hoveredIndex]
      ? energy.series[hoveredIndex]
      : energy.series[energy.series.length - 1];

  const sortedConsumers = [...devices].sort((a, b) => b.currentWatts - a.currentWatts);

  async function handleTariffSubmit(e: React.FormEvent) {
    e.preventDefault();
    const parsed = Number(tariffInput);
    if (!Number.isFinite(parsed) || parsed < 0.02 || parsed > 1.5) {
      return;
    }
    setSavingTariff(true);
    try {
      await onUpdateTariff(parsed);
    } finally {
      setSavingTariff(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Compact telemetry summary + controls */}
      <section className="rounded-lg border border-border bg-surface p-4 sm:p-5">
        <div className="flex flex-col gap-4 border-b border-border pb-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 sm:gap-6">
            <div>
              <div className="text-xs text-muted">Live Load</div>
              <div className="mt-0.5 font-mono text-xl font-semibold text-ink">
                {energy.currentWatts.toFixed(1)} W
              </div>
            </div>
            <div>
              <div className="text-xs text-muted">Window Total</div>
              <div className="mt-0.5 font-mono text-xl font-semibold text-ink">
                {energy.totalKwh.toFixed(2)} kWh
              </div>
            </div>
            <div>
              <div className="text-xs text-muted">Peak Demand</div>
              <div className="mt-0.5 font-mono text-xl font-semibold text-ink">
                {energy.peakWatts.toFixed(0)} W
              </div>
            </div>
            <div>
              <div className="text-xs text-muted">30-Day Run Rate</div>
              <div className="mt-0.5 font-mono text-xl font-semibold text-ink">
                ${energy.projectedMonthlyUsd.toFixed(2)}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div role="group" aria-label="Energy time range" className="flex items-center gap-1">
              {RANGES.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => void onChangeRange(item.id)}
                  className={`inline-flex min-h-10 items-center whitespace-nowrap rounded-md border px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 ${
                    range === item.id
                      ? 'border-accent bg-accent text-white'
                      : 'border-border bg-canvas text-muted hover:text-ink'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <form onSubmit={handleTariffSubmit} className="flex items-center gap-1.5">
              <label htmlFor="tariff-rate" className="text-xs text-muted whitespace-nowrap">
                $/kWh
              </label>
              <input
                id="tariff-rate"
                type="number"
                step="0.01"
                min="0.02"
                max="1.50"
                value={tariffInput}
                onChange={(e) => setTariffInput(e.target.value)}
                className="min-h-10 w-20 rounded-md border border-border bg-canvas px-2 font-mono text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              />
              <button
                type="submit"
                disabled={savingTariff}
                className="inline-flex min-h-10 items-center whitespace-nowrap rounded-md border border-border bg-canvas px-3 text-sm font-medium text-ink hover:border-accent hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-50"
              >
                Apply
              </button>
            </form>
          </div>
        </div>

        {/* Chart inspection bar */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
          <span>Consumption profile ({range}) · Hover or focus any bar to inspect</span>
          {activePoint && (
            <span className="font-mono text-ink">
              {activePoint.label} · {activePoint.kwh.toFixed(2)} kWh · Peak{' '}
              {activePoint.peakWatts.toFixed(0)} W · ${activePoint.costUsd.toFixed(2)}
            </span>
          )}
        </div>

        {/* Crisp SVG Bar Chart */}
        <div className="mt-3 w-full overflow-x-auto">
          <svg
            viewBox="0 0 720 220"
            role="img"
            aria-label={`Energy consumption chart for ${range}`}
            className="h-56 w-full min-w-[320px]"
          >
            {[0.25, 0.5, 0.75, 1].map((step) => {
              const y = 185 - step * 155;
              const val = (maxKwh * step).toFixed(2);
              return (
                <g key={step}>
                  <line x1="48" y1={y} x2="710" y2={y} stroke="#E5E7EB" strokeWidth="1" />
                  <text
                    x="42"
                    y={y + 4}
                    textAnchor="end"
                    fill="#4B5563"
                    fontSize="10"
                    fontFamily="var(--font-jetbrains-mono), monospace"
                  >
                    {val}
                  </text>
                </g>
              );
            })}

            {energy.series.map((pt, idx) => {
              const count = energy.series.length;
              const chartWidth = 656;
              const slotWidth = chartWidth / count;
              const barWidth = Math.max(8, Math.min(34, slotWidth * 0.68));
              const x = 52 + idx * slotWidth + (slotWidth - barWidth) / 2;
              const barHeight = Math.max(4, (pt.kwh / maxKwh) * 155);
              const y = 185 - barHeight;
              const isHighlighted =
                hoveredIndex === idx || (hoveredIndex === null && idx === count - 1);
              const showTick =
                count <= 8 || idx === 0 || idx === count - 1 || idx % Math.ceil(count / 6) === 0;

              return (
                <g
                  key={pt.label}
                  tabIndex={0}
                  onMouseEnter={() => setHoveredIndex(idx)}
                  onMouseLeave={() => setHoveredIndex(null)}
                  onFocus={() => setHoveredIndex(idx)}
                  onBlur={() => setHoveredIndex(null)}
                  className="cursor-pointer outline-none"
                >
                  <rect
                    x={x}
                    y={y}
                    width={barWidth}
                    height={barHeight}
                    rx={2}
                    fill={isHighlighted ? '#0F4C81' : '#94A3B8'}
                  />
                  {showTick && (
                    <text
                      x={x + barWidth / 2}
                      y="206"
                      textAnchor="middle"
                      fill="#4B5563"
                      fontSize="10"
                      fontFamily="var(--font-jetbrains-mono), monospace"
                    >
                      {pt.label}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        </div>
      </section>

      {/* Breakdown by Room & Category */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section className="rounded-lg border border-border bg-surface p-4 sm:p-5">
          <h2 className="text-base font-semibold text-ink">Load by Room</h2>
          <div className="mt-4 space-y-3">
            {energy.byRoom.map((item) => (
              <div key={item.key} className="space-y-1">
                <div className="flex items-center justify-between text-sm">
                  <span className="font-medium text-ink">{item.label}</span>
                  <span className="font-mono text-xs text-muted">
                    {item.watts.toFixed(1)} W · {item.sharePct.toFixed(1)}%
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-canvas">
                  <div
                    className="h-full rounded-full bg-accent"
                    style={{ width: `${Math.min(100, item.sharePct)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-lg border border-border bg-surface p-4 sm:p-5">
          <h2 className="text-base font-semibold text-ink">Load by Category</h2>
          <div className="mt-4 space-y-3">
            {energy.byCategory.map((item) => (
              <div key={item.key} className="space-y-1">
                <div className="flex items-center justify-between text-sm">
                  <span className="font-medium text-ink">{item.label}</span>
                  <span className="font-mono text-xs text-muted">
                    {item.watts.toFixed(1)} W · {item.dailyKwh.toFixed(2)} kWh/d
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-canvas">
                  <div
                    className="h-full rounded-full bg-accent"
                    style={{ width: `${Math.min(100, item.sharePct)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Top Consumers table with inline shed action */}
      <section className="rounded-lg border border-border bg-surface">
        <div className="flex items-center justify-between border-b border-border px-4 py-3 sm:px-5">
          <h2 className="text-base font-semibold text-ink">Live Device Draw</h2>
          <span className="font-mono text-xs text-muted">Sorted by active wattage</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-border bg-canvas text-xs text-muted">
                <th className="px-4 py-2.5 font-medium">Device</th>
                <th className="px-4 py-2.5 font-medium">State</th>
                <th className="px-4 py-2.5 font-medium text-right">Current</th>
                <th className="px-4 py-2.5 font-medium text-right">Daily Est.</th>
                <th className="px-4 py-2.5 font-medium text-right">Direct Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {sortedConsumers.map((device) => {
                const dailyCost = ((device.currentWatts * 24) / 1000) * energy.energyRateUsd;
                const busy = busyIds.has(device.id);
                return (
                  <tr key={device.id} className="hover:bg-canvas/60">
                    <td className="px-4 py-2.5 font-medium text-ink">{device.name}</td>
                    <td className="px-4 py-2.5">
                      <span
                        className={`inline-flex items-center gap-1.5 font-mono text-xs ${
                          device.isOn ? 'text-emerald-700' : 'text-muted'
                        }`}
                      >
                        <span
                          className={`h-2 w-2 rounded-full ${
                            device.isOn ? 'bg-emerald-600' : 'bg-gray-300'
                          }`}
                        />
                        {device.isOn ? 'Active' : 'Standby'}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-ink">
                      {device.currentWatts.toFixed(1)} W
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-muted">
                      ${dailyCost.toFixed(2)}/d
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      {device.category !== 'security' && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void onToggleDevice(device.id, !device.isOn)}
                          className="inline-flex min-h-10 items-center gap-1.5 whitespace-nowrap rounded-md border border-border bg-canvas px-3 text-xs font-medium text-ink hover:border-accent hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-50"
                        >
                          <Power className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{device.isOn ? 'Cut Power' : 'Power On'}</span>
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
