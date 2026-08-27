const groupFormatter = new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

export function toNumber(value: unknown): number {
  const n = typeof value === 'number' ? value : Number(value ?? 0);
  return Number.isFinite(n) ? n : 0;
}

/** 5000000 -> "5,000,000". LAK is normally whole kip, so decimals are dropped. */
export function formatAmount(value: unknown): string {
  return groupFormatter.format(toNumber(value));
}

/** 5000000 -> "LAK 5,000,000" */
export function formatLak(value: unknown): string {
  return `LAK ${formatAmount(value)}`;
}

/** Signed variant for transaction rows: "+ LAK 50,000" / "- LAK 50,000". */
export function formatSigned(value: unknown, direction: 'IN' | 'OUT' | 'SELF' | 'NONE'): string {
  const sign = direction === 'IN' ? '+' : direction === 'OUT' ? '-' : '';
  return `${sign}${sign ? ' ' : ''}${formatLak(value)}`;
}

/** Strips everything but digits, for controlled amount inputs. */
export function parseAmountInput(raw: string): number | null {
  const digits = raw.replace(/[^\d.]/g, '');
  if (!digits) return null;
  const value = Number(digits);
  return Number.isFinite(value) && value > 0 ? value : null;
}

export function formatAmountInput(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  return groupFormatter.format(Number(digits));
}

export function formatDateTime(value: string | null | undefined, locale = 'en-GB'): string {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '-';
  return date.toLocaleString(locale, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatDate(value: string | null | undefined, locale = 'en-GB'): string {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '-';
  return date.toLocaleDateString(locale, { day: '2-digit', month: 'short', year: 'numeric' });
}

export function formatTime(value: string | null | undefined, locale = 'en-GB'): string {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '-';
  return date.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
}

/** "in 12m", "3h ago" - used for QR expiry countdowns and activity feeds. */
export function relativeTime(value: string | null | undefined): string {
  if (!value) return '-';
  const target = new Date(value).getTime();
  if (Number.isNaN(target)) return '-';

  const diffSeconds = Math.round((target - Date.now()) / 1000);
  const future = diffSeconds > 0;
  const abs = Math.abs(diffSeconds);

  const units: [number, string][] = [
    [60, 's'],
    [3600, 'm'],
    [86400, 'h'],
    [Number.POSITIVE_INFINITY, 'd'],
  ];

  let text = `${abs}s`;
  if (abs >= 86400) text = `${Math.round(abs / 86400)}d`;
  else if (abs >= 3600) text = `${Math.round(abs / 3600)}h`;
  else if (abs >= 60) text = `${Math.round(abs / 60)}m`;
  else text = `${abs}${units[0]![1]}`;

  return future ? `in ${text}` : `${text} ago`;
}

/** Seconds remaining until an ISO timestamp, floored at zero. */
export function secondsUntil(value: string): number {
  const diff = Math.floor((new Date(value).getTime() - Date.now()) / 1000);
  return diff > 0 ? diff : 0;
}

export function formatCountdown(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

/** "LAO-100000001" -> "LAO-•••• 0001" for compact displays. */
export function maskAccountNumber(value: string | null | undefined): string {
  if (!value) return '-';
  const tail = value.slice(-4);
  return `LAO-•••• ${tail}`;
}

export function initials(name: string | null | undefined): string {
  if (!name) return '?';
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

export function truncate(value: string, max = 40): string {
  return value.length <= max ? value : `${value.slice(0, max - 1)}…`;
}
