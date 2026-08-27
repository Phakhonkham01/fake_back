import { ArrowDownLeft, ArrowUpRight, QrCode, Store, Repeat } from 'lucide-react';
import { Link } from 'react-router-dom';
import { formatAmount, formatDateTime } from '../utils/format';
import { useI18n } from '../i18n';
import type { Transaction } from '../types';
import { StatusBadge } from './StatusBadge';

function icon(txn: Transaction) {
  if (txn.transaction_type === 'MERCHANT_PAYMENT') return <Store className="h-5 w-5" />;
  if (txn.direction === 'SELF') return <Repeat className="h-5 w-5" />;
  if (txn.transaction_type === 'QR_TRANSFER') return <QrCode className="h-5 w-5" />;
  return txn.direction === 'IN' ? <ArrowDownLeft className="h-5 w-5" /> : <ArrowUpRight className="h-5 w-5" />;
}

export function TransactionRow({ txn, to }: { txn: Transaction; to?: string }) {
  const { t, lang } = useI18n();
  const locale = lang === 'lo' ? 'lo-LA' : 'en-GB';

  const incoming = txn.direction === 'IN';
  const sign = txn.direction === 'IN' ? '+' : txn.direction === 'OUT' ? '-' : '';
  const failed = txn.status !== 'SUCCESS';

  const label =
    txn.counterparty.name ??
    txn.counterparty.account_number ??
    t(`txn.type.${txn.transaction_type}` as 'txn.type.ACCOUNT_TRANSFER');

  const body = (
    <div className="flex items-center gap-3.5 px-4 py-3.5">
      <span
        className={[
          'grid h-11 w-11 shrink-0 place-items-center rounded-2xl',
          incoming ? 'bg-emerald-50 text-emerald-600' : 'bg-brand-50 text-brand-600',
        ].join(' ')}
      >
        {icon(txn)}
      </span>

      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold text-ink-900">{label}</p>
        <p className="truncate text-[13px] text-ink-500">
          {t(`txn.type.${txn.transaction_type}` as 'txn.type.ACCOUNT_TRANSFER')} ·{' '}
          {formatDateTime(txn.created_at, locale)}
        </p>
        {txn.description ? (
          <p className="mt-0.5 truncate text-[13px] text-ink-400">{txn.description}</p>
        ) : null}
      </div>

      <div className="shrink-0 text-right">
        <p
          className={[
            'font-bold tabular',
            failed ? 'text-ink-400 line-through' : incoming ? 'text-emerald-600' : 'text-ink-900',
          ].join(' ')}
        >
          {sign}
          {sign ? ' ' : ''}
          {formatAmount(txn.amount)}
        </p>
        {failed ? (
          <div className="mt-1">
            <StatusBadge status={txn.status} size="sm" />
          </div>
        ) : (
          <p className="mt-0.5 font-mono text-[11px] text-ink-400">{txn.transaction_reference}</p>
        )}
      </div>
    </div>
  );

  if (!to) return <div className="border-b border-ink-100 last:border-0">{body}</div>;

  return (
    <Link
      to={to}
      className="block border-b border-ink-100 transition last:border-0 hover:bg-brand-50/40"
    >
      {body}
    </Link>
  );
}
