import type {
  Device,
  DeviceCategory,
  EnergyBreakdownItem,
  EnergyPoint,
  EnergyRange,
  EnergySummary,
  RoomId,
  RoomMeta,
} from './types';

export const ROOMS: RoomMeta[] = [
  { id: 'living-room', label: 'Living Room', floor: 'Level 1' },
  { id: 'studio', label: 'Studio', floor: 'Level 2' },
  { id: 'kitchen', label: 'Kitchen', floor: 'Level 1' },
  { id: 'bedroom', label: 'Bedroom', floor: 'Level 2' },
  { id: 'entryway', label: 'Entryway', floor: 'Level 1' },
];

export const CATEGORY_LABELS: Record<DeviceCategory, string> = {
  lighting: 'Lighting',
  climate: 'Climate',
  outlet: 'Smart Outlets',
  security: 'Security',
  media: 'Media & Audio',
};

export function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function computeDeviceWatts(device: Omit<Device, 'currentWatts'>): number {
  if (!device.online) {
    return 0;
  }
  if (!device.isOn) {
    return round1(device.standbyWatts);
  }

  switch (device.category) {
    case 'lighting': {
      const level = (device.brightness ?? 100) / 100;
      return round1(device.standbyWatts + (device.ratedWatts - device.standbyWatts) * level);
    }
    case 'climate': {
      const speedFactor = device.fanSpeed ? 0.45 + device.fanSpeed * 0.18 : 1;
      const delta =
        device.temperatureC !== undefined && device.targetTempC !== undefined
          ? Math.abs(device.temperatureC - device.targetTempC)
          : 2;
      // Compressor load scales between 30% idle circulation and 100% peak delta
      const thermalFactor = Math.min(1, Math.max(0.3, delta / 4));
      return round1(device.standbyWatts + device.ratedWatts * speedFactor * thermalFactor);
    }
    case 'security': {
      return round1(device.ratedWatts);
    }
    default:
      return round1(device.ratedWatts);
  }
}

export function computeTotalWatts(devices: Device[]): number {
  return round1(devices.reduce((sum, d) => sum + d.currentWatts, 0));
}

export function computeRoomBreakdown(devices: Device[]): EnergyBreakdownItem[] {
  const totalWatts = computeTotalWatts(devices);

  return ROOMS.map((room) => {
    const watts = round1(
      devices.filter((d) => d.room === room.id).reduce((sum, d) => sum + d.currentWatts, 0),
    );
    return {
      key: room.id,
      label: room.label,
      watts,
      dailyKwh: round2((watts * 24) / 1000),
      sharePct: totalWatts > 0 ? round1((watts / totalWatts) * 100) : 0,
    };
  }).sort((a, b) => b.watts - a.watts);
}

export function computeCategoryBreakdown(devices: Device[]): EnergyBreakdownItem[] {
  const totalWatts = computeTotalWatts(devices);
  const categories = Object.keys(CATEGORY_LABELS) as DeviceCategory[];

  return categories
    .map((category) => {
      const watts = round1(
        devices.filter((d) => d.category === category).reduce((sum, d) => sum + d.currentWatts, 0),
      );
      return {
        key: category,
        label: CATEGORY_LABELS[category],
        watts,
        dailyKwh: round2((watts * 24) / 1000),
        sharePct: totalWatts > 0 ? round1((watts / totalWatts) * 100) : 0,
      };
    })
    .sort((a, b) => b.watts - a.watts);
}

// Deterministic diurnal load curve so charts stay anchored to live device wattage
const HOURLY_LOAD_FACTORS = [
  0.42, 0.38, 0.36, 0.35, 0.37, 0.44, 0.58, 0.76, 0.85, 0.79, 0.74, 0.72, 0.75, 0.78, 0.81, 0.86,
  0.94, 1.08, 1.18, 1.15, 1.04, 0.91, 0.72, 0.56,
];

const WEEKDAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const WEEKDAY_FACTORS = [0.94, 0.91, 0.96, 0.93, 1.02, 1.14, 1.09];

export function buildEnergySummary(
  devices: Device[],
  range: EnergyRange,
  energyRateUsd: number,
): EnergySummary {
  const currentWatts = computeTotalWatts(devices);
  const baselineWatts = Math.max(currentWatts, 180);
  const series: EnergyPoint[] = [];

  if (range === '24h') {
    for (let hour = 0; hour < 24; hour += 1) {
      const factor = HOURLY_LOAD_FACTORS[hour] ?? 0.7;
      // Anchor the last bucket to actual live load so toggling devices updates the chart immediately
      const watts = hour === 23 ? currentWatts : round1(baselineWatts * factor);
      const kwh = round2(watts / 1000);
      series.push({
        label: `${String(hour).padStart(2, '0')}:00`,
        kwh,
        peakWatts: round1(watts * 1.12),
        costUsd: round2(kwh * energyRateUsd),
      });
    }
  } else if (range === '7d') {
    for (let i = 0; i < 7; i += 1) {
      const factor = WEEKDAY_FACTORS[i] ?? 1;
      const avgWatts = i === 6 ? currentWatts : baselineWatts * factor * 0.78;
      const kwh = round2((avgWatts * 24) / 1000);
      series.push({
        label: WEEKDAY_LABELS[i] ?? `D${i + 1}`,
        kwh,
        peakWatts: round1(avgWatts * 1.38),
        costUsd: round2(kwh * energyRateUsd),
      });
    }
  } else {
    for (let day = 1; day <= 15; day += 1) {
      const wave = 0.86 + Math.sin(day * 0.75) * 0.14;
      const avgWatts = day === 15 ? currentWatts : baselineWatts * wave * 0.76;
      const kwh = round2((avgWatts * 48) / 1000);
      series.push({
        label: `D${String(day * 2).padStart(2, '0')}`,
        kwh,
        peakWatts: round1(avgWatts * 1.42),
        costUsd: round2(kwh * energyRateUsd),
      });
    }
  }

  const totalKwh = round2(series.reduce((sum, pt) => sum + pt.kwh, 0));
  const peakWatts = round1(Math.max(currentWatts, ...series.map((pt) => pt.peakWatts)));
  const estimatedCostUsd = round2(totalKwh * energyRateUsd);
  const projectedMonthlyUsd = round2(((currentWatts * 24 * 30) / 1000) * energyRateUsd);

  return {
    range,
    currentWatts,
    totalKwh,
    peakWatts,
    estimatedCostUsd,
    projectedMonthlyUsd,
    energyRateUsd,
    series,
    byRoom: computeRoomBreakdown(devices),
    byCategory: computeCategoryBreakdown(devices),
  };
}

export function getRoomLabel(room: RoomId): string {
  return ROOMS.find((r) => r.id === room)?.label ?? room;
}
