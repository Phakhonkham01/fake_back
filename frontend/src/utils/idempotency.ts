/**
 * Every money-moving request carries an idempotency key. If the network drops
 * after the server committed, the retry returns the original transaction
 * instead of sending money twice.
 */
export function newIdempotencyKey(scope: string): string {
  const random =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : Math.random().toString(36).slice(2) + Date.now().toString(36);
  return `${scope}-${random}`;
}
