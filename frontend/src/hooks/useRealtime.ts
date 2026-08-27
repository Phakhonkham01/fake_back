import { useEffect, useRef } from 'react';
import { supabase } from '../services/supabase';
import { useAuthStore } from '../store/auth.store';

type Table = 'notifications' | 'transactions' | 'bank_accounts' | 'payment_requests';

/**
 * Subscribes to Postgres changes for the signed-in user and calls `onChange`.
 * RLS applies to the replication stream, so only rows the user may read arrive.
 *
 * Falls back silently to nothing when Supabase env vars are not configured -
 * screens that use this also poll or reload on action, so the UI still works.
 */
export function useRealtime(tables: Table[], onChange: () => void, enabled = true) {
  const userId = useAuthStore((s) => s.profile?.id ?? null);
  const handler = useRef(onChange);
  handler.current = onChange;

  const key = tables.join(',');

  useEffect(() => {
    const client = supabase;
    if (!client || !enabled || !userId) return;

    const channel = client.channel(`laobank:${userId}:${key}`);

    for (const table of key.split(',') as Table[]) {
      channel.on('postgres_changes', { event: '*', schema: 'public', table }, () => handler.current());
    }

    channel.subscribe();

    return () => {
      void client.removeChannel(channel);
    };
  }, [userId, key, enabled]);
}
