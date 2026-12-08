import { apiFetch } from './client';
import { User } from '../types';

export const authApi = {
  register: (body: { username: string; email: string; password: string }) =>
    apiFetch<{ user: User }>('/auth/register', { method: 'POST', body: JSON.stringify(body) }),
  login: (body: { identifier?: string; email?: string; username?: string; password: string }) =>
    apiFetch<{ token: string; user: User }>('/auth/login', { method: 'POST', body: JSON.stringify(body) }),
  me: () => apiFetch<{ user: User }>('/auth/me'),
  changePassword: (currentPassword: string, newPassword: string) =>
    apiFetch<{ user: User }>('/auth/password', {
      method: 'PUT',
      body: JSON.stringify({ currentPassword, newPassword }),
    }),
};
