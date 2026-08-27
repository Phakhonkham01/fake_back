import { create } from 'zustand';

export type ToastKind = 'success' | 'error' | 'info';

export interface Toast {
  id: string;
  kind: ToastKind;
  message: string;
}

interface UiState {
  toasts: Toast[];
  balanceHidden: boolean;
  push: (kind: ToastKind, message: string) => void;
  dismiss: (id: string) => void;
  toggleBalanceHidden: () => void;
}

const BALANCE_KEY = 'laobank.balanceHidden';

export const useUiStore = create<UiState>((set, get) => ({
  toasts: [],
  balanceHidden: localStorage.getItem(BALANCE_KEY) === '1',

  push: (kind, message) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    set({ toasts: [...get().toasts, { id, kind, message }] });
    setTimeout(() => get().dismiss(id), kind === 'error' ? 6000 : 3500);
  },

  dismiss: (id) => set({ toasts: get().toasts.filter((t) => t.id !== id) }),

  toggleBalanceHidden: () => {
    const next = !get().balanceHidden;
    localStorage.setItem(BALANCE_KEY, next ? '1' : '0');
    set({ balanceHidden: next });
  },
}));

export const toast = {
  success: (message: string) => useUiStore.getState().push('success', message),
  error: (message: string) => useUiStore.getState().push('error', message),
  info: (message: string) => useUiStore.getState().push('info', message),
};
