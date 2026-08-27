import { useEffect, useState } from 'react';
import { secondsUntil } from '../utils/format';

/** Live seconds-remaining counter for QR / payment expiry displays. */
export function useCountdown(expiresAt: string | null | undefined): number {
  const [remaining, setRemaining] = useState(() => (expiresAt ? secondsUntil(expiresAt) : 0));

  useEffect(() => {
    if (!expiresAt) {
      setRemaining(0);
      return;
    }

    setRemaining(secondsUntil(expiresAt));
    const timer = setInterval(() => {
      const next = secondsUntil(expiresAt);
      setRemaining(next);
      if (next <= 0) clearInterval(timer);
    }, 1000);

    return () => clearInterval(timer);
  }, [expiresAt]);

  return remaining;
}
