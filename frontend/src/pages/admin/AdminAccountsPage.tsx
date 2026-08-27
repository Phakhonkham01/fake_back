import { AdminListShell } from './AdminListShell';
import { StatusBadge } from '../../components/StatusBadge';
import { adminApi } from '../../services/admin.service';
import { useI18n } from '../../i18n';
import { formatAmount, formatDate } from '../../utils/format';
import type { Column } from '../../components/DataTable';
import type { AdminAccountRow } from '../../types';

export function AdminAccountsPage() {
  const { t, lang } = useI18n();
  const locale = lang === 'lo' ? 'lo-LA' : 'en-GB';

  const columns: Column<AdminAccountRow>[] = [
    {
      key: 'number',
      header: t('accounts.number'),
      render: (row) => (
        <div>
          <p className="font-mono text-sm font-semibold text-ink-900">{row.account_number}</p>
          <p className="text-xs text-ink-500">{row.account_name}</p>
        </div>
      ),
    },
    {
      key: 'holder',
      header: t('admin.holder'),
      render: (row) => (
        <div>
          <p className="text-sm">{row.profiles?.full_name ?? '-'}</p>
          <p className="text-xs text-ink-500">{row.profiles?.email ?? ''}</p>
        </div>
      ),
    },
    {
      key: 'balance',
      header: t('common.amount'),
      align: 'right',
      render: (row) => <span className="font-bold tabular">{formatAmount(row.balance)}</span>,
    },
    { key: 'status', header: t('common.status'), render: (row) => <StatusBadge status={row.status} size="sm" /> },
    {
      key: 'primary',
      header: t('dashboard.primary'),
      render: (row) => (row.is_primary ? t('common.yes') : t('common.no')),
    },
    {
      key: 'created',
      header: t('accounts.opened'),
      render: (row) => <span className="text-xs text-ink-500">{formatDate(row.created_at, locale)}</span>,
    },
  ];

  return (
    <AdminListShell<AdminAccountRow>
      title={t('admin.accountsTitle')}
      columns={columns}
      rowKey={(row) => row.id}
      searchPlaceholder={t('accounts.number')}
      filterLabel={t('common.status')}
      filterOptions={[
        { value: 'ACTIVE', label: t('status.ACTIVE') },
        { value: 'FROZEN', label: t('status.FROZEN') },
        { value: 'CLOSED', label: t('status.CLOSED') },
      ]}
      fetch={(query) =>
        adminApi.accounts({
          page: query.page,
          pageSize: query.pageSize,
          search: query.search,
          status: query.filter,
        })
      }
    />
  );
}
