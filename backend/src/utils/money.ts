/**
 * LAK helpers. Balances are numeric(18,2) in Postgres and arrive as strings
 * from PostgREST, so every read funnels through here.
 */
export function toAmount(value: unknown): number {
  const n = typeof value === 'number' ? value : Number(value ?? 0);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0;
}

export function formatLak(value: unknown): string {
  return `LAK ${toAmount(value).toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
}
