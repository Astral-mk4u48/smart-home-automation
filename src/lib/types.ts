export type RoomId = 'living-room' | 'studio' | 'kitchen' | 'bedroom' | 'entryway';

export type DeviceCategory = 'lighting' | 'climate' | 'outlet' | 'security' | 'media';

export interface RoomMeta {
  id: RoomId;
  label: string;
  floor: string;
}

export interface Device {
  id: string;
  name: string;
  room: RoomId;
  category: DeviceCategory;
  online: boolean;
  isOn: boolean;
  ratedWatts: number;
  standbyWatts: number;
  currentWatts: number;
  brightness?: number;
  temperatureC?: number;
  targetTempC?: number;
  fanSpeed?: 1 | 2 | 3;
  locked?: boolean;
  lastChangedAt: string;
}

export type AutomationTrigger =
  | { type: 'total_power_gt'; watts: number }
  | { type: 'device_turned_on'; deviceId: string }
  | { type: 'device_turned_off'; deviceId: string }
  | { type: 'room_temp_gt'; room: RoomId; celsius: number };

export type AutomationAction =
  | { type: 'set_device_power'; deviceId: string; isOn: boolean }
  | { type: 'set_brightness'; deviceId: string; brightness: number }
  | { type: 'set_target_temp'; deviceId: string; targetTempC: number }
  | { type: 'apply_save_state'; stateId: string };

export interface AutomationRule {
  id: string;
  name: string;
  enabled: boolean;
  trigger: AutomationTrigger;
  action: AutomationAction;
  fireCount: number;
  lastFiredAt: string | null;
  createdAt: string;
}

export interface DeviceStateCapture {
  isOn: boolean;
  brightness?: number;
  targetTempC?: number;
  fanSpeed?: 1 | 2 | 3;
  locked?: boolean;
}

export interface SaveState {
  id: string;
  slot: number;
  name: string;
  description: string;
  createdAt: string;
  deviceStates: Record<string, DeviceStateCapture>;
}

export interface ActivityEvent {
  id: string;
  timestamp: string;
  source: 'user' | 'automation' | 'state';
  message: string;
  deltaWatts: number;
}

export interface HomeState {
  devices: Device[];
  rules: AutomationRule[];
  saveStates: SaveState[];
  events: ActivityEvent[];
  energyRateUsd: number;
  updatedAt: string;
}

export type EnergyRange = '24h' | '7d' | '30d';

export interface EnergyPoint {
  label: string;
  kwh: number;
  peakWatts: number;
  costUsd: number;
}

export interface EnergyBreakdownItem {
  key: string;
  label: string;
  watts: number;
  dailyKwh: number;
  sharePct: number;
}

export interface EnergySummary {
  range: EnergyRange;
  currentWatts: number;
  totalKwh: number;
  peakWatts: number;
  estimatedCostUsd: number;
  projectedMonthlyUsd: number;
  energyRateUsd: number;
  series: EnergyPoint[];
  byRoom: EnergyBreakdownItem[];
  byCategory: EnergyBreakdownItem[];
}

export interface DashboardPayload {
  rooms: RoomMeta[];
  devices: Device[];
  rules: AutomationRule[];
  saveStates: SaveState[];
  events: ActivityEvent[];
  energy: EnergySummary;
  storeMode: 'redis' | 'memory';
  updatedAt: string;
}
