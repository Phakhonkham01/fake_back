import { useEffect, useRef } from 'react';

/**
 * Calls `callback` on an interval while `enabled`.
 *
 * Realtime is the primary update channel, but it needs Supabase env vars; this
 * keeps live screens (payment status, webhook results) correct without them.
 */
export function usePolling(callback: () => void, intervalMs = 5000, enabled = true) {
  const handler = useRef(callback);
  handler.current = callback;

  useEffect(() => {
    if (!enabled || intervalMs <= 0) return;
    const timer = setInterval(() => handler.current(), intervalMs);
    return () => clearInterval(timer);
  }, [enabled, intervalMs]);
}
