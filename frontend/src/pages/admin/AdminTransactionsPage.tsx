import { AdminListShell } from './AdminListShell';
import { StatusBadge } from '../../components/StatusBadge';
import { adminApi } from '../../services/admin.service';
import { useI18n } from '../../i18n';
import { formatAmount, formatDateTime } from '../../utils/format';
import type { Column } from '../../components/DataTable';
import type { Transaction } from '../../types';

export function AdminTransactionsPage() {
  const { t, lang } = useI18n();
  const locale = lang === 'lo' ? 'lo-LA' : 'en-GB';

  const columns: Column<Transaction>[] = [
    {
      key: 'reference',
      header: t('common.reference'),
      render: (row) => <span className="font-mono text-xs font-semibold text-ink-900">{row.transaction_reference}</span>,
    },
    {
      key: 'type',
      header: t('txn.filterType'),
      render: (row) => t(`txn.type.${row.transaction_type}` as 'txn.type.ACCOUNT_TRANSFER'),
    },
    {
      key: 'from',
      header: t('txn.sender'),
      render: (row) => (
        <div>
          <p className="text-sm">{row.sender.holder_name ?? '-'}</p>
          <p className="font-mono text-xs text-ink-500">{row.sender.account_number ?? '-'}</p>
        </div>
      ),
    },
    {
      key: 'to',
      header: t('txn.receiver'),
      render: (row) => (
        <div>
          <p className="text-sm">{row.receiver.holder_name ?? '-'}</p>
          <p className="font-mono text-xs text-ink-500">{row.receiver.account_number ?? '-'}</p>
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
      key: 'created',
      header: t('txn.createdAt'),
      render: (row) => <span className="text-xs text-ink-500">{formatDateTime(row.created_at, locale)}</span>,
    },
  ];

  return (
    <AdminListShell<Transaction>
      title={t('admin.transactionsTitle')}
      columns={columns}
      rowKey={(row) => row.id}
      searchPlaceholder={t('txn.searchPlaceholder')}
      filterLabel={t('txn.filterType')}
      filterOptions={[
        { value: 'ACCOUNT_TRANSFER', label: t('txn.type.ACCOUNT_TRANSFER') },
        { value: 'QR_TRANSFER', label: t('txn.type.QR_TRANSFER') },
        { value: 'MERCHANT_PAYMENT', label: t('txn.type.MERCHANT_PAYMENT') },
      ]}
      fetch={(query) =>
        adminApi.transactions({
          page: query.page,
          pageSize: query.pageSize,
          search: query.search,
          type: query.filter,
        })
      }
    />
  );
}
