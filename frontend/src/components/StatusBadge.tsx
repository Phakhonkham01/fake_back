import { useT } from '../i18n';
import type { TranslationKey } from '../i18n';

type Known =
  | 'PENDING'
  | 'PROCESSING'
  | 'SUCCESS'
  | 'FAILED'
  | 'CANCELLED'
  | 'EXPIRED'
  | 'ACTIVE'
  | 'FROZEN'
  | 'CLOSED'
  | 'SUSPENDED';

const TONES: Record<Known, string> = {
  PENDING: 'bg-amber-50 text-amber-700 ring-amber-200',
  PROCESSING: 'bg-sky-50 text-sky-700 ring-sky-200',
  SUCCESS: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  FAILED: 'bg-red-50 text-red-700 ring-red-200',
  CANCELLED: 'bg-ink-100 text-ink-600 ring-ink-200',
  EXPIRED: 'bg-ink-100 text-ink-600 ring-ink-200',
  ACTIVE: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  FROZEN: 'bg-amber-50 text-amber-700 ring-amber-200',
  CLOSED: 'bg-ink-100 text-ink-600 ring-ink-200',
  SUSPENDED: 'bg-red-50 text-red-700 ring-red-200',
};

export function StatusBadge({ status, size = 'md' }: { status: string; size?: 'sm' | 'md' }) {
  const t = useT();
  const tone = TONES[status as Known] ?? 'bg-ink-100 text-ink-600 ring-ink-200';
  const key = `status.${status}` as TranslationKey;
  const label = t(key) === key ? status : t(key);

  return (
    <span
      className={[
        'inline-flex items-center rounded-full font-semibold ring-1 ring-inset',
        size === 'sm' ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs',
        tone,
      ].join(' ')}
    >
      {label}
    </span>
  );
}
