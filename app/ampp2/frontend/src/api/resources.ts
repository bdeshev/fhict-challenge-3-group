import { apiFetch } from './client';
import {
  AvailableDevice,
  CreatePlantBody,
  Notification,
  PairingSession,
  Plant,
  PlantStatus,
  Profile,
  SensorReadingResponse,
  Settings,
  UpdatePlantBody,
  WateringHistory,
  WateringStatus,
} from '../types';

export const profileApi = {
  get: () => apiFetch<{ profile: Profile }>('/profile'),
  update: (body: Partial<Pick<Profile, 'username' | 'email' | 'profilePicture'>> & { currentPassword?: string }) =>
    apiFetch<{ profile: Profile }>('/profile', { method: 'PUT', body: JSON.stringify(body) }),
};

export const settingsApi = {
  get: () => apiFetch<{ settings: Settings }>('/settings'),
  update: (body: Partial<Settings>) =>
    apiFetch<{ settings: Settings }>('/settings', { method: 'PUT', body: JSON.stringify(body) }),
};

export const plantsApi = {
  list: () => apiFetch<{ plants: Plant[] }>('/plants'),
  availableDevices: () => apiFetch<{ devices: AvailableDevice[] }>('/plants/available-devices'),
  search: (q: string, limit = 50) => apiFetch<{ plants: Plant[] }>(`/plants/search?q=${encodeURIComponent(q)}&limit=${limit}`),
  get: (id: number) => apiFetch<{ plant: Plant }>(`/plants/${id}`),
  status: (id: number) => apiFetch<PlantStatus>(`/plants/${id}/status`),
  pair: (id: number) => apiFetch<{ session: PairingSession }>(`/plants/${id}/pair`, { method: 'POST' }),
  create: (body: CreatePlantBody) => apiFetch<{ plant: Plant }>('/plants', { method: 'POST', body: JSON.stringify(body) }),
  update: (id: number, body: UpdatePlantBody) => apiFetch<{ plant: Plant }>(`/plants/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  delete: (id: number) => apiFetch<Record<string, never>>(`/plants/${id}`, { method: 'DELETE' }),
  water: (id: number) => apiFetch<{
    message: string;
    plant: Plant;
    commandId: number;
    durationMs: number;
  }>(`/plants/${id}/water`, { method: 'POST' }),
  history: (id: number) => apiFetch<{ history: WateringHistory[] }>(`/plants/${id}/history`),
  autoDecision: (id: number) => apiFetch<{ wateringNeeded: boolean }>(`/plants/${id}/auto-decision`),
};

export const pairingApi = {
  get: (sessionId: string) => apiFetch<{ session: PairingSession }>(`/pairing/${encodeURIComponent(sessionId)}`),
};

export const notificationsApi = {
  list: () => apiFetch<{ notifications: Notification[] }>('/notifications'),
  markRead: (id: number) => apiFetch<{ notification: Notification }>(`/notifications/${id}/read`, { method: 'PUT' }),
};

export const pushApi = {
  register: (body: { deviceToken: string; platform: string }) =>
    apiFetch<any>('/push/register', { method: 'POST', body: JSON.stringify(body) }),
  remove: (body: { deviceToken: string; platform: string }) =>
    apiFetch<any>('/push/register', { method: 'DELETE', body: JSON.stringify(body) }),
};

export const sensorApi = {
  reading: (body: any) => apiFetch<SensorReadingResponse>('/sensor/reading', { method: 'POST', body: JSON.stringify(body) }),
};

export const wateringApi = {
  status: (body: any) => apiFetch<{ status: WateringStatus }>('/watering/status', { method: 'POST', body: JSON.stringify(body) }),
};
