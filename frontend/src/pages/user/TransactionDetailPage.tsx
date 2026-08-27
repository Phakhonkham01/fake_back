import { Link, useParams } from 'react-router-dom';
import { ArrowDownLeft, ArrowLeft, ArrowUpRight, Repeat } from 'lucide-react';
import { Card } from '../../components/Card';
import { Button } from '../../components/Button';
import { StatusBadge } from '../../components/StatusBadge';
import { ErrorBlock, LoadingBlock } from '../../components/Feedback';
import { transfersApi } from '../../services/banking.service';
import { useAsyncData } from '../../hooks/useAsyncData';
import { useI18n } from '../../i18n';
import { formatAmount, formatDateTime } from '../../utils/format';

export function TransactionDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { t, lang } = useI18n();
  const locale = lang === 'lo' ? 'lo-LA' : 'en-GB';

  const detail = useAsyncData(() => transfersApi.transaction(id!), [id]);

  if (detail.loading && !detail.data) return <LoadingBlock rows={4} label={t('common.loading')} />;
  if (detail.error) return <ErrorBlock message={detail.error} onRetry={() => void detail.reload()} />;
  if (!detail.data) return null;

  const txn = detail.data;
  const incoming = txn.direction === 'IN';

  const rows: { label: string; value: React.ReactNode }[] = [
    { label: t('common.status'), value: <StatusBadge status={txn.status} /> },
    {
      label: t('txn.filterType'),
      value: t(`txn.type.${txn.transaction_type}` as 'txn.type.ACCOUNT_TRANSFER'),
    },
    {
      label: t('common.reference'),
      value: <span className="font-mono text-sm">{txn.transaction_reference}</span>,
    },
    {
      label: t('txn.sender'),
      value: (
        <div>
          <p>{txn.sender.holder_name ?? txn.sender.account_name ?? '-'}</p>
          <p className="font-mono text-xs text-ink-400">{txn.sender.account_number ?? '-'}</p>
        </div>
      ),
    },
    {
      label: t('txn.receiver'),
      value: (
        <div>
          <p>{txn.receiver.holder_name ?? txn.receiver.account_name ?? '-'}</p>
          <p className="font-mono text-xs text-ink-400">{txn.receiver.account_number ?? '-'}</p>
        </div>
      ),
    },
    { label: t('txn.createdAt'), value: formatDateTime(txn.created_at, locale) },
    { label: t('txn.completedAt'), value: formatDateTime(txn.completed_at, locale) },
  ];

  if (txn.description) rows.push({ label: t('common.description'), value: txn.description });

  return (
    <div className="mx-auto max-w-lg">
      <Link
        to="/transactions"
        className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-brand-600 hover:text-brand-700"
      >
        <ArrowLeft className="h-4 w-4" />
        {t('txn.title')}
      </Link>

      <Card padded={false} className="overflow-hidden">
        <div className="flex flex-col items-center border-b border-ink-100 px-6 py-8 text-center">
          <span
            className={[
              'grid h-14 w-14 place-items-center rounded-2xl',
              incoming ? 'bg-emerald-50 text-emerald-600' : 'bg-brand-50 text-brand-600',
            ].join(' ')}
          >
            {txn.direction === 'SELF' ? (
              <Repeat className="h-7 w-7" />
            ) : incoming ? (
              <ArrowDownLeft className="h-7 w-7" />
            ) : (
              <ArrowUpRight className="h-7 w-7" />
            )}
          </span>

          <p className="mt-4 text-sm text-ink-500">
            {incoming ? t('txn.in') : txn.direction === 'SELF' ? t('txn.self') : t('txn.out')}
          </p>
          <p
            className={[
              'mt-1 text-3xl font-bold tabular',
              incoming ? 'text-emerald-600' : 'text-ink-900',
            ].join(' ')}
          >
            {incoming ? '+' : txn.direction === 'OUT' ? '-' : ''} {formatAmount(txn.amount)}
            <span className="ml-1.5 text-base font-semibold text-ink-400">LAK</span>
          </p>
          <p className="mt-2 truncate text-sm font-semibold text-ink-700">
            {txn.counterparty.name ?? txn.counterparty.account_number}
          </p>
        </div>

        <dl className="divide-y divide-ink-100 px-5">
          {rows.map((row) => (
            <div key={row.label} className="flex items-start justify-between gap-4 py-3">
              <dt className="text-sm text-ink-500">{row.label}</dt>
              <dd className="max-w-[60%] break-words text-right text-sm font-semibold text-ink-900">
                {row.value}
              </dd>
            </div>
          ))}
        </dl>
      </Card>

      <Link to="/transfer" className="mt-4 block">
        <Button variant="secondary" fullWidth>
          {t('transfer.newTransfer')}
        </Button>
      </Link>
    </div>
  );
}
