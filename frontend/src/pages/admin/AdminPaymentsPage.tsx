import { AdminListShell } from './AdminListShell';
import { StatusBadge } from '../../components/StatusBadge';
import { adminApi } from '../../services/admin.service';
import { useI18n } from '../../i18n';
import { formatAmount, formatDateTime } from '../../utils/format';
import type { Column } from '../../components/DataTable';
import type { AdminPaymentRow } from '../../types';

export function AdminPaymentsPage() {
  const { t, lang } = useI18n();
  const locale = lang === 'lo' ? 'lo-LA' : 'en-GB';

  const columns: Column<AdminPaymentRow>[] = [
    {
      key: 'reference',
      header: t('common.reference'),
      render: (row) => (
        <div>
          <p className="font-mono text-xs font-semibold text-ink-900">{row.payment_reference}</p>
          <p className="font-mono text-[11px] text-ink-400">{row.order_id ?? ''}</p>
        </div>
      ),
    },
    {
      key: 'merchant',
      header: t('scan.merchant'),
      render: (row) => (
        <div>
          <p className="text-sm">{row.merchants?.merchant_name ?? '-'}</p>
          <p className="font-mono text-xs text-ink-500">{row.merchants?.merchant_code ?? ''}</p>
        </div>
      ),
    },
    {
      key: 'amount',
      header: t('common.amount'),
      align: 'right',
      render: (row) => <span className="font-bold tabular">{formatAmount(row.amount)}</span>,
    },
    { key: 'status', header: t('common.status'), render: (row) => <StatusBadge status={row.status} size="sm" /> },
    {
      key: 'txn',
      header: t('nav.transactions'),
      render: (row) => (
        <span className="font-mono text-xs text-ink-500">{row.transactions?.transaction_reference ?? '-'}</span>
      ),
    },
    {
      key: 'created',
      header: t('txn.createdAt'),
      render: (row) => <span className="text-xs text-ink-500">{formatDateTime(row.created_at, locale)}</span>,
    },
  ];

  return (
    <AdminListShell<AdminPaymentRow>
      title={t('admin.paymentsTitle')}
      columns={columns}
      rowKey={(row) => row.id}
      searchPlaceholder={`${t('common.reference')} / ${t('merchant.orderId')}`}
      filterLabel={t('common.status')}
      filterOptions={[
        { value: 'PENDING', label: t('status.PENDING') },
        { value: 'SUCCESS', label: t('status.SUCCESS') },
        { value: 'EXPIRED', label: t('status.EXPIRED') },
        { value: 'CANCELLED', label: t('status.CANCELLED') },
      ]}
      fetch={(query) =>
        adminApi.payments({
          page: query.page,
          pageSize: query.pageSize,
          search: query.search,
          status: query.filter,
        })
      }
    />
  );
}
