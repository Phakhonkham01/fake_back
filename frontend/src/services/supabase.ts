import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

/**
 * Browser Supabase client, used ONLY for Realtime subscriptions (live balance,
 * notifications, payment status). Every write goes through the backend API.
 * Configured with the anon key - RLS restricts it to the caller's own rows.
 *
 * Returns null when Supabase env vars are absent, so the app still works with
 * polling only.
 */
export const supabase: SupabaseClient | null =
  url && anonKey
    ? createClient(url, anonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
        realtime: { params: { eventsPerSecond: 5 } },
      })
    : null;

export const realtimeEnabled = supabase !== null;

/** Realtime needs the user's JWT to evaluate RLS on the replication stream. */
export function setRealtimeAuth(accessToken: string | null) {
  if (!supabase) return;
  supabase.realtime.setAuth(accessToken ?? '');
}
