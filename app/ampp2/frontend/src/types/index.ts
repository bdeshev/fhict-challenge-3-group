export type User = {
  id: number;
  username: string;
  email: string;
  createdAt: string;
};

export type Profile = {
  username: string;
  email: string;
  profilePicture: string | null;
  createdAt: string;
};

export type PlantInformation = {
  species?: string;
  description?: string;
  wateringTips?: string;
  sunlight?: string;
  idealMoistureMin?: number;
  idealMoistureMax?: number;
  cachedAt?: string;
};

export type Plant = {
  id: number;
  userId: number;
  name: string;
  species: string;
  deviceId: string | null;
  moisture: number | null;
  threshold: number;
  autoMode: boolean;
  burstMs: number;
  soakMs: number;
  maxBursts: number;
  desiredRevision: number;
  isWatering: boolean;
  lastWateredAt: string | null;
  createdAt: string;
  plantInformation: PlantInformation | null;
};

export type AvailableDevice = {
  deviceId: string;
  lastSeenAt: string | null;
  online: boolean;
};

export type CreatePlantBody = {
  name: string;
  species: string;
  deviceId?: string;
  threshold: number;
  autoMode?: boolean;
  burstMs?: number;
  soakMs?: number;
  maxBursts?: number;
};

export type UpdatePlantBody = Partial<CreatePlantBody>;

export type WateringConfiguration = {
  threshold: number;
  autoMode: boolean;
  burstMs: number;
  soakMs: number;
  maxBursts: number;
  revision: number;
};

export type DeviceCommand = {
  id: number;
  deviceId: string;
  durationMs: number;
  status: 'pending' | 'accepted';
  createdAt: string;
  acceptedAt: string | null;
};

export type PlantWarning = {
  key: 'soil_moisture' | 'pump_attention';
  state: string;
};

export type PlantStatus = {
  plant: Plant;
  device: {
    deviceId: string | null;
    online: boolean;
    lastSeenAt: string | null;
    pendingCommand: DeviceCommand | null;
  };
  warnings: PlantWarning[];
  watering: {
    possible: boolean;
    reason: string | null;
  };
  configuration: {
    desired: WateringConfiguration;
    applied: WateringConfiguration | null;
    synced: boolean;
  };
};

export type PairingStep = {
  key: 'gateway_serial' | 'wifi' | 'uno_link' | 'soil_sensor' | 'pump_relay' | 'calibration' | 'configuration';
  label: string;
  detail: string;
  status: 'pending' | 'ok' | 'fail';
  value: string | null;
};

export type Datastream =
  | { key: 'M'; name: 'moisture' }
  | { key: 'P'; name: 'pump' }
  | { key: 'S'; name: 'cycle' }
  | { key: 'W'; name: 'warning' }
  | { key: 'C'; name: 'command' }
  | { key: 'D'; name: 'diagnostics' }
  | { key: 'G'; name: 'configuration' };

export type PairingDatastream = Datastream;

export type PairingSession = {
  id: string;
  plantId: number;
  deviceId: string;
  status: 'waiting' | 'connected' | 'failed';
  createdAt: string;
  updatedAt: string;
  connection: {
    host: string;
    version: string;
    configPath: string;
  };
  steps: PairingStep[];
  datastreams: Datastream[];
  mode: 'auto' | 'manual';
  error: string | null;
};

export type Notification = {
  id: number;
  userId: number;
  title: string;
  message: string;
  type: string;
  read: boolean;
  createdAt: string;
};

export type WateringHistory = {
  id: number;
  plantId: number;
  startedAt: string;
  duration: number;
  automatic: boolean;
  completedAt: string | null;
  status: string;
};

export type Settings = {
  theme: 'system' | 'light' | 'dark';
  language: string;
  notificationsEnabled: boolean;
  defaultAutoMode: boolean;
};

export type SensorReading = {
  id: number;
  deviceId: string;
  rawValue: number;
  moisturePercent: number;
  timestamp: string;
};

export type SensorReadingResponse = {
  reading: SensorReading;
  plant: Plant | null;
  wateringNeeded: boolean;
  command: string;
};

export type WateringStatus = {
  id: number;
  deviceId: string;
  isWatering: boolean;
  timestamp: string;
};

export type PushToken = {
  id: number;
  platform: string;
  createdAt: string;
};
