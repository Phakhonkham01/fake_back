import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { authApi } from '../services/auth.service';
import { configureApi } from '../services/apiClient';
import { setRealtimeAuth } from '../services/supabase';
import type { Profile, Session } from '../types';

type Status = 'booting' | 'authenticated' | 'anonymous';

interface AuthState {
  session: Session | null;
  profile: Profile | null;
  status: Status;
  login: (email: string, password: string) => Promise<Profile>;
  logout: (options?: { silent?: boolean }) => Promise<void>;
  hydrate: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      session: null,
      profile: null,
      status: 'booting',

      login: async (email, password) => {
        const { session, profile } = await authApi.login(email, password);
        set({ session, profile, status: 'authenticated' });
        setRealtimeAuth(session.accessToken);
        return profile;
      },

      logout: async (options) => {
        const hadSession = !!get().session;
        if (hadSession && !options?.silent) {
          // A failing logout must not trap the user in a broken session.
          await authApi.logout().catch(() => undefined);
        }
        set({ session: null, profile: null, status: 'anonymous' });
        setRealtimeAuth(null);
      },

      /** Validates the persisted token on boot, refreshing it once if needed. */
      hydrate: async () => {
        const { session } = get();
        if (!session) {
          set({ status: 'anonymous' });
          return;
        }

        setRealtimeAuth(session.accessToken);

        try {
          const { profile } = await authApi.me();
          set({ profile, status: 'authenticated' });
          return;
        } catch {
          // Access token rejected: try the refresh token before giving up.
        }

        try {
          const { session: fresh } = await authApi.refresh(session.refreshToken);
          set({ session: fresh });
          setRealtimeAuth(fresh.accessToken);
          const { profile } = await authApi.me();
          set({ profile, status: 'authenticated' });
        } catch {
          set({ session: null, profile: null, status: 'anonymous' });
          setRealtimeAuth(null);
        }
      },

      refreshProfile: async () => {
        if (!get().session) return;
        const { profile } = await authApi.me();
        set({ profile });
      },
    }),
    {
      name: 'laobank.auth',
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({ session: state.session, profile: state.profile }),
    },
  ),
);

// The API client needs the token and a way to report a dead session, without
// importing the store (which would create a cycle).
configureApi({
  getAccessToken: () => useAuthStore.getState().session?.accessToken ?? null,
  onUnauthorized: () => {
    if (useAuthStore.getState().session) {
      void useAuthStore.getState().logout({ silent: true });
    }
  },
});

export const selectRole = (state: AuthState) => state.profile?.role ?? null;
