import { api, unwrap } from './apiClient';
import type { BankAccount, Profile, Session } from '../types';

export interface RegisterPayload {
  fullName: string;
  phone: string;
  email: string;
  password: string;
  pin: string;
  confirmPin: string;
  nationalId: string;
}

export const authApi = {
  register: (payload: RegisterPayload) =>
    unwrap<{ profile: Profile; account: BankAccount }>(api.post('/auth/register', payload)),

  login: (email: string, password: string) =>
    unwrap<{ session: Session; profile: Profile }>(api.post('/auth/login', { email, password })),

  refresh: (refreshToken: string) =>
    unwrap<{ session: Session }>(api.post('/auth/refresh', { refreshToken })),

  logout: () => unwrap<{ loggedOut: boolean }>(api.post('/auth/logout')),

  me: () => unwrap<{ profile: Profile }>(api.get('/auth/me')),

  verifyPin: (pin: string) => unwrap<{ valid: boolean }>(api.post('/auth/verify-pin', { pin })),

  changePin: (currentPin: string, newPin: string) =>
    unwrap<{ changed: boolean }>(api.post('/auth/change-pin', { currentPin, newPin })),
};
