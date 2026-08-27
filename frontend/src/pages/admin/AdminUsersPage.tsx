import { AdminListShell } from './AdminListShell';
import { adminApi } from '../../services/admin.service';
import { useI18n } from '../../i18n';
import { formatAmount, formatDate } from '../../utils/format';
import type { Column } from '../../components/DataTable';
import type { AdminUserRow } from '../../types';

export function AdminUsersPage() {
  const { t, lang } = useI18n();
  const locale = lang === 'lo' ? 'lo-LA' : 'en-GB';

  const columns: Column<AdminUserRow>[] = [
    {
      key: 'name',
      header: t('auth.fullName'),
      render: (row) => (
        <div>
          <p className="font-semibold text-ink-900">{row.full_name}</p>
          <p className="text-xs text-ink-500">{row.email}</p>
        </div>
      ),
    },
    { key: 'phone', header: t('auth.phone'), render: (row) => <span className="font-mono text-xs">{row.phone}</span> },
    {
      key: 'role',
      header: t('admin.role'),
      render: (row) => (
        <span className="rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-semibold text-brand-700">
          {row.role}
        </span>
      ),
    },
    { key: 'accounts', header: t('admin.accountCount'), align: 'right', render: (row) => row.account_count },
    {
      key: 'balance',
      header: t('dashboard.totalBalance'),
      align: 'right',
      render: (row) => <span className="font-bold tabular">{formatAmount(row.total_balance)}</span>,
    },
    {
      key: 'created',
      header: t('settings.memberSince'),
      render: (row) => <span className="text-xs text-ink-500">{formatDate(row.created_at, locale)}</span>,
    },
  ];

  return (
    <AdminListShell<AdminUserRow>
      title={t('admin.usersTitle')}
      columns={columns}
      rowKey={(row) => row.id}
      searchPlaceholder={`${t('auth.fullName')} / ${t('auth.email')} / ${t('auth.phone')}`}
      filterLabel={t('admin.role')}
      filterOptions={[
        { value: 'USER', label: 'USER' },
        { value: 'MERCHANT', label: 'MERCHANT' },
        { value: 'ADMIN', label: 'ADMIN' },
      ]}
      fetch={(query) =>
        adminApi.users({
          page: query.page,
          pageSize: query.pageSize,
          search: query.search,
          role: query.filter,
        })
      }
    />
  );
}
